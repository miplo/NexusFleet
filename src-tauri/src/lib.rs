#![allow(dead_code)] // v0.2.0: modÃƒÆ’Ã‚Â¨les FLEET consommÃƒÆ’Ã‚Â©s par les ÃƒÆ’Ã‚Â©crans Bloc 2 (tests de sÃƒÆ’Ã‚Â©rialisation actifs)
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
use std::sync::Mutex;
use store::FleetDataStore;

pub struct AppState {
    pub local: Mutex<Option<local_store::LocalStore>>,
}

/// Construit un `User` avec les champs de profil personnel V0.4.0 vides.
fn blank_user(id: &str, username: &str, display_name: &str, role: Role) -> User {
    User {
        id: id.to_owned(), username: username.to_owned(), display_name: display_name.to_owned(),
        email: None, role, is_active: true, password_hash: None, created_at: store::now_iso(), provider_id: None,
        first_name: None, last_name: None, phone: None, service_unit: None, site: None, job_title: None, signature_notes: None,
    }
}

fn with_local<T>(state: &AppState, f: impl FnOnce(&local_store::LocalStore) -> AppResult<T>) -> AppResult<T> {
    let guard = state.local.lock().map_err(|_| AppError::Message("lock poisoned".into()))?;
    let store = guard.as_ref().ok_or_else(|| AppError::Message("local store not opened".into()))?;
    f(store)
}

fn open_local(state: &AppState) -> AppResult<()> {
    let path = store::vault_path();
    let s = local_store::LocalStore::open(path)?;
    let mut guard = state.local.lock().map_err(|_| AppError::Message("lock poisoned".into()))?;
    *guard = Some(s);
    Ok(())
}

/// Contenu du README.md embarquÃƒÆ’Ã‚Â© au moment de la compilation (modale d'aide Ãƒâ€šÃ‚Â« ? Ãƒâ€šÃ‚Â»).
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
fn backup_vault_before_update(state: tauri::State<'_, AppState>, mode: String) -> AppResult<store::PreUpdateBackup> {
    store::backup_vault_before_update(&mode, &store::vault_path(), || {
        if let Ok(mut guard) = state.local.lock() {
            *guard = None;
        }
    })
}

#[tauri::command]
fn get_status(state: tauri::State<'_, AppState>) -> AppResult<serde_json::Value> {
    let _ = open_local(&state);
    let count = with_local(&state, |s| s.count_users()).unwrap_or(0);
    Ok(serde_json::json!({ "mode": "local", "userCount": count, "needsFirstAdmin": count == 0 }))
}

#[tauri::command]
fn create_first_admin(state: tauri::State<'_, AppState>, username: String, display_name: String, password: String) -> AppResult<User> {
    open_local(&state)?;
    let actor = blank_user("bootstrap", "", "", Role::Admin);
    let new = store::new_user(&username, &display_name, Role::Admin, None);
    with_local(&state, |s| s.create_user(&actor, &new, Some(&password)))
}

#[tauri::command]
fn local_login(state: tauri::State<'_, AppState>, username: String, password: String) -> AppResult<AuthSession> {
    open_local(&state)?;
    with_local(&state, |s| s.authenticate_local(&username, &password))
}

#[tauri::command]
fn list_users(state: tauri::State<'_, AppState>) -> AppResult<Vec<User>> {
    open_local(&state)?;
    with_local(&state, |s| s.list_users())
}

#[tauri::command]
fn create_user(state: tauri::State<'_, AppState>, actor_id: String, username: String, display_name: String, role: String, password: Option<String>) -> AppResult<User> {
    open_local(&state)?;
    let role = Role::from_str(&role).ok_or_else(|| AppError::Message("invalid role".into()))?;
    let users = with_local(&state, |s| s.list_users())?;
    let actor = users.iter().find(|u| u.id == actor_id).cloned()
        .ok_or_else(|| AppError::Message("actor not found".into()))?;
    let new = store::new_user(&username, &display_name, role, None);
    with_local(&state, |s| s.create_user(&actor, &new, password.as_deref()))
}

