#![allow(dead_code)] // v0.2.0: modèles FLEET consommés par les écrans Bloc 2 (tests de sérialisation actifs)
mod business;
mod entra;
mod graph_lists_store;
mod local_store;
mod models;
mod postgres_store;
mod security;
mod store;

use models::{AppError, AppResult, AuthSession, ConnectionProfile, Role, User};
use std::sync::Mutex;
use store::FleetDataStore;

pub struct AppState {
    pub local: Mutex<Option<local_store::LocalStore>>,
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

/// Contenu du README.md embarqué au moment de la compilation (modale d'aide « ? »).
#[tauri::command]
fn get_readme_content() -> AppResult<String> {
    Ok(include_str!("../../README.md").to_string())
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
    let actor = User { id: "bootstrap".into(), username: String::new(), display_name: String::new(), email: None, role: Role::Admin, is_active: true, password_hash: None, created_at: store::now_iso(), provider_id: None };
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
    match mode.as_str() {
        "entra" => { let p = profile.ok_or_else(|| AppError::Message("profil Entra requis".into()))?; graph_lists_store::GraphListsStore::new(p).unified_vehicles().await }
        "postgres" => { let p = profile.ok_or_else(|| AppError::Message("profil PostgreSQL requis".into()))?; let pw = postgres_store::load_password(&p).ok().flatten(); let store = postgres_store::PostgresStore::connect(p, pw).await?; store.unified_vehicles().await }
        _ => { let p = store::vault_path(); let s = local_store::LocalStore::open(p)?; s.unified_vehicles().await }
    }
}
/// Ouvre le store adapté au mode (Local / PostgreSQL TLS / Entra Lists).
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

/// Résout le rôle de l'acteur : en mode local lu en BDD ; en PostgreSQL/Entra,
/// l'app n'a pas de session utilisateur locale — on fait foi au rôle déclaré
/// par l'écran de connexion (référencé côté UI, jamais persisté).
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
    Role::from_str(&r).ok_or_else(|| AppError::Message(format!("rbac: rôle invalide « {r} »")))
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
    open_store(&mode, profile).await?.fleet_upsert(&list_key, value).await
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
        match store.fleet_upsert(&list_key, row.clone()).await {
            Ok(_) => ok += 1,
            Err(e) => errors.push(format!("ligne {} : {}", i + 1, e)),
        }
    }
    Ok(serde_json::json!({ "imported": ok, "errors": errors }))
}

/// Écrit un export (CSV/XLSX/PDF en base64) dans le dossier Téléchargements Windows.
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
    std::fs::write(&path, bytes).map_err(|e| AppError::Message(format!("écriture export: {e}")))?;
    Ok(path.to_string_lossy().to_string())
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
        .manage(AppState { local: Mutex::new(None) })
        .invoke_handler(tauri::generate_handler![
            get_readme_content, get_status, create_first_admin, local_login, list_users, create_user,
            set_user_active, test_postgres, save_postgres_password, entra_authorize, entra_exchange, fleet_sync_status, unified_vehicles_cmd,
            fleet_list_cmd, fleet_upsert_cmd, fleet_delete_cmd, fleet_import_cmd, save_export_file
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
