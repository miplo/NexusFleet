#![allow(dead_code)] // v0.2.0: modèles FLEET consommés par les écrans Bloc 2 (tests de sérialisation actifs)
mod alerts_engine;
mod bloc3;
mod business;
mod entra;
mod graph_lists_store;
mod local_store;
mod models;
mod notifier;
mod obd_security;
mod postgres_store;
mod references;
mod security;
mod store;

use models::{AppError, AppResult, AuthSession, ConnectionProfile, Role, User};
use std::sync::{Arc, Mutex};
use store::FleetDataStore;
use tauri::State;

/// Session authentifiée, détenue par le backend. L'interface ne transmet ni identité, ni rôle,
/// ni mode : toute commande métier s'appuie exclusivement sur cette session.
#[derive(Clone)]
struct Session {
    mode: &'static str,
    user: User,
    profile: Option<ConnectionProfile>,
    db_password: Option<String>,
}

pub struct AppState {
    local: Mutex<Option<Arc<local_store::LocalStore>>>,
    session: Mutex<Option<Session>>,
}

impl AppState {
    fn new() -> Self {
        Self { local: Mutex::new(None), session: Mutex::new(None) }
    }
    /// Coffre local, ouvert une seule fois et partagé par toutes les commandes.
    fn local(&self) -> AppResult<Arc<local_store::LocalStore>> {
        let mut guard = self.local.lock().map_err(|_| AppError::Message("lock poisoned".into()))?;
        if guard.is_none() {
            *guard = Some(Arc::new(local_store::LocalStore::open(store::vault_path())?));
        }
        guard.clone().ok_or_else(|| AppError::Message("local store not opened".into()))
    }
    fn close_local(&self) {
        if let Ok(mut guard) = self.local.lock() { *guard = None; }
    }
    fn set_session(&self, session: Option<Session>) -> AppResult<()> {
        *self.session.lock().map_err(|_| AppError::Message("lock poisoned".into()))? = session;
        Ok(())
    }
    fn session(&self) -> AppResult<Session> {
        self.session.lock().map_err(|_| AppError::Message("lock poisoned".into()))?
            .clone().ok_or_else(|| AppError::Message("Connexion requise.".into()))
    }
    /// Ouvre le stockage de la session courante ; échoue si personne n'est connecté.
    async fn store(&self) -> AppResult<Arc<dyn FleetDataStore>> {
        let s = self.session()?;
        let remote = || s.profile.clone().ok_or_else(|| AppError::Message("profil de connexion requis".into()));
        match s.mode {
            "entra" => Ok(Arc::new(graph_lists_store::GraphListsStore::new(remote()?))),
            "postgres" => Ok(Arc::new(postgres_store::PostgresStore::connect(remote()?, s.db_password.clone()).await?)),
            _ => Ok(self.local()?),
        }
    }
    /// Utilisateur courant, relu dans le stockage : une désactivation ou un changement de rôle
    /// s'applique immédiatement. En mode Entra, le rôle provient du jeton d'identité vérifié.
    async fn current_user(&self, store: &dyn FleetDataStore) -> AppResult<User> {
        let s = self.session()?;
        if s.mode == "entra" { return Ok(s.user); }
        let user = store.get_my_profile(&s.user.id).await?;
        if !user.is_active { return Err(AppError::Message("Compte désactivé.".into())); }
        Ok(user)
    }
    async fn authorize_write(&self, list_key: &str) -> AppResult<(Arc<dyn FleetDataStore>, User)> {
        let store = self.store().await?;
        let user = self.current_user(store.as_ref()).await?;
        business::require_write(&user.role, list_key)?;
        Ok((store, user))
    }
    async fn authorize_admin(&self) -> AppResult<(Arc<dyn FleetDataStore>, User)> {
        let store = self.store().await?;
        let user = self.current_user(store.as_ref()).await?;
        store::require_admin(&user)?;
        Ok((store, user))
    }
    fn start_session(&self, mode: &'static str, user: User, profile: Option<ConnectionProfile>, db_password: Option<String>) -> AppResult<AuthSession> {
        let auth = store::make_session(&user, mode);
        self.set_session(Some(Session { mode, user, profile, db_password }))?;
        Ok(auth)
    }
}