#[tauri::command]
fn set_user_active(state: tauri::State<'_, AppState>, actor_id: String, target_id: String, active: bool) -> AppResult<()> {
    open_local(&state)?;
    let users = with_local(&state, |s| s.list_users())?;
    let actor = users.iter().find(|u| u.id == actor_id).cloned()
        .ok_or_else(|| AppError::Message("actor not found".into()))?;
    with_local(&state, |s| s.set_user_active(&actor, &target_id, active))
}

async fn resolve_actor(mode: &str, profile: Option<ConnectionProfile>, actor_id: Option<String>, actor_role: Option<String>, actor_username: Option<String>) -> AppResult<User> {
    if mode == "local" {
        let store = local_store::LocalStore::open(store::vault_path())?;
        let users = store.list_users()?;
        let id = actor_id.unwrap_or_default();
        let actor = users.iter().find(|u| u.id == id).cloned()
            .ok_or_else(|| AppError::Message("actor not found".into()))?;
        store::require_admin(&actor)?;
        return Ok(actor);
    }
    if mode == "postgres" {
        if let Some(p) = &profile {
            let pw = postgres_store::load_password(p).ok().flatten();
            if let Ok(store) = postgres_store::PostgresStore::connect(p.clone(), pw).await {
                let probe = blank_user("", "", "", Role::Admin);
                if let Ok(users) = store.list_users_admin(&probe).await {
                    let id = actor_id.clone().unwrap_or_default();
                    let uname = actor_username.clone().unwrap_or_default();
                    if let Some(u) = users.iter().find(|u| (!id.is_empty() && u.id == id) || (!uname.is_empty() && u.username == uname)) {
                        let actor = u.clone();
                        store::require_admin(&actor)?;
                        return Ok(actor);
                    }
                    if !users.is_empty() {
                        return Err(AppError::Message("admin required: acteur distant introuvable".into()));
                    }
                }
            }
        }
    }
    let role = Role::from_str(actor_role.as_deref().unwrap_or("")).unwrap_or(Role::FleetManager);
    if !role.can_administer() { return Err(AppError::Message("admin required".into())); }
    Ok(blank_user(&actor_id.unwrap_or_else(|| "remote-admin".into()), &actor_username.unwrap_or_default(), "", role))
}

