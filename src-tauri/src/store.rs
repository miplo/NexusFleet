use crate::models::{AppError, AppResult, AuthSession, Role, User};
use chrono::Utc;
use std::path::PathBuf;
use uuid::Uuid;

/// Unified trait (CDC §2.2). Async methods are implemented via native async fns.
pub trait FleetDataStore: Send + Sync {
    fn mode(&self) -> &'static str;
    fn list_users(&self) -> AppResult<Vec<User>>;
    fn create_user(&self, actor: &User, user: &User, password: Option<&str>) -> AppResult<User>;
    fn authenticate_local(&self, username: &str, password: &str) -> AppResult<AuthSession>;
    fn set_user_active(&self, actor: &User, target_id: &str, active: bool) -> AppResult<()>;
    fn count_users(&self) -> AppResult<usize>;
}

pub fn validate_self_deactivation(actor_id: &str, target_id: &str, make_active: bool) -> AppResult<()> {
    if !make_active && actor_id == target_id {
        return Err(AppError::Message("auto-deactivation forbidden".into()));
    }
    Ok(())
}

pub fn now_iso() -> String {
    Utc::now().format("%Y-%m-%dT%H:%M:%SZ").to_string()
}

pub fn new_user(username: &str, display_name: &str, role: Role, password_hash: Option<String>) -> User {
    User {
        id: Uuid::new_v4().to_string(),
        username: username.to_owned(),
        display_name: display_name.to_owned(),
        email: None,
        role,
        is_active: true,
        password_hash,
        created_at: now_iso(),
        provider_id: None,
    }
}

pub fn vault_path() -> PathBuf {
    let base = std::env::var("APPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|_| std::env::current_dir().unwrap_or_else(|_| PathBuf::from(".")));
    base.join("Nexus Fleet").join("nexusfleet.nxdb")
}

pub fn make_session(user: &User, mode: &str) -> AuthSession {
    AuthSession {
        user_id: user.id.clone(),
        username: user.username.clone(),
        role: user.role,
        mode: mode.to_owned(),
        issued_at: now_iso(),
        expires_at: now_iso(),
    }
}