/// Prépare le premier compte administrateur (identifiant et mot de passe obligatoires).
fn first_admin(username: &str, display_name: &str, password: &str) -> AppResult<User> {
    let username = username.trim();
    if username.is_empty() || password.is_empty() {
        return Err(AppError::Message("Identifiant et mot de passe obligatoires.".into()));
    }
    let display = if display_name.trim().is_empty() { username } else { display_name.trim() };
    Ok(store::new_user(username, display, Role::Admin, Some(security::hash_password(password)?)))
}

/// Contenu du README.md embarqué au moment de la compilation (modale d'aide « ? »).
#[tauri::command]
fn get_readme_content() -> AppResult<String> {
    Ok(include_str!("../../README.md").to_string())
}

/// V1.0.2 - Sauvegarde automatique du coffre local AVANT mise a jour.
/// Mode Local : copie atomique du coffre `.nxdb` vers `<coffre>.nxdb.pre-update.bak`
/// (store local ferme au prealable pour un snapshot coherent du fichier principal).
/// Modes PostgreSQL / Microsoft 365 : statut propre sans blocage (`backupPath: null`).
/// La logique de copie vit dans `store::backup_vault_before_update`.
#[tauri::command]
fn backup_vault_before_update(state: State<'_, AppState>, mode: String) -> AppResult<store::PreUpdateBackup> {
    store::backup_vault_before_update(&mode, &store::vault_path(), || state.close_local())
}

#[tauri::command]
fn get_status(state: State<'_, AppState>) -> AppResult<serde_json::Value> {
    let users = state.local()?.list_users()?;
    Ok(serde_json::json!({ "mode": "local", "userCount": users.len(), "needsFirstAdmin": users.is_empty() }))
}

#[tauri::command]
fn create_first_admin(state: State<'_, AppState>, username: String, display_name: String, password: String) -> AppResult<AuthSession> {
    let local = state.local()?;
    if local.count_users()? > 0 {
        return Err(AppError::Message("Un compte existe déjà : connectez-vous.".into()));
    }
    let admin = first_admin(&username, &display_name, &password)?;
    let created = local.create_user(&admin, &admin, None)?;
    state.start_session("local", created, None, None)
}

#[tauri::command]
fn local_login(state: State<'_, AppState>, username: String, password: String) -> AppResult<AuthSession> {
    let user = store::verify_login(&state.local()?.list_users()?, &username, &password)?;
    state.start_session("local", user, None, None)
}

#[tauri::command]
fn logout(state: State<'_, AppState>) -> AppResult<()> {
    state.set_session(None)
}

fn pg_password(profile: &ConnectionProfile, password: Option<String>) -> Option<String> {
    password.filter(|p| !p.is_empty()).or_else(|| postgres_store::load_password(profile).ok().flatten())
}

/// Vérifie la connexion au serveur et indique s'il reste à créer le premier administrateur.
#[tauri::command]
async fn postgres_open(profile: ConnectionProfile, password: Option<String>) -> AppResult<serde_json::Value> {
    let pw = pg_password(&profile, password);
    let users = postgres_store::load_accounts(&profile, pw.as_deref()).await?;
    Ok(serde_json::json!({ "needsFirstAdmin": store::needs_first_admin(&users) }))
}

#[tauri::command]
async fn postgres_login(state: State<'_, AppState>, profile: ConnectionProfile, password: Option<String>, username: String, user_password: String) -> AppResult<AuthSession> {
    let pw = pg_password(&profile, password);
    let users = postgres_store::load_accounts(&profile, pw.as_deref()).await?;
    let user = store::verify_login(&users, &username, &user_password)?;
    state.start_session("postgres", user, Some(profile), pw)
}

#[tauri::command]
async fn postgres_create_first_admin(state: State<'_, AppState>, profile: ConnectionProfile, password: Option<String>, username: String, display_name: String, user_password: String) -> AppResult<AuthSession> {
    let pw = pg_password(&profile, password);
    let admin = first_admin(&username, &display_name, &user_password)?;
    postgres_store::load_accounts(&profile, pw.as_deref()).await?;
    postgres_store::create_first_admin(&profile, pw.as_deref(), &admin).await?;
    state.start_session("postgres", admin, Some(profile), pw)
}

#[tauri::command]
async fn admin_list_users(state: State<'_, AppState>) -> AppResult<Vec<User>> {
    let (store, actor) = state.authorize_admin().await?;
    store.list_users_admin(&actor).await
}

