use crate::models::{AppError, AppResult, AuthSession, CompteurVehicule, FLEET_LISTS, ListSyncStatus, Role, SpecsVehicule, UnifiedVehicle, User};
use chrono::Utc;
use std::future::Future;
use std::path::PathBuf;
use std::pin::Pin;
use uuid::Uuid;

/// Supprime récursivement les clés `null` pour que `#[serde(default)]` s'applique.
/// Évite les erreurs "invalid type: null, expected ..." sur les imports CSV (cellules vides).
pub fn strip_nulls(value: &mut serde_json::Value) {
    match value {
        serde_json::Value::Object(map) => {
            map.retain(|_, v| !v.is_null());
            for v in map.values_mut() {
                strip_nulls(v);
            }
        }
        serde_json::Value::Array(arr) => {
            for v in arr.iter_mut() {
                strip_nulls(v);
            }
        }
        _ => {}
    }
}

pub fn from_json_tolerant<T: serde::de::DeserializeOwned>(mut value: serde_json::Value) -> Result<T, serde_json::Error> {
    strip_nulls(&mut value);
    serde_json::from_value(value)
}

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
            // V1.1.1 — décodage tolérant : on skippe les lignes invalides et on nettoie les `null`
            // (ex: cellules CSV vides) pour laisser `#[serde(default)]` s'appliquer.
            let compteurs_raw = self.fleet_list("compteur").await.unwrap_or_default();
            let compteurs: Vec<CompteurVehicule> = compteurs_raw
                .into_iter()
                .filter_map(|v| from_json_tolerant(v).ok())
                .collect();
            let specs_raw = self.fleet_list("specs").await.unwrap_or_default();
            let specs: Vec<SpecsVehicule> = specs_raw
                .into_iter()
                .filter_map(|v| from_json_tolerant(v).ok())
                .collect();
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

/// Contrôle identifiant + mot de passe (Argon2id) d'un compte actif. Le message d'erreur est
/// volontairement identique dans tous les cas de refus.
pub fn verify_login(users: &[User], username: &str, password: &str) -> AppResult<User> {
    let refused = || AppError::Message("Identifiants invalides.".into());
    let user = users.iter().find(|u| u.username == username && u.is_active).ok_or_else(refused)?;
    let hash = user.password_hash.as_deref().ok_or_else(refused)?;
    if password.is_empty() || !crate::security::verify_password(password, hash) { return Err(refused()); }
    Ok(user.clone())
}