#[tauri::command]
async fn admin_list_users(mode: String, profile: Option<ConnectionProfile>, actor_id: Option<String>, actor_role: Option<String>, actor_username: Option<String>) -> AppResult<Vec<User>> {
    let actor = resolve_actor(&mode, profile.clone(), actor_id, actor_role, actor_username).await?;
    open_store(&mode, profile).await?.list_users_admin(&actor).await
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
async fn admin_update_user(mode: String, profile: Option<ConnectionProfile>, actor_id: Option<String>, actor_role: Option<String>, actor_username: Option<String>, target_id: String, username: String, display_name: String, role: String, email: Option<String>, is_active: bool) -> AppResult<User> {
    let actor = resolve_actor(&mode, profile.clone(), actor_id, actor_role, actor_username).await?;
    let role = Role::from_str(&role).ok_or_else(|| AppError::Message("invalid role".into()))?;
    let mut updated = blank_user(&target_id, &username, &display_name, role);
    updated.email = email;
    updated.is_active = is_active;
    open_store(&mode, profile).await?.update_user_admin(&actor, &updated).await
}

#[tauri::command]
async fn admin_reset_user_password(mode: String, profile: Option<ConnectionProfile>, actor_id: Option<String>, actor_role: Option<String>, actor_username: Option<String>, target_id: String, password: String) -> AppResult<()> {
    let actor = resolve_actor(&mode, profile.clone(), actor_id, actor_role, actor_username).await?;
    open_store(&mode, profile).await?.reset_user_password_admin(&actor, &target_id, &password).await
}

#[tauri::command]
async fn admin_delete_user(mode: String, profile: Option<ConnectionProfile>, actor_id: Option<String>, actor_role: Option<String>, actor_username: Option<String>, target_id: String) -> AppResult<()> {
    let actor = resolve_actor(&mode, profile.clone(), actor_id, actor_role, actor_username).await?;
    open_store(&mode, profile).await?.delete_user_admin(&actor, &target_id).await
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
async fn admin_create_user(mode: String, profile: Option<ConnectionProfile>, actor_id: Option<String>, actor_role: Option<String>, actor_username: Option<String>, username: String, display_name: String, role: String, email: Option<String>, is_active: bool, password: Option<String>) -> AppResult<User> {
    let actor = resolve_actor(&mode, profile.clone(), actor_id, actor_role, actor_username).await?;
    let role = Role::from_str(&role).ok_or_else(|| AppError::Message("invalid role".into()))?;
    let mut new = store::new_user(&username, &display_name, role, None);
    new.email = email;
    new.is_active = is_active;
    open_store(&mode, profile).await?.create_user_admin(&actor, &new, password.as_deref()).await
}

/// V0.4.0 : résout l'utilisateur connecté pour le profil personnel (self-service).
/// Local : relu dans le coffre par `user_id`. PostgreSQL : relu dans la table `users` (id ou username),
/// repli synthétique si la table est vide (mode « catalogue »). Entra : profil SSO synthétique en lecture seule.
async fn resolve_self(mode: &str, profile: Option<ConnectionProfile>, user_id: Option<String>, username: Option<String>, role_hint: Option<String>) -> AppResult<User> {
    if mode == "local" {
        let id = user_id.unwrap_or_default();
        if id.is_empty() {
            return Err(AppError::Message("user not found".into()));
        }
        let store = local_store::LocalStore::open(store::vault_path())?;
        return store.get_profile_personal(&id);
    }
    if mode == "postgres" {
        if let Some(p) = &profile {
            let pw = postgres_store::load_password(p).ok().flatten();
            if let Ok(store) = postgres_store::PostgresStore::connect(p.clone(), pw).await {
                let probe = blank_user("", "", "", Role::Admin);
                if let Ok(users) = store.list_users_admin(&probe).await {
                    let id = user_id.clone().unwrap_or_default();
                    let uname = username.clone().unwrap_or_default();
                    if let Some(u) = users.iter().find(|u| (!id.is_empty() && u.id == id) || (!uname.is_empty() && u.username == uname)) {
                        return Ok(u.clone());
                    }
                    if !users.is_empty() {
                        return Err(AppError::Message("user not found".into()));
                    }
                }
            }
        }
        let role = Role::from_str(role_hint.as_deref().unwrap_or("")).unwrap_or(Role::FleetManager);
        Ok(blank_user(&user_id.unwrap_or_else(|| "postgres".into()), &username.unwrap_or_default(), "", role))
    } else {
        // Entra ID (SSO) : aucun store local ; profil synthétique issu de la session, lecture seule côté UI.
        let role = Role::from_str(role_hint.as_deref().unwrap_or("")).unwrap_or(Role::FleetManager);
        Ok(blank_user(&user_id.unwrap_or_else(|| "entra".into()), &username.unwrap_or_default(), "", role))
    }
}

#[tauri::command]
async fn get_my_profile(mode: String, profile: Option<ConnectionProfile>, user_id: Option<String>, username: Option<String>, role_hint: Option<String>) -> AppResult<User> {
    resolve_self(&mode, profile, user_id, username, role_hint).await
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
async fn update_my_profile(mode: String, profile: Option<ConnectionProfile>, user_id: Option<String>, username: Option<String>, role_hint: Option<String>, display_name: String, first_name: Option<String>, last_name: Option<String>, phone: Option<String>, service_unit: Option<String>, site: Option<String>, job_title: Option<String>, signature_notes: Option<String>) -> AppResult<User> {
    // Identité verrouillée côté Rust : seul l'ID/session authentifié fait foi, jamais le rôle/email transmis.
    let mut target = resolve_self(&mode, profile.clone(), user_id, username, role_hint).await?;
    if mode == "entra" {
        return Err(AppError::Message("profil personnel non applicable (SSO)".into()));
    }
    target.display_name = display_name;
    target.first_name = first_name;
    target.last_name = last_name;
    target.phone = phone;
    target.service_unit = service_unit;
    target.site = site;
    target.job_title = job_title;
    target.signature_notes = signature_notes;
    open_store(&mode, profile).await?.update_my_profile(&target).await
}

#[tauri::command]
async fn change_my_password(mode: String, profile: Option<ConnectionProfile>, user_id: Option<String>, username: Option<String>, role_hint: Option<String>, old_password: String, new_password: String) -> AppResult<()> {
    let target = resolve_self(&mode, profile.clone(), user_id, username, role_hint).await?;
    open_store(&mode, profile).await?.change_my_password(&target.id, &old_password, &new_password).await
}

#[tauri::command]
async fn test_postgres(profile: ConnectionProfile, password: Option<String>) -> AppResult<String> {
    let pw = password.or_else(|| postgres_store::load_password(&profile).ok().flatten());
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
    let _ = security::store_secret("entra-pkce-verifier", &verifier);
    let _ = security::store_secret("entra-state", &state);
    Ok(serde_json::json!({ "url": entra::authorize_url(&profile, &challenge, &state), "state": state }))
}

#[tauri::command]
async fn fleet_sync_status(mode: String, profile: Option<ConnectionProfile>) -> AppResult<Vec<models::ListSyncStatus>> {
    match mode.as_str() {
        "entra" => { let p = profile.ok_or_else(|| AppError::Message("profil Entra requis".into()))?; graph_lists_store::GraphListsStore::new(p).fleet_sync_status().await }
        "postgres" => { let p = profile.ok_or_else(|| AppError::Message("profil PostgreSQL requis".into()))?; let pw = postgres_store::load_password(&p).ok().flatten(); let store = postgres_store::PostgresStore::connect(p, pw).await?; store.fleet_sync_status().await }
        _ => { let p = store::vault_path(); let s = local_store::LocalStore::open(p)?; s.fleet_sync_status().await }
    }
}
#[tauri::command]
async fn unified_vehicles_cmd(mode: String, profile: Option<ConnectionProfile>) -> AppResult<Vec<models::UnifiedVehicle>> {
    let mut out = match mode.as_str() {
        "entra" => { let p = profile.ok_or_else(|| AppError::Message("profil Entra requis".into()))?; graph_lists_store::GraphListsStore::new(p).unified_vehicles().await? }
        "postgres" => { let p = profile.ok_or_else(|| AppError::Message("profil PostgreSQL requis".into()))?; let pw = postgres_store::load_password(&p).ok().flatten(); let store = postgres_store::PostgresStore::connect(p, pw).await?; store.unified_vehicles().await? }
        _ => { let p = store::vault_path(); let s = local_store::LocalStore::open(p)?; s.unified_vehicles().await? }
    };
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
/// Ouvre le store adaptÃƒÆ’Ã‚Â© au mode (Local / PostgreSQL TLS / Entra Lists).
async fn open_store(
    mode: &str,
    profile: Option<ConnectionProfile>,
) -> AppResult<Box<dyn FleetDataStore>> {
    match mode {
        "entra" => {
            let p = profile.ok_or_else(|| AppError::Message("profil Entra requis".into()))?;
            Ok(Box::new(graph_lists_store::GraphListsStore::new(p)))
        }
        "postgres" => {
            let p = profile.ok_or_else(|| AppError::Message("profil PostgreSQL requis".into()))?;
            let pw = postgres_store::load_password(&p).ok().flatten();
            Ok(Box::new(postgres_store::PostgresStore::connect(p, pw).await?))
        }
        _ => Ok(Box::new(local_store::LocalStore::open(store::vault_path())?)),
    }
}

/// RÃƒÆ’Ã‚Â©sout le rÃƒÆ’Ã‚Â´le de l'acteur : en mode local lu en BDD ; en PostgreSQL/Entra,
/// l'app n'a pas de session utilisateur locale ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â on fait foi au rÃƒÆ’Ã‚Â´le dÃƒÆ’Ã‚Â©clarÃƒÆ’Ã‚Â©
/// par l'ÃƒÆ’Ã‚Â©cran de connexion (rÃƒÆ’Ã‚Â©fÃƒÆ’Ã‚Â©rencÃƒÆ’Ã‚Â© cÃƒÆ’Ã‚Â´tÃƒÆ’Ã‚Â© UI, jamais persistÃƒÆ’Ã‚Â©).
fn resolve_role(actor_role: Option<String>, actor_id: Option<String>, mode: &str) -> AppResult<Role> {
    if mode == "local" {
        // Lecture directe du coffre local (le store est ouvert par get_status/login).
        let store = local_store::LocalStore::open(store::vault_path())?;
        let users = store.list_users()?;
        let id = actor_id.unwrap_or_default();
        if let Some(u) = users.iter().find(|u| u.id == id && u.is_active) {
            return Ok(u.role);
        }
        return Err(AppError::Message("rbac: acteur local introuvable ou inactif".into()));
    }
    let r = actor_role.unwrap_or_else(|| "FleetManager".to_string());
    Role::from_str(&r).ok_or_else(|| AppError::Message(format!("rbac: rÃƒÆ’Ã‚Â´le invalide Ãƒâ€šÃ‚Â« {r} Ãƒâ€šÃ‚Â»")))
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
    mode: String,
    profile: Option<ConnectionProfile>,
    list_key: String,
) -> AppResult<Vec<serde_json::Value>> {
    ensure_list(&list_key)?;
    open_store(&mode, profile).await?.fleet_list(&list_key).await
}

/// V1.1.1 — lit la config organisation (préfixe/digits références) depuis `appSettings`
/// via `bloc3_list` (en mode Entra/Graph : repli mémoire de session, pas de liste SharePoint).
async fn org_config(storeapp: &dyn FleetDataStore) -> references::OrganizationConfig {
    match storeapp.bloc3_list("appSettings").await {
        Ok(rows) => rows.into_iter()
            .find(|r| r.get("id").and_then(|v| v.as_str()) == Some(references::ORG_CONFIG_ID))
            .and_then(|r| store::from_json_tolerant::<references::OrganizationConfig>(r).ok())
            .unwrap_or_default().normalized(),
        Err(_) => references::OrganizationConfig::default(),
    }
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
    mode: String,
    profile: Option<ConnectionProfile>,
    actor_id: Option<String>,
    actor_role: Option<String>,
    list_key: String,
    value: serde_json::Value,
) -> AppResult<serde_json::Value> {
    ensure_list(&list_key)?;
    let role = resolve_role(actor_role, actor_id, &mode)?;
    business::require_write(&role, &list_key)?;
    let storeapp = open_store(&mode, profile).await?;
    let mut v = value;
    apply_reference_rules(storeapp.as_ref(), &list_key, &mut v).await?;
    storeapp.fleet_upsert(&list_key, v).await
}

#[tauri::command]
async fn fleet_delete_cmd(
    mode: String,
    profile: Option<ConnectionProfile>,
    actor_id: Option<String>,
    actor_role: Option<String>,
    list_key: String,
    id: String,
) -> AppResult<()> {
    ensure_list(&list_key)?;
    let role = resolve_role(actor_role, actor_id, &mode)?;
    business::require_write(&role, &list_key)?;
    open_store(&mode, profile).await?.fleet_delete(&list_key, &id).await
}

/// V1.1.1 — suppression multiple (RBAC vérifié une fois, boucle séquentielle :
/// un échec en cours de lot interrompt et remonte l'erreur, les suppressions déjà
/// effectuées restent acquises — pas de transaction atomique multi-store).
#[tauri::command]
async fn fleet_delete_batch_cmd(
    mode: String,
    profile: Option<ConnectionProfile>,
    actor_id: Option<String>,
    actor_role: Option<String>,
    list_key: String,
    ids: Vec<String>,
) -> AppResult<u32> {
    ensure_list(&list_key)?;
    let role = resolve_role(actor_role, actor_id, &mode)?;
    business::require_write(&role, &list_key)?;
    let storeapp = open_store(&mode, profile).await?;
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
async fn get_org_config_cmd(mode: String, profile: Option<ConnectionProfile>) -> AppResult<references::OrganizationConfig> {
    let storeapp = open_store(&mode, profile).await?;
    Ok(org_config(storeapp.as_ref()).await)
}

#[tauri::command]
async fn save_org_config_cmd(
    mode: String,
    profile: Option<ConnectionProfile>,
    actor_id: Option<String>,
    actor_role: Option<String>,
    config: references::OrganizationConfig,
) -> AppResult<references::OrganizationConfig> {
    // appSettings n'est pas une liste FLEET (ensure_list) : persistance via bloc3_upsert
    // (SQLite/PostgreSQL via fleet_items ; mémoire de session en mode Entra/Graph).
    let role = resolve_role(actor_role, actor_id, &mode)?;
    business::require_write(&role, "appSettings")?;
    let cfg = config.normalized();
    let storeapp = open_store(&mode, profile).await?;
    let payload = serde_json::json!({
        "id": references::ORG_CONFIG_ID,
        "referencePrefix": cfg.reference_prefix,
        "referenceDigits": cfg.reference_digits,
    });
    storeapp.bloc3_upsert("appSettings", payload).await?;
    Ok(cfg)
}

#[tauri::command]
async fn get_app_referentials_cmd(mode: String, profile: Option<ConnectionProfile>) -> AppResult<references::AppReferentials> {
    let storeapp = open_store(&mode, profile).await?;
    Ok(app_referentials(storeapp.as_ref()).await)
}

#[tauri::command]
async fn save_app_referentials_cmd(
    mode: String,
    profile: Option<ConnectionProfile>,
    actor_id: Option<String>,
    actor_role: Option<String>,
    config: references::AppReferentials,
) -> AppResult<references::AppReferentials> {
    let role = resolve_role(actor_role, actor_id, &mode)?;
    business::require_write(&role, "appSettings")?;
    let storeapp = open_store(&mode, profile).await?;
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
    mode: String,
    profile: Option<ConnectionProfile>,
    actor_id: Option<String>,
    actor_role: Option<String>,
    list_key: String,
    rows: Vec<serde_json::Value>,
) -> AppResult<serde_json::Value> {
    ensure_list(&list_key)?;
    let role = resolve_role(actor_role, actor_id, &mode)?;
    business::require_write(&role, &list_key)?;
    let store = open_store(&mode, profile).await?;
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

/// ÃƒÆ’Ã¢â‚¬Â°crit un export (CSV/XLSX/PDF en base64) dans le dossier TÃƒÆ’Ã‚Â©lÃƒÆ’Ã‚Â©chargements Windows.
#[tauri::command]
fn save_export_file(file_name: String, content_base64: String) -> AppResult<String> {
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
    std::fs::write(&path, bytes).map_err(|e| AppError::Message(format!("ÃƒÆ’Ã‚Â©criture export: {e}")))?;
    Ok(path.to_string_lossy().to_string())
}

// ===== Bloc 3 v1.0.0 : alertes graduées, escalade e-mail, anti-vol OBD & journal CNIL =====
// Lectures ouvertes à tout utilisateur connecté ; écritures (cycle, acquittement,
// réglages, simulation, exception GPS) réservées Admin/Gestionnaire via
// `business::require_write` (liste clé « alertHistory », cohérent avec le miroir TS).

fn bloc3_write_guard(mode: &str, actor_id: Option<String>, actor_role: Option<String>) -> AppResult<()> {
    let role = resolve_role(actor_role, actor_id, mode)?;
    business::require_write(&role, bloc3::KEY_ALERTS)
}

#[tauri::command]
async fn bloc3_list_alerts(mode: String, profile: Option<ConnectionProfile>) -> AppResult<Vec<alerts_engine::AlertRecord>> {
    let store = open_store(&mode, profile).await?;
    bloc3::list_alerts_cmd(store.as_ref()).await
}

#[tauri::command]
async fn bloc3_run_cycle(
    mode: String,
    profile: Option<ConnectionProfile>,
    actor_id: Option<String>,
    actor_role: Option<String>,
) -> AppResult<bloc3::CycleResult> {
    bloc3_write_guard(&mode, actor_id, actor_role)?;
    let store = open_store(&mode, profile).await?;
    bloc3::run_cycle_cmd(store.as_ref()).await
}

#[tauri::command]
async fn bloc3_acknowledge(
    mode: String,
    profile: Option<ConnectionProfile>,
    actor_id: Option<String>,
    actor_role: Option<String>,
    alert_id: String,
    actor: String,
    justification: Option<String>,
) -> AppResult<alerts_engine::AlertRecord> {
    bloc3_write_guard(&mode, actor_id, actor_role)?;
    let store = open_store(&mode, profile).await?;
    bloc3::acknowledge_cmd(store.as_ref(), alert_id, actor, justification).await
}

#[tauri::command]
async fn bloc3_preview_emails(
    mode: String,
    profile: Option<ConnectionProfile>,
) -> AppResult<Vec<notifier::EmailPreview>> {
    let store = open_store(&mode, profile).await?;
    bloc3::preview_emails_cmd(store.as_ref()).await
}

#[tauri::command]
async fn bloc3_get_settings(
    mode: String,
    profile: Option<ConnectionProfile>,
) -> AppResult<notifier::EscalationSettings> {
    let store = open_store(&mode, profile).await?;
    bloc3::get_settings_cmd(store.as_ref()).await
}

#[tauri::command]
async fn bloc3_save_settings(
    mode: String,
    profile: Option<ConnectionProfile>,
    actor_id: Option<String>,
    actor_role: Option<String>,
    settings: notifier::EscalationSettings,
    smtp_password: Option<String>,
) -> AppResult<notifier::EscalationSettings> {
    bloc3_write_guard(&mode, actor_id, actor_role)?;
    let store = open_store(&mode, profile).await?;
    bloc3::save_settings_cmd(store.as_ref(), settings, smtp_password).await
}

#[tauri::command]
async fn bloc3_test_email(
    mode: String,
    profile: Option<ConnectionProfile>,
    actor_id: Option<String>,
    actor_role: Option<String>,
) -> AppResult<String> {
    bloc3_write_guard(&mode, actor_id, actor_role)?;
    let store = open_store(&mode, profile).await?;
    bloc3::test_email_cmd(store.as_ref()).await
}

#[tauri::command]
async fn bloc3_simulate_obd(
    mode: String,
    profile: Option<ConnectionProfile>,
    actor_id: Option<String>,
    actor_role: Option<String>,
    vehicule_spec_id: String,
    event_type: String,
    at: String,
) -> AppResult<Vec<alerts_engine::AlertRecord>> {
    bloc3_write_guard(&mode, actor_id, actor_role)?;
    let store = open_store(&mode, profile).await?;
    bloc3::simulate_obd_cmd(store.as_ref(), vehicule_spec_id, event_type, at).await
}

#[tauri::command]
async fn bloc3_list_cnil(
    mode: String,
    profile: Option<ConnectionProfile>,
) -> AppResult<Vec<obd_security::CnilAuditEntry>> {
    let store = open_store(&mode, profile).await?;
    bloc3::list_cnil_cmd(store.as_ref()).await
}

#[tauri::command]
async fn bloc3_gps_exception(
    mode: String,
    profile: Option<ConnectionProfile>,
    actor_id: Option<String>,
    actor_role: Option<String>,
    vehicule_spec_id: String,
    actor: String,
    reason: String,
) -> AppResult<obd_security::CnilAuditEntry> {
    bloc3_write_guard(&mode, actor_id, actor_role)?;
    let store = open_store(&mode, profile).await?;
    bloc3::gps_exception_cmd(store.as_ref(), vehicule_spec_id, actor, reason).await
}

#[tauri::command]
async fn entra_exchange(profile: ConnectionProfile, code: String) -> AppResult<serde_json::Value> {
    let verifier = security::load_secret("entra-pkce-verifier")?.unwrap_or_default();
    let token = entra::exchange_code(&profile, &code, &verifier).await?;
    let me = entra::graph_me(&token).await?;
    Ok(me)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        // V1.0.2 : auto-updater signé (Minisign, endpoint GitHub Releases — voir tauri.conf.json).
        .plugin(tauri_plugin_updater::Builder::new().build())
        // V1.0.2 : redémarrage propre après installation (macOS/Linux ; Windows = installeur NSIS).
        .plugin(tauri_plugin_process::init())
        .manage(AppState { local: Mutex::new(None) })
        .invoke_handler(tauri::generate_handler![
            get_readme_content, get_status, create_first_admin, local_login, list_users, create_user,
            set_user_active, test_postgres, save_postgres_password, entra_authorize, entra_exchange, fleet_sync_status, unified_vehicles_cmd,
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