#[tauri::command]
async fn admin_update_user(state: State<'_, AppState>, target_id: String, username: String, display_name: String, role: String, email: Option<String>, is_active: bool) -> AppResult<User> {
    let (store, actor) = state.authorize_admin().await?;
    let role = Role::from_str(&role).ok_or_else(|| AppError::Message("invalid role".into()))?;
    let mut updated = store::new_user(&username, &display_name, role, None);
    updated.id = target_id;
    updated.email = email;
    updated.is_active = is_active;
    store.update_user_admin(&actor, &updated).await
}

#[tauri::command]
async fn admin_reset_user_password(state: State<'_, AppState>, target_id: String, password: String) -> AppResult<()> {
    let (store, actor) = state.authorize_admin().await?;
    store.reset_user_password_admin(&actor, &target_id, &password).await
}

#[tauri::command]
async fn admin_delete_user(state: State<'_, AppState>, target_id: String) -> AppResult<()> {
    let (store, actor) = state.authorize_admin().await?;
    store.delete_user_admin(&actor, &target_id).await
}

#[tauri::command]
async fn admin_create_user(state: State<'_, AppState>, username: String, display_name: String, role: String, email: Option<String>, is_active: bool, password: Option<String>) -> AppResult<User> {
    let (store, actor) = state.authorize_admin().await?;
    let role = Role::from_str(&role).ok_or_else(|| AppError::Message("invalid role".into()))?;
    let mut new = store::new_user(&username, &display_name, role, None);
    new.email = email;
    new.is_active = is_active;
    store.create_user_admin(&actor, &new, password.as_deref()).await
}

