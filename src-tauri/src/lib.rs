#![allow(dead_code)] // v0.2.0: modèles HTC consommés par les écrans Bloc 2 (tests de sérialisation actifs)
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
async fn htc_sync_status(mode: String, profile: Option<ConnectionProfile>) -> AppResult<Vec<models::ListSyncStatus>> {
    match mode.as_str() {
        "entra" => { let p = profile.ok_or_else(|| AppError::Message("profil Entra requis".into()))?; graph_lists_store::GraphListsStore::new(p).htc_sync_status().await }
        "postgres" => { let p = profile.ok_or_else(|| AppError::Message("profil PostgreSQL requis".into()))?; let pw = postgres_store::load_password(&p).ok().flatten(); let store = postgres_store::PostgresStore::connect(p, pw).await?; store.htc_sync_status().await }
        _ => { let p = store::vault_path(); let s = local_store::LocalStore::open(p)?; s.htc_sync_status().await }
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
            get_status, create_first_admin, local_login, list_users, create_user,
            set_user_active, test_postgres, save_postgres_password, entra_authorize, entra_exchange, htc_sync_status, unified_vehicles_cmd
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
