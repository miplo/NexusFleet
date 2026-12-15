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
    fn update_user(&self, actor: &User, updated: &User) -> AppResult<User>;
    fn reset_user_password(&self, actor: &User, target_id: &str, password: &str) -> AppResult<()>;
    fn delete_user(&self, actor: &User, target_id: &str) -> AppResult<()>;
    // Variantes async (PostgreSQL TLS) : par défaut délèguent aux méthodes sync (SQLite local).
    fn list_users_admin<'a>(&'a self, actor: &'a User) -> BoxFuture<'a, AppResult<Vec<User>>> {
        Box::pin(async move { require_admin(actor)?; self.list_users() })
    }
    fn create_user_admin<'a>(&'a self, actor: &'a User, user: &'a User, password: Option<&'a str>) -> BoxFuture<'a, AppResult<User>> {
        Box::pin(async move { self.create_user(actor, user, password) })
    }
    fn update_user_admin<'a>(&'a self, actor: &'a User, updated: &'a User) -> BoxFuture<'a, AppResult<User>> {
        Box::pin(async move { self.update_user(actor, updated) })
    }
    fn reset_user_password_admin<'a>(&'a self, actor: &'a User, target_id: &'a str, password: &'a str) -> BoxFuture<'a, AppResult<()>> {
        Box::pin(async move { self.reset_user_password(actor, target_id, password) })
    }
    // V0.4.0 : profil personnel de l'utilisateur connecté (self-service, pas de droit Admin requis).
    // Par défaut délègues aux méthodes sync (SQLite local) ; PostgreSQL surcharge via *_profile.
    fn get_my_profile<'a>(&'a self, user_id: &'a str) -> BoxFuture<'a, AppResult<User>> {
        Box::pin(async move { self.get_profile_personal(user_id) })
    }
    fn update_my_profile<'a>(&'a self, updated: &'a User) -> BoxFuture<'a, AppResult<User>> {
        Box::pin(async move { self.update_profile_personal(updated) })
    }
    fn change_my_password<'a>(&'a self, user_id: &'a str, old_password: &'a str, new_password: &'a str) -> BoxFuture<'a, AppResult<()>> {
        Box::pin(async move { self.change_password_personal(user_id, old_password, new_password) })
    }
    fn get_profile_personal(&self, _user_id: &str) -> AppResult<User> { Err(AppError::Message("profil personnel non applicable (SSO)".into())) }
    fn update_profile_personal(&self, _updated: &User) -> AppResult<User> { Err(AppError::Message("profil personnel non applicable (SSO)".into())) }
    fn change_password_personal(&self, _user_id: &str, _old_password: &str, _new_password: &str) -> AppResult<()> { Err(AppError::Message("changement de mot de passe non applicable (SSO)".into())) }
    fn delete_user_admin<'a>(&'a self, actor: &'a User, target_id: &'a str) -> BoxFuture<'a, AppResult<()>> {
        Box::pin(async move { self.delete_user(actor, target_id) })
    }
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
    // --- Bloc 3 v1.0.0 : alertes réglementaires, anti-vol OBD, journal CNIL, réglages d'escalade ---
    // Par défaut : persistance via fleet_items (SQLite chiffré / PostgreSQL JSONB).
    // Le store Graph (Entra) surcharge avec un cache mémoire de session.
    fn bloc3_list<'a>(&'a self, key: &'a str) -> BoxFuture<'a, AppResult<Vec<serde_json::Value>>> {
        self.fleet_list(key)
    }
    fn bloc3_upsert<'a>(&'a self, key: &'a str, value: serde_json::Value) -> BoxFuture<'a, AppResult<serde_json::Value>> {
        self.fleet_upsert(key, value)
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

pub fn require_admin(actor: &User) -> AppResult<()> {
    if actor.role.can_administer() && actor.is_active {
        Ok(())
    } else {
        Err(AppError::Message("admin required".into()))
    }
}

/// Garde-fous d'administration d'utilisateur (CDC V0.3.5) :
/// - l'acteur doit être Admin actif ;
/// - on ne peut ni retirer son propre rôle Admin, ni se désactiver soi-même ;
/// - on ne peut ni déclasser/désactiver/supprimer le dernier Administrateur actif.
pub fn validate_admin_user_change(actor: &User, target: &User, new_role: Role, new_active: bool, users: &[User], is_delete: bool) -> AppResult<()> {
    require_admin(actor)?;
    if target.id == actor.id {
        if is_delete {
            return Err(AppError::Message("self deletion forbidden".into()));
        }
        if target.role == Role::Admin && new_role != Role::Admin {
            return Err(AppError::Message("self admin demotion forbidden".into()));
        }
        if !new_active {
            return Err(AppError::Message("self deactivation forbidden".into()));
        }
    }
    let remaining_active_admins = users.iter().filter(|u| {
        u.id != target.id && u.role == Role::Admin && u.is_active
    }).count();
    let target_was_active_admin = target.role == Role::Admin && target.is_active;
    let loses_admin = is_delete || new_role != Role::Admin || !new_active;
    if target_was_active_admin && loses_admin && remaining_active_admins == 0 {
        return Err(AppError::Message("last active administrator protected".into()));
    }
    Ok(())
}

pub fn count_active_admins(users: &[User]) -> usize {
    users.iter().filter(|u| u.role == Role::Admin && u.is_active).count()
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
        first_name: None,
        last_name: None,
        phone: None,
        service_unit: None,
        site: None,
        job_title: None,
        signature_notes: None,
    }
}

/// V0.4.0 : applique uniquement les champs de profil personnel éditables par l'utilisateur lui-même.
/// Email / identifiant, rôle, statut actif et mot de passe ne sont jamais modifiés via ce chemin.
pub fn apply_profile_personal(target: &mut User, updated: &User) {
    target.display_name = updated.display_name.clone();
    target.first_name = updated.first_name.clone();
    target.last_name = updated.last_name.clone();
    target.phone = updated.phone.clone();
    target.service_unit = updated.service_unit.clone();
    target.site = updated.site.clone();
    target.job_title = updated.job_title.clone();
    target.signature_notes = updated.signature_notes.clone();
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