#[tauri::command]
async fn get_my_profile(state: State<'_, AppState>) -> AppResult<User> {
    let store = state.store().await?;
    state.current_user(store.as_ref()).await
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
async fn update_my_profile(state: State<'_, AppState>, display_name: String, first_name: Option<String>, last_name: Option<String>, phone: Option<String>, service_unit: Option<String>, site: Option<String>, job_title: Option<String>, signature_notes: Option<String>) -> AppResult<User> {
    if state.session()?.mode == "entra" {
        return Err(AppError::Message("profil personnel non applicable (SSO)".into()));
    }
    let store = state.store().await?;
    let mut target = state.current_user(store.as_ref()).await?;
    target.display_name = display_name;
    target.first_name = first_name;
    target.last_name = last_name;
    target.phone = phone;
    target.service_unit = service_unit;
    target.site = site;
    target.job_title = job_title;
    target.signature_notes = signature_notes;
    store.update_my_profile(&target).await
}

#[tauri::command]
async fn change_my_password(state: State<'_, AppState>, old_password: String, new_password: String) -> AppResult<()> {
    let store = state.store().await?;
    let user = state.current_user(store.as_ref()).await?;
    store.change_my_password(&user.id, &old_password, &new_password).await
}

#[tauri::command]
async fn test_postgres(profile: ConnectionProfile, password: Option<String>) -> AppResult<String> {
    let pw = pg_password(&profile, password);
    postgres_store::test_connection(&profile, pw.as_deref()).await
}

#[tauri::command]
fn save_postgres_password(profile: ConnectionProfile, password: String) -> AppResult<()> {
    postgres_store::save_password(&profile, &password)
}

#[tauri::command]
fn entra_authorize(profile: ConnectionProfile) -> AppResult<serde_json::Value> {
    let (verifier, challenge) = entra::pkce_pair();
    let state = uuid::Uuid::new_v4().to_string();
    security::store_secret("entra-pkce-verifier", &verifier)?;
    Ok(serde_json::json!({ "url": entra::authorize_url(&profile, &challenge, &state), "state": state }))
}

#[tauri::command]
async fn fleet_sync_status(state: State<'_, AppState>) -> AppResult<Vec<models::ListSyncStatus>> {
    state.store().await?.fleet_sync_status().await
}

#[tauri::command]
async fn unified_vehicles_cmd(state: State<'_, AppState>) -> AppResult<Vec<models::UnifiedVehicle>> {
    let mut out = state.store().await?.unified_vehicles().await?;
    out.sort_by(|a, b| references::natural_cmp(unified_reference(a), unified_reference(b)));
    Ok(out)
}

fn unified_reference(v: &models::UnifiedVehicle) -> &str {
    if let Some(s) = &v.specs {
        if !s.reference.trim().is_empty() { return s.reference.trim(); }
    }
    if let Some(c) = &v.compteur {
        if let Some(r) = c.ref_id.as_deref() { return r.trim(); }
    }
    ""
}

const KNOWN_LISTS: &[&str] = &[
    "compteur", "specs", "entretiens", "echeances", "relevesKm", "consommationsCarb",
    "cartesCarb", "sinistres", "equipementsSec", "conflitsOutlook", "agents", "fournisseurs",
    "telemetrieObd", "pointageDepot",
];

fn ensure_list(key: &str) -> AppResult<()> {
    if KNOWN_LISTS.contains(&key) {
        Ok(())
    } else {
        Err(AppError::Message(format!("liste FLEET inconnue : {key}")))
    }
}

#[tauri::command]
async fn fleet_list_cmd(
    state: State<'_, AppState>,
    list_key: String,
) -> AppResult<Vec<serde_json::Value>> {
    ensure_list(&list_key)?;
    state.store().await?.fleet_list(&list_key).await
}

/// V1.1.1 — lit la config organisation (préfixe/digits références) depuis `appSettings`
/// via `bloc3_list` (en mode Entra/Graph : repli mémoire de session, pas de liste SharePoint).
async fn org_config(storeapp: &dyn FleetDataStore) -> references::OrganizationConfig {
    let saved = storeapp.bloc3_list("appSettings").await.ok().and_then(|rows| rows.into_iter()
        .find(|r| r.get("id").and_then(|v| v.as_str()) == Some(references::ORG_CONFIG_ID))
        .and_then(|r| store::from_json_tolerant::<references::OrganizationConfig>(r).ok()));
    if let Some(cfg) = saved { return cfg.normalized(); }
    // Jamais configuré : on poursuit la numérotation existante plutôt que d'en commencer une autre.
    let mut cfg = references::OrganizationConfig::default();
    for key in ["specs", "compteur"] {
        let refs: Vec<String> = storeapp.fleet_list(key).await.unwrap_or_default().iter()
            .map(|r| references::reference_of(r, key)).collect();
        if let Some(prefix) = references::infer_prefix(key, &refs) { cfg.reference_prefix = prefix; break; }
    }
    cfg
}

fn add_current_values(cfg: &mut references::AppReferentials, rows: &[serde_json::Value], keys: &[(&str, &str)]) {
    for row in rows {
        for (source, target) in keys {
            if let Some(v) = row.get(*source) {
                for value in references::values_from_json(v) {
                    cfg.add(target, &value);
                }
            }
        }
    }
}

async fn loaded_app_referentials(storeapp: &dyn FleetDataStore, stored: references::AppReferentials) -> references::AppReferentials {
    let mut cfg = stored.normalized();
    let compteurs = storeapp.fleet_list("compteur").await.unwrap_or_default();
    add_current_values(&mut cfg, &compteurs, &[
        ("siteRattachement", "sitesRattachement"),
        ("parking", "parkings"),
        ("service", "services"),
        ("budget", "budgets"),
    ]);
    let cartes = storeapp.fleet_list("cartesCarb").await.unwrap_or_default();
    add_current_values(&mut cfg, &cartes, &[
        ("typesCarb", "typesCarburant"),
        ("typeCarburant", "typesCarburant"),
    ]);
    cfg.normalized()
}

async fn app_referentials(storeapp: &dyn FleetDataStore) -> references::AppReferentials {
    let stored = match storeapp.bloc3_list("appSettings").await {
        Ok(rows) => rows.into_iter()
            .find(|r| r.get("id").and_then(|v| v.as_str()) == Some(references::APP_REFERENTIALS_ID))
            .and_then(|r| store::from_json_tolerant::<references::AppReferentials>(r).ok())
            .unwrap_or_default(),
        Err(_) => references::AppReferentials::default(),
    };
    loaded_app_referentials(storeapp, stored).await
}

/// V1.1.1 — applique unicité + immuabilité de la référence avant écriture.
async fn apply_reference_rules(storeapp: &dyn FleetDataStore, list_key: &str, value: &mut serde_json::Value) -> AppResult<()> {
    if references::context_code(list_key).is_none() { return Ok(()); }
    let rows = storeapp.fleet_list(list_key).await.unwrap_or_default();
    let id = value.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
    let previous = rows.iter().find(|r| !id.is_empty() && r.get("id").and_then(|v| v.as_str()) == Some(id.as_str()));
    let existing_refs: Vec<String> = rows.iter().map(|r| references::reference_of(r, list_key)).filter(|s| !s.is_empty()).collect();
    let incoming = references::reference_of(value, list_key);
    if let Some(prev) = previous {
        let prev_ref = references::reference_of(prev, list_key);
        if !prev_ref.is_empty() {
            references::ensure_immutable(&prev_ref, &incoming)?;
            references::set_reference(value, list_key, &prev_ref);
            return Ok(());
        }
    }
    if incoming.is_empty() {
        let cfg = org_config(storeapp).await;
        // Mentionne aussi les références déjà présentes dans le lot en cours (import séquentiel).
        let mut taken = existing_refs.clone();
        if let Some(next) = cfg.next_for(list_key, &taken) {
            references::set_reference(value, list_key, &next);
            taken.push(next);
        }
        return Ok(());
    }
    references::ensure_unique(&incoming, &existing_refs, None)?;
    // Création avec référence fournie : le compteur (Compteur) / l'agent conservent leur alias historique.
    references::set_reference(value, list_key, &incoming);
    Ok(())
}

#[tauri::command]
async fn fleet_upsert_cmd(
    state: State<'_, AppState>,
    list_key: String,
    value: serde_json::Value,
) -> AppResult<serde_json::Value> {
    ensure_list(&list_key)?;
    let (storeapp, _) = state.authorize_write(&list_key).await?;
    let mut v = value;
    apply_reference_rules(storeapp.as_ref(), &list_key, &mut v).await?;
    storeapp.fleet_upsert(&list_key, v).await
}

#[tauri::command]
async fn fleet_delete_cmd(
    state: State<'_, AppState>,
    list_key: String,
    id: String,
) -> AppResult<()> {
    ensure_list(&list_key)?;
    let (storeapp, _) = state.authorize_write(&list_key).await?;
    storeapp.fleet_delete(&list_key, &id).await
}

/// V1.1.1 — suppression multiple (RBAC vérifié une fois, boucle séquentielle :
/// un échec en cours de lot interrompt et remonte l'erreur, les suppressions déjà
/// effectuées restent acquises — pas de transaction atomique multi-store).
#[tauri::command]
async fn fleet_delete_batch_cmd(
    state: State<'_, AppState>,
    list_key: String,
    ids: Vec<String>,
) -> AppResult<u32> {
    ensure_list(&list_key)?;
    let (storeapp, _) = state.authorize_write(&list_key).await?;
    let mut deleted: u32 = 0;
    for id in &ids {
        if id.trim().is_empty() { continue; }
        storeapp.fleet_delete(&list_key, id).await?;
        deleted += 1;
    }
    Ok(deleted)
}

/// V1.1.1 — configuration organisation (préfixe/digits des références, Admin uniquement en écriture).
#[tauri::command]
async fn get_org_config_cmd(state: State<'_, AppState>) -> AppResult<references::OrganizationConfig> {
    let storeapp = state.store().await?;
    Ok(org_config(storeapp.as_ref()).await)
}

#[tauri::command]
async fn save_org_config_cmd(
    state: State<'_, AppState>,
    config: references::OrganizationConfig,
) -> AppResult<references::OrganizationConfig> {
    // appSettings n'est pas une liste FLEET (ensure_list) : persistance via bloc3_upsert
    // (SQLite/PostgreSQL via fleet_items ; mémoire de session en mode Entra/Graph).
    let (storeapp, _) = state.authorize_write("appSettings").await?;
    let cfg = config.normalized();
    let payload = serde_json::json!({
        "id": references::ORG_CONFIG_ID,
        "referencePrefix": cfg.reference_prefix,
        "referenceDigits": cfg.reference_digits,
    });
    storeapp.bloc3_upsert("appSettings", payload).await?;
    Ok(cfg)
}

#[tauri::command]
async fn get_app_referentials_cmd(state: State<'_, AppState>) -> AppResult<references::AppReferentials> {
    let storeapp = state.store().await?;
    Ok(app_referentials(storeapp.as_ref()).await)
}

#[tauri::command]
async fn save_app_referentials_cmd(
    state: State<'_, AppState>,
    config: references::AppReferentials,
) -> AppResult<references::AppReferentials> {
    let (storeapp, _) = state.authorize_write("appSettings").await?;
    let cfg = loaded_app_referentials(storeapp.as_ref(), config).await;
    let payload = serde_json::to_value(&cfg).map_err(|e| AppError::Message(e.to_string()))?;
    let mut payload = payload;
    if let Some(obj) = payload.as_object_mut() {
        obj.insert("id".into(), serde_json::Value::String(references::APP_REFERENTIALS_ID.into()));
    }
    storeapp.bloc3_upsert("appSettings", payload).await?;
    Ok(cfg)
}

#[tauri::command]
async fn fleet_import_cmd(
    state: State<'_, AppState>,
    list_key: String,
    rows: Vec<serde_json::Value>,
) -> AppResult<serde_json::Value> {
    ensure_list(&list_key)?;
    let (store, _) = state.authorize_write(&list_key).await?;
    let mut ok = 0usize;
    let mut errors: Vec<String> = Vec::new();
    for (i, row) in rows.iter().enumerate() {
        let mut row = row.clone();
        // V1.1.1 — import CSV : référence vide auto-générée, fournie unique conservée, doublon rejeté.
        let applied = apply_reference_rules(store.as_ref(), &list_key, &mut row).await;
        if let Err(e) = applied { errors.push(format!("ligne {} : {}", i + 1, e)); continue; }
        match store.fleet_upsert(&list_key, row).await {
            Ok(_) => ok += 1,
            Err(e) => errors.push(format!("ligne {} : {}", i + 1, e)),
        }
    }
    Ok(serde_json::json!({ "imported": ok, "errors": errors }))
}

/// Écrit un export (CSV/XLSX/PDF en base64) dans le dossier Téléchargements Windows.
#[tauri::command]
fn save_export_file(state: State<'_, AppState>, file_name: String, content_base64: String) -> AppResult<String> {
    state.session()?;
    use base64::{engine::general_purpose::STANDARD, Engine as _};
    let safe: String = file_name
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || "._-".contains(c) { c } else { '_' })
        .collect();
    let name = if safe.trim_matches('.').is_empty() { "nexus-fleet-export".to_string() } else { safe };
    let bytes = STANDARD.decode(content_base64.trim()).map_err(|e| AppError::Message(format!("base64: {e}")))?;
    let dir = std::env::var("USERPROFILE")
        .map(|u| std::path::PathBuf::from(u).join("Downloads"))
        .unwrap_or_else(|_| std::env::current_dir().unwrap_or_else(|_| std::path::PathBuf::from(".")));
    let _ = std::fs::create_dir_all(&dir);
    let path = dir.join(&name);
    std::fs::write(&path, bytes).map_err(|e| AppError::Message(format!("écriture export: {e}")))?;
    Ok(path.to_string_lossy().to_string())
}