/// Vrai si aucun administrateur actif ne peut se connecter : seule situation où la création
/// du premier administrateur est autorisée.
pub fn needs_first_admin(users: &[User]) -> bool {
    !users.iter().any(|u| u.role == Role::Admin && u.is_active && u.password_hash.is_some())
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

// ===== V1.0.2 : sauvegarde automatique du coffre local avant mise à jour =====

/// Chemin du snapshot pré-update : `<coffre>.pre-update.bak`
/// (ex. `nexusfleet.nxdb.pre-update.bak`, à côté du coffre).
pub fn pre_update_backup_path(vault: &std::path::Path) -> PathBuf {
    let mut s = vault.as_os_str().to_owned();
    s.push(".pre-update.bak");
    PathBuf::from(s)
}

/// Résultat de `backup_vault_before_update` (sérialisé vers le frontend).
/// `backupPath` est `null` hors mode Local (PostgreSQL / Microsoft 365 : aucune
/// donnée locale à protéger, la mise à jour n'est jamais bloquée).
#[derive(Debug, Clone, serde::Serialize)]
pub struct PreUpdateBackup {
    pub mode: String,
    #[serde(rename = "backupPath")]
    pub backup_path: Option<String>,
    pub backed_up: bool,
}

/// Copie atomique du coffre `.nxdb` vers `<coffre>.nxdb.pre-update.bak` :
/// écriture dans un fichier temporaire du même dossier, `fsync`, puis
/// renommage atomique sur la destination (jamais de `.bak` tronqué ou partiel).
/// Les fichiers `-wal`/`-shm` SQLite sont **exclus** : ils ne sont pas copiés
/// (un snapshot cohérent exige une copie du seul fichier principal ; l'appelant
/// ferme au préalable le store local — voir `backup_vault_before_update`).
fn atomic_copy_vault(vault: &std::path::Path) -> AppResult<PathBuf> {
    use std::io::Write;
    let dest = pre_update_backup_path(vault);
    let dir = dest.parent().ok_or_else(|| AppError::Message("pre-update backup: dossier parent introuvable".into()))?;
    std::fs::create_dir_all(dir)
        .map_err(|e| AppError::Message(format!("pre-update backup: création dossier {} : {e}", dir.display())))?;
    let bytes = std::fs::read(vault)
        .map_err(|e| AppError::Message(format!("pre-update backup: lecture coffre {} : {e}", vault.display())))?;
    let tmp_name = format!("nexusfleet-pre-update-{}.tmp", Uuid::new_v4());
    let tmp = dir.join(tmp_name);
    {
        let mut f = std::fs::File::create(&tmp)
            .map_err(|e| AppError::Message(format!("pre-update backup: création {} : {e}", tmp.display())))?;
        f.write_all(&bytes)
            .map_err(|e| AppError::Message(format!("pre-update backup: écriture {} : {e}", tmp.display())))?;
        f.sync_all()
            .map_err(|e| AppError::Message(format!("pre-update backup: fsync {} : {e}", tmp.display())))?;
    }
    std::fs::rename(&tmp, &dest).map_err(|e| {
        let _ = std::fs::remove_file(&tmp);
        AppError::Message(format!("pre-update backup: renommage vers {} : {e}", dest.display()))
    })?;
    Ok(dest)
}

/// Sauvegarde préalable du coffre local avant téléchargement/installation d'une
/// mise à jour (V1.0.2). En mode **Local chiffré**, copie atomiquement le coffre
/// `.nxdb` vers `<coffre>.nxdb.pre-update.bak`. En mode **PostgreSQL** ou
/// **Microsoft 365**, retourne un statut propre (`backedUp: false`,
/// `backupPath: null`) sans bloquer la mise à jour.
///
/// `close_local` déconnecte le store local ouvert (point de montage SQLite) afin
/// que la copie du fichier principal soit cohérente ; il est invoqué uniquement
/// en mode Local, avant la copie.
pub fn backup_vault_before_update(mode: &str, vault: &std::path::Path, close_local: impl FnOnce()) -> AppResult<PreUpdateBackup> {
    if mode != "local" {
        return Ok(PreUpdateBackup {
            mode: mode.to_owned(),
            backup_path: None,
            backed_up: false,
        });
    }
    // Point de montage SQLite fermé : le fichier principal est stable pour la copie.
    close_local();
    let dest = atomic_copy_vault(vault)?;
    Ok(PreUpdateBackup {
        mode: mode.to_owned(),
        backup_path: Some(dest.to_string_lossy().to_string()),
        backed_up: true,
    })
}

#[cfg(test)]
#[allow(clippy::items_after_test_module)]
mod pre_update_backup_tests {
    use super::*;

    fn tmp_vault() -> PathBuf {
        let p = std::env::temp_dir().join(format!("nexusfleet-preupdate-test-{}.nxdb", Uuid::new_v4()));
        std::fs::write(&p, b"vault-bytes-v1.0.2").expect("write temp vault");
        p
    }

    #[test]
    fn pre_update_backup_copies_vault_atomically() {
        let vault = tmp_vault();
        let dest_expected = pre_update_backup_path(&vault);
        let result = backup_vault_before_update("local", &vault, || {}).expect("local backup");
        assert!(result.backed_up);
        assert_eq!(result.mode, "local");
        assert_eq!(result.backup_path.as_deref(), Some(dest_expected.to_string_lossy().as_ref()));
        assert_eq!(std::fs::read(&dest_expected).expect("read .bak"), b"vault-bytes-v1.0.2");
        assert!(std::fs::read(&vault).expect("read vault").starts_with(b"vault-bytes"));
        // Aucun fichier temporaire résiduel dans le dossier.
        let leftovers: Vec<_> = std::fs::read_dir(vault.parent().unwrap())
            .expect("read_dir")
            .filter_map(|e| e.ok())
            .map(|e| e.file_name().to_string_lossy().to_string())
            .filter(|n| n.starts_with("nexusfleet-pre-update-"))
            .collect();
        assert!(leftovers.is_empty(), "fichiers temporaires résiduels : {leftovers:?}");
        let _ = std::fs::remove_file(&vault);
        let _ = std::fs::remove_file(&dest_expected);
    }

    #[test]
    fn pre_update_backup_skips_remote_modes_without_blocking() {
        let vault = tmp_vault();
        for mode in ["postgres", "entra"] {
            let dest = pre_update_backup_path(&vault);
            let _ = std::fs::remove_file(&dest);
            let result = backup_vault_before_update(mode, &vault, || panic!("close_local ne doit pas être appelé hors mode local")).expect("remote status");
            assert!(!result.backed_up);
            assert_eq!(result.backup_path, None);
            assert_eq!(result.mode, mode);
            assert!(!dest.exists(), "aucun .bak en mode {mode}");
        }
        let _ = std::fs::remove_file(&vault);
    }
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
