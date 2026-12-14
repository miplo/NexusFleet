use crate::models::{AppError, AppResult, AuthSession, CompteurVehicule, FLEET_LISTS, ListSyncStatus, Role, SpecsVehicule, UnifiedVehicle, User};
use chrono::Utc;
use std::future::Future;
use std::path::PathBuf;
use std::pin::Pin;
use uuid::Uuid;

pub type BoxFuture<'a, T> = Pin<Box<dyn Future<Output = T> + Send + 'a>>;

/// Unified trait (CDC §2.2). Async methods are implemented via native async fns.
pub trait FleetDataStore: Send + Sync {
    fn mode(&self) -> &'static str;
    fn list_users(&self) -> AppResult<Vec<User>>;
    fn create_user(&self, actor: &User, user: &User, password: Option<&str>) -> AppResult<User>;
    fn authenticate_local(&self, username: &str, password: &str) -> AppResult<AuthSession>;
    fn set_user_active(&self, actor: &User, target_id: &str, active: bool) -> AppResult<()>;
    fn count_users(&self) -> AppResult<usize>;
    // --- v0.2.0 : listes FLEET (générique, clés : voir FLEET_LISTS) ---
    fn fleet_list<'a>(&'a self, key: &'a str) -> BoxFuture<'a, AppResult<Vec<serde_json::Value>>>;
    fn fleet_upsert<'a>(&'a self, key: &'a str, value: serde_json::Value) -> BoxFuture<'a, AppResult<serde_json::Value>>;
    fn fleet_delete<'a>(&'a self, key: &'a str, id: &'a str) -> BoxFuture<'a, AppResult<()>>;
    fn fleet_sync_status<'a>(&'a self) -> BoxFuture<'a, AppResult<Vec<ListSyncStatus>>> {
        Box::pin(async move {
            let mut out = Vec::new();
            for (key, title) in FLEET_LISTS {
                match self.fleet_list(key).await {
                    Ok(items) => out.push(ListSyncStatus { list_key: key.to_string(), title: title.to_string(), count: items.len(), loaded: true, message: None }),
                    Err(e) => out.push(ListSyncStatus { list_key: key.to_string(), title: title.to_string(), count: 0, loaded: false, message: Some(e.to_string()) }),
                }
            }
            Ok(out)
        })
    }
    fn unified_vehicles<'a>(&'a self) -> BoxFuture<'a, AppResult<Vec<UnifiedVehicle>>> {
        Box::pin(async move {
            let compteurs: Vec<CompteurVehicule> = serde_json::from_value(serde_json::Value::Array(self.fleet_list("compteur").await?)).map_err(|e| AppError::Message(format!("compteur decode: {e}")))?;
            let specs: Vec<SpecsVehicule> = serde_json::from_value(serde_json::Value::Array(self.fleet_list("specs").await?)).map_err(|e| AppError::Message(format!("specs decode: {e}")))?;
            Ok(unify_vehicles(compteurs, specs))
        })
    }
}

pub fn unify_vehicles(compteurs: Vec<CompteurVehicule>, specs: Vec<SpecsVehicule>) -> Vec<UnifiedVehicle> {
    let mut out: Vec<UnifiedVehicle> = Vec::new();
    let mut used = vec![false; specs.len()];
    for c in &compteurs {
        let mut found = None;
        if let Some(sid) = &c.vehicule_spec_id {
            if let Some(i) = specs.iter().position(|s| &s.id == sid) { found = Some(i); }
        }
        if found.is_none() {
            if let Some(i) = specs.iter().position(|s| s.ref_vehicule_compteur_id.as_deref() == Some(c.id.as_str())) { found = Some(i); }
        }
        let spec = found.map(|i| { used[i] = true; specs[i].clone() });
        out.push(UnifiedVehicle { compteur: Some(c.clone()), specs: spec });
    }
    for (i, s) in specs.into_iter().enumerate() { if !used[i] { out.push(UnifiedVehicle { compteur: None, specs: Some(s) }); } }
    out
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