// ===== Bloc 3 v1.0.0 : alertes graduées, escalade e-mail, anti-vol OBD & journal CNIL =====
// Lectures ouvertes à tout utilisateur connecté ; écritures (cycle, acquittement,
// réglages, simulation, exception GPS) réservées Admin/Gestionnaire via
// `business::require_write` (liste clé « alertHistory », cohérent avec le miroir TS).

#[tauri::command]
async fn bloc3_list_alerts(state: State<'_, AppState>) -> AppResult<Vec<alerts_engine::AlertRecord>> {
    let store = state.store().await?;
    bloc3::list_alerts_cmd(store.as_ref()).await
}

#[tauri::command]
async fn bloc3_run_cycle(
    state: State<'_, AppState>,
) -> AppResult<bloc3::CycleResult> {
    let (store, _) = state.authorize_write(bloc3::KEY_ALERTS).await?;
    bloc3::run_cycle_cmd(store.as_ref()).await
}

#[tauri::command]
async fn bloc3_acknowledge(
    state: State<'_, AppState>,
    alert_id: String,
    justification: Option<String>,
) -> AppResult<alerts_engine::AlertRecord> {
    let (store, user) = state.authorize_write(bloc3::KEY_ALERTS).await?;
    bloc3::acknowledge_cmd(store.as_ref(), alert_id, user.username, justification).await
}

