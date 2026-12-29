use crate::models::{AppError, AppResult, AuthSession, Role, User};
use crate::security;
use crate::store::{make_session, validate_admin_user_change, validate_self_deactivation, BoxFuture, FleetDataStore};
use rusqlite::{params, Connection, DatabaseName};
use std::fs;
use std::io::{Cursor, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

/// Coffre local : la base SQLite ne vit qu'en mémoire ; seul un fichier chiffré
/// AES-256-GCM est écrit sur le disque, après chaque modification.
pub struct LocalStore {
    path: PathBuf,
    key: [u8; 32],
    conn: Mutex<Connection>,
    // Verrou exclusif : deux instances écraseraient mutuellement leurs modifications.
    _lock: fs::File,
}
const SQLITE_MAGIC: &[u8] = b"SQLite format 3\0";

fn io_err(what: &str, path: &Path, e: impl std::fmt::Display) -> AppError {
    AppError::Message(format!("{what} ({}) : {e}", path.display()))
}
fn with_suffix(path: &Path, suffix: &str) -> PathBuf {
    let mut s = path.as_os_str().to_owned();
    s.push(suffix);
    PathBuf::from(s)
}
fn load_into_memory(bytes: Vec<u8>) -> AppResult<Connection> {
    let mut conn = Connection::open_in_memory().map_err(|e| AppError::Message(format!("sqlite open: {e}")))?;
    let len = bytes.len();
    if len > 0 {
        conn.deserialize_read_exact(DatabaseName::Main, Cursor::new(bytes), len, false)
            .map_err(|e| AppError::Message(format!("sqlite load: {e}")))?;
    }
    Ok(conn)
}
/// Écrit le contenu chiffré dans un fichier temporaire, le relit pour contrôle, puis remplace la cible.
fn write_sealed(path: &Path, key: &[u8; 32], plaintext: &[u8]) -> AppResult<()> {
    let sealed = security::seal_vault(key, plaintext)?;
    let tmp = with_suffix(path, ".tmp");
    let result = (|| {
        let mut f = fs::File::create(&tmp).map_err(|e| io_err("Écriture du coffre", &tmp, e))?;
        f.write_all(&sealed).map_err(|e| io_err("Écriture du coffre", &tmp, e))?;
        f.sync_all().map_err(|e| io_err("Écriture du coffre", &tmp, e))?;
        drop(f);
        let back = fs::read(&tmp).map_err(|e| io_err("Contrôle du coffre", &tmp, e))?;
        if back != sealed { return Err(AppError::Message("Contrôle du coffre : contenu relu différent.".into())); }
        fs::rename(&tmp, path).map_err(|e| io_err("Remplacement du coffre", path, e))
    })();
    if result.is_err() { let _ = fs::remove_file(&tmp); }
    result
}
/// Lit une ancienne base en clair (≤ 1.2.11) par SQLite, afin d'appliquer un éventuel journal en attente.
fn read_plaintext_db(path: &Path) -> AppResult<Vec<u8>> {
    let conn = Connection::open(path).map_err(|e| io_err("Lecture de l'ancien coffre", path, e))?;
    let check: String = conn.query_row("PRAGMA integrity_check", [], |r| r.get(0)).map_err(|e| io_err("Contrôle de l'ancien coffre", path, e))?;
    if check != "ok" { return Err(io_err("Contrôle de l'ancien coffre", path, check)); }
    let data = conn.serialize(DatabaseName::Main).map_err(|e| io_err("Lecture de l'ancien coffre", path, e))?.to_vec();
    Ok(data)
}
fn is_plaintext_db(path: &Path) -> bool {
    use std::io::Read;
    let mut head = [0u8; 16];
    fs::File::open(path).and_then(|mut f| f.read_exact(&mut head)).is_ok() && head == SQLITE_MAGIC
}
pub const FLEET_SCHEMA: &str = r#"
CREATE TABLE IF NOT EXISTS compteur (id TEXT PRIMARY KEY, ref_id TEXT, vehicule_spec_id TEXT, site_rattachement TEXT, parking TEXT, assurance TEXT, photo_url TEXT, disponible INTEGER, service TEXT, budget TEXT, etag TEXT);
CREATE TABLE IF NOT EXISTS specs (id TEXT PRIMARY KEY, reference TEXT, titre TEXT, categorie TEXT, ref_vehicule_compteur_id TEXT, marque TEXT, version TEXT, energie TEXT, genre TEXT, type_vehicule TEXT, immat TEXT, mise_en_circ TEXT, dimensions_pneus TEXT, num_serie TEXT, code_certif_immat TEXT, valeur_ht REAL, statut TEXT, commentaire TEXT, date_acquisition TEXT, mode_acquisition TEXT, agenda_outlook TEXT, period_rev_km REAL, period_rev_mois REAL, obd_device_id TEXT, cnil_geo_enabled INTEGER, service_hours_start TEXT, service_hours_end TEXT, etag TEXT);
CREATE TABLE IF NOT EXISTS entretiens (id TEXT PRIMARY KEY, titre TEXT, vehicule_spec_id TEXT, date_interv TEXT, prestataire_id TEXT, facture_jointe INTEGER, immobilisation_reelle REAL, interv_couverte_garantie INTEGER, description TEXT, date_restit TEXT, montant_devis_ht REAL, cout_reel_ttc REAL, type_intervention TEXT, etag TEXT);
CREATE TABLE IF NOT EXISTS echeances (id TEXT PRIMARY KEY, titre TEXT, vehicule_spec_id TEXT, type_controle TEXT, date_cont TEXT, date_ent TEXT, date_poll TEXT, prestataire_id TEXT, airbag INTEGER, etag TEXT);
CREATE TABLE IF NOT EXISTS releves_km (id TEXT PRIMARY KEY, titre TEXT, vehicule_spec_id TEXT, date TEXT, kilometrage REAL, agent_id TEXT, source TEXT, etag TEXT);
CREATE TABLE IF NOT EXISTS consommations_carb (id TEXT PRIMARY KEY, titre TEXT, vehicule_compteur_id TEXT, type_carte_carb TEXT, ref_carte_carb TEXT, date TEXT, litres REAL, montant REAL, kilometrage REAL, etag TEXT);
CREATE TABLE IF NOT EXISTS cartes_carb (id TEXT PRIMARY KEY, titre TEXT, nom_fourn TEXT, ref_carte TEXT, date_validite TEXT, commentaires TEXT, code TEXT, types_carb TEXT, etag TEXT);
CREATE TABLE IF NOT EXISTS sinistres (id TEXT PRIMARY KEY, vehicule_compteur_id TEXT, conducteur_agent_id TEXT, date TEXT, description TEXT, cout REAL, statut_dossier TEXT, etag TEXT);
CREATE TABLE IF NOT EXISTS equipements_sec (id TEXT PRIMARY KEY, titre TEXT, vehicule_spec_id TEXT, date_controle TEXT, controleur_agent_id TEXT, gilet_hv INTEGER, triangle INTEGER, constat_amiable INTEGER, ampoules_fusibles INTEGER, date_peremp_trousse TEXT, date_verif_extinc TEXT, conforme INTEGER, observations TEXT, etag TEXT);
CREATE TABLE IF NOT EXISTS conflits_outlook (id TEXT PRIMARY KEY, titre TEXT, vehicule_spec_id TEXT, agent_concerne_id TEXT, debut_conflit TEXT, fin_conflit TEXT, origine TEXT, statut_conflit TEXT, commentaire TEXT, etag TEXT);
CREATE TABLE IF NOT EXISTS agents (id TEXT PRIMARY KEY, titre TEXT, reference_agent TEXT, agent_nom TEXT, agent_email TEXT, categorie_util TEXT, statut TEXT, site_principal TEXT, date_arrivee TEXT, date_depart TEXT, charte_info_signee INTEGER, date_signat_charte TEXT, sensib_cybersecu INTEGER, date_dern_sensib TEXT, observ_si TEXT, emails_supp TEXT, profil TEXT, initiales TEXT, pole TEXT, etag TEXT);
CREATE TABLE IF NOT EXISTS fournisseurs (id TEXT PRIMARY KEY, titre TEXT, nom_fournis TEXT, type_fournis TEXT, contact_princ TEXT, tel TEXT, adresse TEXT, site_web TEXT, num_contrat_marche TEXT, date_deb_contrat TEXT, date_fin_contrat TEXT, actif INTEGER, commentaire TEXT, etag TEXT);
CREATE TABLE IF NOT EXISTS telemetrie_obd (id TEXT PRIMARY KEY, vehicule_spec_id TEXT, obd_device_id TEXT, recorded_at TEXT, latitude REAL, longitude REAL, speed_kmh REAL, fuel_level_pct REAL, fuel_used_litres REAL, odometer_km REAL, event_type TEXT, cnil_suppressed INTEGER, etag TEXT);
CREATE TABLE IF NOT EXISTS pointage_depot (id TEXT PRIMARY KEY, vehicule_spec_id TEXT, agent_id TEXT, depot TEXT, checked_at TEXT, method TEXT, direction TEXT, etag TEXT);
CREATE TABLE IF NOT EXISTS alert_history (id TEXT PRIMARY KEY, dedup_key TEXT, vehicule_spec_id TEXT, vehicle_label TEXT, immat TEXT, service TEXT, kind TEXT, level TEXT, check_type TEXT, due_date TEXT, days_left INTEGER, km_left REAL, current_km REAL, recipients TEXT, status TEXT, generated_at TEXT, acknowledged_at TEXT, acknowledged_by TEXT, justification TEXT, message TEXT, etag TEXT);
CREATE TABLE IF NOT EXISTS cnil_audit_log (id TEXT PRIMARY KEY, at TEXT, vehicule_spec_id TEXT, vehicle_label TEXT, actor TEXT, reason TEXT, confidential INTEGER, etag TEXT);
CREATE TABLE IF NOT EXISTS app_settings (id TEXT PRIMARY KEY, payload TEXT, etag TEXT);
CREATE TABLE IF NOT EXISTS fleet_items (list_key TEXT NOT NULL, id TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (list_key, id));
"#;
pub const FLEET_TABLES: &[(&str, &str)] = &[("compteur","compteur"),("specs","specs"),("entretiens","entretiens"),("echeances","echeances"),("relevesKm","releves_km"),("consommationsCarb","consommations_carb"),("cartesCarb","cartes_carb"),("sinistres","sinistres"),("equipementsSec","equipements_sec"),("conflitsOutlook","conflits_outlook"),("agents","agents"),("fournisseurs","fournisseurs"),("telemetrieObd","telemetrie_obd"),("pointageDepot","pointage_depot"),("alertHistory","alert_history"),("cnilAuditLog","cnil_audit_log"),("appSettings","app_settings")];
fn fleet_table(key: &str) -> AppResult<&'static str> { FLEET_TABLES.iter().find(|(k,_)| *k == key).map(|(_,t)| *t).ok_or_else(|| AppError::Message(format!("unknown FLEET list key: {key}"))) }
const SCHEMA: &str = "CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, display_name TEXT NOT NULL, email TEXT, role TEXT NOT NULL, is_active INTEGER NOT NULL DEFAULT 1, password_hash TEXT, created_at TEXT NOT NULL, provider_id TEXT, first_name TEXT, last_name TEXT, phone TEXT, service_unit TEXT, site TEXT, job_title TEXT, signature_notes TEXT);";
const PROFILE_COLS: &[&str] = &["first_name", "last_name", "phone", "service_unit", "site", "job_title", "signature_notes"];
const USERS_SELECT: &str = "SELECT id,username,display_name,email,role,is_active,password_hash,created_at,provider_id,first_name,last_name,phone,service_unit,site,job_title,signature_notes FROM users";

impl LocalStore {
    pub fn open(path: PathBuf) -> AppResult<Self> {
        let sealed_exists = fs::read(&path).map(|b| security::is_sealed_vault(&b)).unwrap_or(false);
        let key = security::load_or_create_master_key(!sealed_exists)?;
        Self::open_with_key(path, key)
    }

    pub fn open_with_key(path: PathBuf, key: [u8; 32]) -> AppResult<Self> {
        if let Some(p) = path.parent() { fs::create_dir_all(p).map_err(|e| io_err("Création du dossier", p, e))?; }
        let lock_path = with_suffix(&path, ".lock");
        let lock = fs::OpenOptions::new().create(true).truncate(false).write(true).open(&lock_path)
            .map_err(|e| io_err("Verrou du coffre", &lock_path, e))?;
        lock.try_lock().map_err(|_| AppError::Message("Le coffre local est déjà ouvert dans une autre fenêtre de Nexus Fleet.".into()))?;

        let conn = load_into_memory(Self::read_vault(&path, &key)?)?;
        Self::migrate_schema(&conn)?;
        let store = LocalStore { path, key, conn: Mutex::new(conn), _lock: lock };
        // Première écriture : crée le coffre, ou remplace l'ancienne base en clair par sa version chiffrée.
        {
            let conn = store.lock()?;
            store.persist(&conn)?;
        }
        store.seal_legacy_leftovers()?;
        Ok(store)
    }

    /// Contenu SQLite du coffre ; vide si le coffre n'existe pas encore.
    /// Un fichier non reconnu est une erreur : il n'est jamais écrasé.
    fn read_vault(path: &Path, key: &[u8; 32]) -> AppResult<Vec<u8>> {
        let raw = match fs::read(path) {
            Ok(raw) => raw,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
            Err(e) => return Err(io_err("Lecture du coffre", path, e)),
        };
        if raw.is_empty() { return Ok(raw); }
        if raw.starts_with(SQLITE_MAGIC) { return read_plaintext_db(path); }
        security::open_vault(key, &raw)
    }

    /// Versions ≤ 1.2.11 : chiffre la sauvegarde pré-mise à jour restée en clair et retire
    /// l'ancien instantané `.nxdb-enc`, devenu inutile.
    fn seal_legacy_leftovers(&self) -> AppResult<()> {
        let backup = crate::store::pre_update_backup_path(&self.path);
        if is_plaintext_db(&backup) {
            write_sealed(&backup, &self.key, &read_plaintext_db(&backup)?)?;
        }
        for p in [self.path.with_extension("nxdb-enc"), self.path.with_extension("nxdb-tmp"),
                  with_suffix(&self.path, "-journal"), with_suffix(&self.path, "-wal"), with_suffix(&self.path, "-shm")] {
            match fs::remove_file(&p) {
                Err(e) if e.kind() != std::io::ErrorKind::NotFound => return Err(io_err("Suppression d'un ancien fichier", &p, e)),
                _ => {}
            }
        }
        Ok(())
    }

    fn migrate_schema(conn: &Connection) -> AppResult<()> {
        conn.execute_batch(SCHEMA).map_err(|e| AppError::Message(format!("sqlite schema: {e}")))?;
        conn.execute_batch(FLEET_SCHEMA).map_err(|e| AppError::Message(format!("sqlite fleet schema: {e}")))?;
        let columns = |table: &str| -> AppResult<Vec<String>> {
            let mut stmt = conn.prepare(&format!("PRAGMA table_info({table})")).map_err(|e| AppError::Message(e.to_string()))?;
            let rows = stmt.query_map([], |row| row.get::<_, String>(1)).map_err(|e| AppError::Message(e.to_string()))?;
            Ok(rows.flatten().collect())
        };
        if !columns("specs")?.iter().any(|c| c == "reference") {
            conn.execute("ALTER TABLE specs ADD COLUMN reference TEXT", []).map_err(|e| AppError::Message(format!("migration reference: {e}")))?;
        }
        // V0.4.0 : colonnes de profil personnel sur `users` (bases existantes).
        let existing = columns("users")?;
        for col in PROFILE_COLS {
            if !existing.iter().any(|c| c == col) {
                conn.execute(&format!("ALTER TABLE users ADD COLUMN {col} TEXT"), []).map_err(|e| AppError::Message(format!("migration profil {col}: {e}")))?;
            }
        }
        Ok(())
    }

    fn lock(&self) -> AppResult<std::sync::MutexGuard<'_, Connection>> {
        self.conn.lock().map_err(|_| AppError::Message("lock poisoned".into()))
    }

    fn persist(&self, conn: &Connection) -> AppResult<()> {
        let data = conn.serialize(DatabaseName::Main).map_err(|e| AppError::Message(format!("sqlite serialize: {e}")))?;
        write_sealed(&self.path, &self.key, &data)
    }

    /// Applique une modification puis l'écrit sur le disque. En cas d'échec, la mémoire est
    /// rétablie depuis le coffre : l'interface n'affiche jamais une donnée non enregistrée.
    fn mutate(&self, change: impl FnOnce(&Connection) -> AppResult<()>) -> AppResult<()> {
        let mut conn = self.lock()?;
        let result = change(&conn).and_then(|()| self.persist(&conn));
        if result.is_err() {
            *conn = load_into_memory(Self::read_vault(&self.path, &self.key)?)?;
        }
        result
    }
    fn row_to_user(row: &rusqlite::Row<'_>) -> rusqlite::Result<User> {
        let role_s: String = row.get(4)?;
        Ok(User { id: row.get(0)?, username: row.get(1)?, display_name: row.get(2)?, email: row.get(3)?, role: Role::from_str(&role_s).unwrap_or(Role::FieldAgent), is_active: row.get::<_, i64>(5)? != 0, password_hash: row.get(6)?, created_at: row.get(7)?, provider_id: row.get(8)?, first_name: row.get(9)?, last_name: row.get(10)?, phone: row.get(11)?, service_unit: row.get(12)?, site: row.get(13)?, job_title: row.get(14)?, signature_notes: row.get(15)? })
    }
}
impl FleetDataStore for LocalStore {
    fn mode(&self) -> &'static str { "local" }
    fn list_users(&self) -> AppResult<Vec<User>> {
        let conn = self.lock()?;
        let mut stmt = conn.prepare(&format!("{USERS_SELECT} ORDER BY created_at")).map_err(|e| AppError::Message(e.to_string()))?;
        let rows = stmt.query_map([], Self::row_to_user).map_err(|e| AppError::Message(e.to_string()))?;
        let mut out = Vec::new();
        for r in rows { out.push(r.map_err(|e| AppError::Message(e.to_string()))?); }
        Ok(out)
    }
    fn create_user(&self, actor: &User, user: &User, password: Option<&str>) -> AppResult<User> {
        if !actor.role.can_administer() && self.count_users().unwrap_or(0) > 0 { return Err(AppError::Message("admin required".into())); }
        let mut u = user.clone();
        if let Some(pw) = password { if !pw.is_empty() { u.password_hash = Some(security::hash_password(pw)?); } }
        self.mutate(|conn| {
          conn.execute("INSERT INTO users (id,username,display_name,email,role,is_active,password_hash,created_at,provider_id,first_name,last_name,phone,service_unit,site,job_title,signature_notes) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16)", params![u.id,u.username,u.display_name,u.email,u.role.as_str(),u.is_active as i64,u.password_hash,u.created_at,u.provider_id,u.first_name,u.last_name,u.phone,u.service_unit,u.site,u.job_title,u.signature_notes]).map_err(|e| AppError::Message(format!("insert user: {e}")))?; Ok(()) })?;
         Ok(u)
    }
    fn authenticate_local(&self, username: &str, password: &str) -> AppResult<AuthSession> {
        let user = crate::store::verify_login(&self.list_users()?, username, password)?;
        Ok(make_session(&user, self.mode()))
    }
    fn set_user_active(&self, actor: &User, target_id: &str, active: bool) -> AppResult<()> {
        if !actor.role.can_administer() { return Err(AppError::Message("admin required".into())); }
        validate_self_deactivation(&actor.id, target_id, active)?;
        let users = self.list_users()?;
        let target = users.iter().find(|u| u.id == target_id).cloned()
            .ok_or_else(|| AppError::Message("user not found".into()))?;
        validate_admin_user_change(actor, &target, target.role, active, &users, false)?;
        self.mutate(|conn| { conn.execute("UPDATE users SET is_active=?1 WHERE id=?2", params![active as i64, target_id]).map_err(|e| AppError::Message(e.to_string()))?; Ok(()) })?;
         Ok(())
    }
    fn update_user(&self, actor: &User, updated: &User) -> AppResult<User> {
        let users = self.list_users()?;
        let target = users.iter().find(|u| u.id == updated.id).cloned()
            .ok_or_else(|| AppError::Message("user not found".into()))?;
        validate_admin_user_change(actor, &target, updated.role, updated.is_active, &users, false)?;
        if users.iter().any(|u| u.id != updated.id && u.username == updated.username) {
            return Err(AppError::Message("username already exists".into()));
        }
        let mut out = target.clone();
        out.display_name = updated.display_name.clone();
        out.username = updated.username.clone();
        out.email = updated.email.clone();
        out.role = updated.role;
        out.is_active = updated.is_active;
        self.mutate(|conn| {
          conn.execute("UPDATE users SET username=?1, display_name=?2, email=?3, role=?4, is_active=?5 WHERE id=?6",
            params![out.username, out.display_name, out.email, out.role.as_str(), out.is_active as i64, out.id])
            .map_err(|e| AppError::Message(format!("update user: {e}")))?; Ok(()) })?;
         Ok(out)
    }
    fn reset_user_password(&self, actor: &User, target_id: &str, password: &str) -> AppResult<()> {
        if password.is_empty() { return Err(AppError::Message("password required".into())); }
        let users = self.list_users()?;
        if !users.iter().any(|u| u.id == target_id) { return Err(AppError::Message("user not found".into())); }
        // Acteur résolu depuis la BDD : rôle vérifié strictement.
        let stored_actor = users.iter().find(|u| u.id == actor.id).cloned()
            .ok_or_else(|| AppError::Message("actor not found".into()))?;
        crate::store::require_admin(&stored_actor)?;
        let hash = security::hash_password(password)?;
        self.mutate(|conn| {
          conn.execute("UPDATE users SET password_hash=?1 WHERE id=?2", params![hash, target_id]).map_err(|e| AppError::Message(e.to_string()))?; Ok(()) })?;
         Ok(())
    }
    fn delete_user(&self, actor: &User, target_id: &str) -> AppResult<()> {
        let users = self.list_users()?;
        let target = users.iter().find(|u| u.id == target_id).cloned()
            .ok_or_else(|| AppError::Message("user not found".into()))?;
        validate_admin_user_change(actor, &target, target.role, target.is_active, &users, true)?;
        self.mutate(|conn| {
          conn.execute("DELETE FROM users WHERE id=?1", params![target_id]).map_err(|e| AppError::Message(e.to_string()))?; Ok(()) })?;
         Ok(())
    }
    fn fleet_upsert<'a>(&'a self, key: &'a str, value: serde_json::Value) -> BoxFuture<'a, AppResult<serde_json::Value>> {
        Box::pin(async move {
            let table = fleet_table(key)?;
            let mut v = value;
            crate::store::strip_nulls(&mut v);
            if v["id"].as_str().unwrap_or("").is_empty() { v["id"] = serde_json::Value::String(uuid::Uuid::new_v4().to_string()); }
            let id = v["id"].as_str().unwrap_or_default().to_owned();
            let payload = serde_json::to_string(&v).map_err(|e| AppError::Message(e.to_string()))?;
            self.mutate(|conn| {
              conn.execute(&format!("INSERT OR REPLACE INTO {table} (id, etag) VALUES (?1, ?2)"), params![id, v["etag"].as_str()]).map_err(|e| AppError::Message(format!("fleet upsert: {e}")))?;
              conn.execute("INSERT OR REPLACE INTO fleet_items (list_key, id, payload) VALUES (?1, ?2, ?3)", params![key, id, payload]).map_err(|e| AppError::Message(format!("fleet mirror: {e}")))?; Ok(()) })?;
            
            Ok(v)
        })
    }
    fn fleet_list<'a>(&'a self, key: &'a str) -> BoxFuture<'a, AppResult<Vec<serde_json::Value>>> {
        Box::pin(async move {
            let _ = fleet_table(key)?;
            let conn = self.lock()?;
            let mut stmt = conn.prepare("SELECT payload FROM fleet_items WHERE list_key=?1 ORDER BY id").map_err(|e| AppError::Message(e.to_string()))?;
            let rows = stmt.query_map(params![key], |row| row.get::<_, String>(0)).map_err(|e| AppError::Message(e.to_string()))?;
            let mut out = Vec::new();
            for r in rows {
                let s = r.map_err(|e| AppError::Message(e.to_string()))?;
                let mut v: serde_json::Value = serde_json::from_str(&s).map_err(|e| AppError::Message(e.to_string()))?;
                crate::store::strip_nulls(&mut v);
                out.push(v);
            }
            Ok(out)
        })
    }
    fn fleet_delete<'a>(&'a self, key: &'a str, id: &'a str) -> BoxFuture<'a, AppResult<()>> {
        Box::pin(async move {
            let table = fleet_table(key)?;
            self.mutate(|conn| {
              conn.execute(&format!("DELETE FROM {table} WHERE id=?1"), params![id]).map_err(|e| AppError::Message(e.to_string()))?;
              conn.execute("DELETE FROM fleet_items WHERE list_key=?1 AND id=?2", params![key, id]).map_err(|e| AppError::Message(e.to_string()))?; Ok(()) })?;
            
            Ok(())
        })
    }
    fn get_profile_personal(&self, user_id: &str) -> AppResult<User> {
        self.list_users()?.into_iter().find(|u| u.id == user_id)
            .ok_or_else(|| AppError::Message("user not found".into()))
    }
    fn update_profile_personal(&self, updated: &User) -> AppResult<User> {
        let target = self.get_profile_personal(&updated.id)?;
        let mut out = target;
        crate::store::apply_profile_personal(&mut out, updated);
        self.mutate(|conn| {
          conn.execute("UPDATE users SET display_name=?1, first_name=?2, last_name=?3, phone=?4, service_unit=?5, site=?6, job_title=?7, signature_notes=?8 WHERE id=?9",
            params![out.display_name, out.first_name, out.last_name, out.phone, out.service_unit, out.site, out.job_title, out.signature_notes, out.id])
            .map_err(|e| AppError::Message(format!("update profile: {e}")))?; Ok(()) })?;
         Ok(out)
    }
    fn change_password_personal(&self, user_id: &str, old_password: &str, new_password: &str) -> AppResult<()> {
        if new_password.is_empty() { return Err(AppError::Message("password required".into())); }
        let target = self.get_profile_personal(user_id)?;
        let current = target.password_hash.as_deref()
            .ok_or_else(|| AppError::Message("no password set".into()))?;
        if !security::verify_password(old_password, current) {
            return Err(AppError::Message("Identifiants invalides.".into()));
        }
        let hash = security::hash_password(new_password)?;
        self.mutate(|conn| {
          conn.execute("UPDATE users SET password_hash=?1 WHERE id=?2", params![hash, user_id]).map_err(|e| AppError::Message(e.to_string()))?; Ok(()) })?;
         Ok(())
    }
    fn count_users(&self) -> AppResult<usize> { Ok(self.list_users()?.len()) }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::{count_active_admins, new_user};

    fn tmp_store() -> LocalStore {
        let path = std::env::temp_dir().join(format!("nexusfleet-test-{}.db", uuid::Uuid::new_v4()));
        LocalStore::open_with_key(path, KEY).expect("open temp store")
    }
    const KEY: [u8; 32] = [42u8; 32];

    fn tmp_dir() -> PathBuf {
        let d = std::env::temp_dir().join(format!("nexusfleet-vault-{}", uuid::Uuid::new_v4()));
        fs::create_dir_all(&d).unwrap();
        d
    }
    fn block<T>(f: impl std::future::Future<Output = T>) -> T {
        tokio::runtime::Builder::new_current_thread().build().unwrap().block_on(f)
    }
    fn contains(hay: &[u8], needle: &[u8]) -> bool { hay.windows(needle.len()).any(|w| w == needle) }

    #[test]
    fn vault_never_touches_disk_in_plaintext_and_survives_reopen() {
        let dir = tmp_dir();
        let path = dir.join("nexusfleet.nxdb");
        let store = LocalStore::open_with_key(path.clone(), KEY).unwrap();
        block(store.fleet_upsert("specs", serde_json::json!({ "id": "v1", "immat": "PLAQUE-TEMOIN" }))).unwrap();
        for f in fs::read_dir(&dir).unwrap() {
            let p = f.unwrap().path();
            // Sous Windows, le fichier de verrou (vide) n'est pas lisible tant qu'il est tenu.
            if p.extension().is_some_and(|e| e == "lock") { continue; }
            let bytes = fs::read(p).unwrap();
            assert!(!contains(&bytes, b"PLAQUE-TEMOIN") && !contains(&bytes, b"SQLite format 3"));
        }
        // Une seconde instance est refusée tant que la première est ouverte.
        assert!(LocalStore::open_with_key(path.clone(), KEY).is_err());
        drop(store);
        // Mauvaise clé : refus, et fichier inchangé.
        let before = fs::read(&path).unwrap();
        assert!(LocalStore::open_with_key(path.clone(), [1u8; 32]).is_err());
        assert_eq!(before, fs::read(&path).unwrap());
        let store = LocalStore::open_with_key(path, KEY).unwrap();
        assert_eq!(block(store.fleet_list("specs")).unwrap()[0]["immat"], "PLAQUE-TEMOIN");
        drop(store);
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn legacy_plaintext_vault_and_backup_are_migrated() {
        let dir = tmp_dir();
        let path = dir.join("nexusfleet.nxdb");
        let backup = crate::store::pre_update_backup_path(&path);
        {
            let c = Connection::open(&path).unwrap();
            c.execute_batch("CREATE TABLE users (id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, display_name TEXT NOT NULL, email TEXT, role TEXT NOT NULL, is_active INTEGER NOT NULL DEFAULT 1, password_hash TEXT, created_at TEXT NOT NULL, provider_id TEXT);
                CREATE TABLE fleet_items (list_key TEXT NOT NULL, id TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (list_key, id));
                INSERT INTO users VALUES ('u1','chef','Chef',NULL,'Admin',1,'h','2026-12-01',NULL);
                INSERT INTO fleet_items VALUES ('specs','v1','{\"id\":\"v1\",\"immat\":\"PLAQUE-TEMOIN\"}');").unwrap();
        }
        fs::copy(&path, &backup).unwrap();
        fs::write(path.with_extension("nxdb-enc"), b"ancien").unwrap();
        let store = LocalStore::open_with_key(path.clone(), KEY).unwrap();
        assert_eq!(store.count_users().unwrap(), 1);
        assert_eq!(block(store.fleet_list("specs")).unwrap()[0]["immat"], "PLAQUE-TEMOIN");
        for p in [&path, &backup] {
            let raw = fs::read(p).unwrap();
            assert!(security::is_sealed_vault(&raw) && !contains(&raw, b"PLAQUE-TEMOIN"));
            assert!(contains(&security::open_vault(&KEY, &raw).unwrap(), b"PLAQUE-TEMOIN"));
        }
        assert!(!path.with_extension("nxdb-enc").exists());
        drop(store);
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn unknown_file_is_never_overwritten() {
        let dir = tmp_dir();
        let path = dir.join("nexusfleet.nxdb");
        fs::write(&path, b"contenu inconnu").unwrap();
        assert!(LocalStore::open_with_key(path.clone(), KEY).is_err());
        assert_eq!(fs::read(&path).unwrap(), b"contenu inconnu");
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn failed_change_is_rolled_back() {
        let store = tmp_store();
        let r = store.mutate(|c| {
            c.execute("INSERT INTO fleet_items VALUES ('specs','x','{}')", []).unwrap();
            Err(AppError::Message("échec simulé".into()))
        });
        assert!(r.is_err());
        assert!(block(store.fleet_list("specs")).unwrap().is_empty());
    }

    #[test]
    fn update_and_delete_user_protects_last_admin() {
        let store = tmp_store();
        let bootstrap = User { id: "bootstrap".into(), username: String::new(), display_name: String::new(), email: None, role: crate::models::Role::Admin, is_active: true, password_hash: None, created_at: crate::store::now_iso(), provider_id: None, first_name: None, last_name: None, phone: None, service_unit: None, site: None, job_title: None, signature_notes: None };
        let admin1 = store.create_user(&bootstrap, &new_user("admin1", "Admin Un", crate::models::Role::Admin, None), Some("pw-admin-1")).unwrap();
        let agent = store.create_user(&admin1, &new_user("agent1", "Agent Un", crate::models::Role::FieldAgent, None), Some("pw-agent-1")).unwrap();

        // Mise à jour libre d'un non-admin.
        let mut upd = agent.clone();
        upd.display_name = "Agent Modifié".into();
        upd.role = crate::models::Role::FleetManager;
        let updated = store.update_user(&admin1, &upd).unwrap();
        assert_eq!(updated.display_name, "Agent Modifié");
        assert_eq!(updated.role, crate::models::Role::FleetManager);

        // Réinitialisation de mot de passe par l'admin, refus pour un non-admin.
        store.reset_user_password(&admin1, &agent.id, "nouveau-pw").unwrap();
        assert!(store.reset_user_password(&updated, &admin1.id, "x").is_err());

        // Protection du dernier administrateur actif : déclassement, désactivation, suppression refusés.
        assert_eq!(count_active_admins(&store.list_users().unwrap()), 1);
        let mut demote = admin1.clone();
        demote.role = crate::models::Role::Direction;
        assert!(store.update_user(&admin1, &demote).is_err());
        assert!(store.delete_user(&admin1, &admin1.id).is_err());
        assert!(store.set_user_active(&admin1, &admin1.id, false).is_err());

        // Avec un second admin actif, la suppression du premier (par le second) est possible.
        let admin2 = store.create_user(&admin1, &new_user("admin2", "Admin Deux", crate::models::Role::Admin, None), Some("pw-admin-2")).unwrap();
        store.delete_user(&admin2, &admin1.id).unwrap();
        assert!(!store.list_users().unwrap().iter().any(|u| u.id == admin1.id));

        // Suppression d'un utilisateur ordinaire.
        store.delete_user(&admin2, &agent.id).unwrap();
        assert!(!store.list_users().unwrap().iter().any(|u| u.id == agent.id));
    }

    #[test]
    fn profile_personal_update_and_password_change() {
        let store = tmp_store();
        let bootstrap = User { id: "bootstrap".into(), username: String::new(), display_name: String::new(), email: None, role: crate::models::Role::Admin, is_active: true, password_hash: None, created_at: crate::store::now_iso(), provider_id: None, first_name: None, last_name: None, phone: None, service_unit: None, site: None, job_title: None, signature_notes: None };
        let agent = store.create_user(&bootstrap, &new_user("agent2", "Agent Deux", crate::models::Role::FieldAgent, None), Some("pw-agent-2")).unwrap();

        // Mise à jour self-service : rôle/statut/email/username forcés dans le payload ne doivent pas fuiter.
        let mut upd = agent.clone();
        upd.display_name = "Agent Deuxnel".into();
        upd.first_name = Some("Agent".into());
        upd.last_name = Some("Deuxnel".into());
        upd.phone = Some("0102030405".into());
        upd.service_unit = Some("Voirie".into());
        upd.site = Some("Dépôt central".into());
        upd.job_title = Some("Chauffeur".into());
        upd.signature_notes = Some("Permis B".into());
        upd.role = crate::models::Role::Admin;
        upd.is_active = false;
        upd.email = Some("malicious@example.com".into());
        upd.username = "hacked".into();
        let saved = store.update_profile_personal(&upd).unwrap();
        assert_eq!(saved.display_name, "Agent Deuxnel");
        assert_eq!(saved.first_name.as_deref(), Some("Agent"));
        assert_eq!(saved.phone.as_deref(), Some("0102030405"));
        assert_eq!(saved.service_unit.as_deref(), Some("Voirie"));
        assert_eq!(saved.job_title.as_deref(), Some("Chauffeur"));
        assert_eq!(saved.role, crate::models::Role::FieldAgent);
        assert!(saved.is_active);
        assert_eq!(saved.username, "agent2");
        assert_eq!(saved.email, None);

        let fetched = store.get_profile_personal(&agent.id).unwrap();
        assert_eq!(fetched.site.as_deref(), Some("Dépôt central"));

        // Changement de mot de passe : ancien incorrect refusé, correct accepté (Argon2id).
        assert!(store.change_password_personal(&agent.id, "mauvais", "nouveau-pw-2").is_err());
        store.change_password_personal(&agent.id, "pw-agent-2", "nouveau-pw-2").unwrap();
        let session = store.authenticate_local("agent2", "nouveau-pw-2").unwrap();
        assert_eq!(session.username, "agent2");
    }
}