#[tauri::command]
async fn bloc3_preview_emails(
    state: State<'_, AppState>,
) -> AppResult<Vec<notifier::EmailPreview>> {
    let store = state.store().await?;
    bloc3::preview_emails_cmd(store.as_ref()).await
}

#[tauri::command]
async fn bloc3_get_settings(
    state: State<'_, AppState>,
) -> AppResult<notifier::EscalationSettings> {
    let store = state.store().await?;
    bloc3::get_settings_cmd(store.as_ref()).await
}

#[tauri::command]
async fn bloc3_save_settings(
    state: State<'_, AppState>,
    settings: notifier::EscalationSettings,
    smtp_password: Option<String>,
) -> AppResult<notifier::EscalationSettings> {
    let (store, _) = state.authorize_write(bloc3::KEY_ALERTS).await?;
    bloc3::save_settings_cmd(store.as_ref(), settings, smtp_password).await
}

#[tauri::command]
async fn bloc3_test_email(
    state: State<'_, AppState>,
) -> AppResult<String> {
    let (store, _) = state.authorize_write(bloc3::KEY_ALERTS).await?;
    bloc3::test_email_cmd(store.as_ref()).await
}

#[tauri::command]
async fn bloc3_simulate_obd(
    state: State<'_, AppState>,
    vehicule_spec_id: String,
    event_type: String,
    at: String,
) -> AppResult<Vec<alerts_engine::AlertRecord>> {
    let (store, _) = state.authorize_write(bloc3::KEY_ALERTS).await?;
    bloc3::simulate_obd_cmd(store.as_ref(), vehicule_spec_id, event_type, at).await
}

#[tauri::command]
async fn bloc3_list_cnil(
    state: State<'_, AppState>,
) -> AppResult<Vec<obd_security::CnilAuditEntry>> {
    let store = state.store().await?;
    bloc3::list_cnil_cmd(store.as_ref()).await
}

#[tauri::command]
async fn bloc3_gps_exception(
    state: State<'_, AppState>,
    vehicule_spec_id: String,
    reason: String,
) -> AppResult<obd_security::CnilAuditEntry> {
    let (store, user) = state.authorize_write(bloc3::KEY_ALERTS).await?;
    bloc3::gps_exception_cmd(store.as_ref(), vehicule_spec_id, user.username, reason).await
}

/// Termine la connexion Microsoft et ouvre la session. Le rôle vient des rôles d'application Entra ID.
#[tauri::command]
async fn entra_exchange(state: State<'_, AppState>, profile: ConnectionProfile, code: String) -> AppResult<AuthSession> {
    let verifier = security::load_secret("entra-pkce-verifier")?.unwrap_or_default();
    let (token, id_token) = entra::exchange_code(&profile, &code, &verifier).await?;
    let role = entra::role_from_id_token(&id_token, &profile, chrono::Utc::now().timestamp())?;
    let me = entra::graph_me(&token).await?;
    let text = |k: &str| me[k].as_str().filter(|s| !s.is_empty()).map(str::to_owned);
    let login = text("userPrincipalName").or_else(|| text("mail")).unwrap_or_else(|| "entra".into());
    let name = text("displayName").unwrap_or_else(|| login.clone());
    let mut user = store::new_user(&name, &name, role, None);
    user.id = login.clone();
    user.email = Some(login);
    state.start_session("entra", user, Some(profile), None)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        // V1.0.2 : auto-updater signé (Minisign, endpoint GitHub Releases — voir tauri.conf.json).
        .plugin(tauri_plugin_updater::Builder::new().build())
        // V1.0.2 : redémarrage propre après installation (macOS/Linux ; Windows = installeur NSIS).
        .plugin(tauri_plugin_process::init())
        .manage(AppState::new())
        .invoke_handler(tauri::generate_handler![
            get_readme_content, get_status, create_first_admin, local_login, logout,
            postgres_open, postgres_login, postgres_create_first_admin, test_postgres, save_postgres_password, entra_authorize, entra_exchange, fleet_sync_status, unified_vehicles_cmd,
            fleet_list_cmd, fleet_upsert_cmd, fleet_delete_cmd, fleet_delete_batch_cmd, get_org_config_cmd, save_org_config_cmd, get_app_referentials_cmd, save_app_referentials_cmd, fleet_import_cmd, save_export_file,
            admin_list_users, admin_create_user, admin_update_user, admin_reset_user_password, admin_delete_user,
            get_my_profile, update_my_profile, change_my_password,
            bloc3_list_alerts, bloc3_run_cycle, bloc3_acknowledge, bloc3_preview_emails,
            bloc3_get_settings, bloc3_save_settings, bloc3_test_email, bloc3_simulate_obd,
            bloc3_list_cnil, bloc3_gps_exception,
            backup_vault_before_update
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
