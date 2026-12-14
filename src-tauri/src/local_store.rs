use crate::models::{AppError, AppResult, AuthSession, Role, User};
use crate::security;
use crate::store::{make_session, validate_self_deactivation, FleetDataStore};
use rusqlite::{params, Connection};
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;

pub struct LocalStore { path: PathBuf, conn: Mutex<Connection> }
const SCHEMA: &str = "CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, display_name TEXT NOT NULL, email TEXT, role TEXT NOT NULL, is_active INTEGER NOT NULL DEFAULT 1, password_hash TEXT, created_at TEXT NOT NULL, provider_id TEXT);";

impl LocalStore {
    pub fn open(path: PathBuf) -> AppResult<Self> {
        if let Some(p) = path.parent() { let _ = fs::create_dir_all(p); }
        let conn = Connection::open(&path).map_err(|e| AppError::Message(format!("sqlite open: {e}")))?;
        conn.execute_batch(SCHEMA).map_err(|e| AppError::Message(format!("sqlite schema: {e}")))?;
        let s = LocalStore { path, conn: Mutex::new(conn) };
        let _ = s.persist_encrypted_snapshot();
        Ok(s)
    }
    fn persist_encrypted_snapshot(&self) -> AppResult<()> {
        let key = security::get_or_create_master_key()?;
        let raw = fs::read(&self.path).unwrap_or_default();
        if raw.is_empty() { return Ok(()); }
        let enc = security::encrypt_bytes(&key, &raw)?;
        let tmp = self.path.with_extension("nxdb-tmp");
        let dest = self.path.with_extension("nxdb-enc");
        fs::write(&tmp, enc).map_err(|e| AppError::Message(format!("vault write: {e}")))?;
        let _ = fs::rename(&tmp, &dest);
        Ok(())
    }
    fn row_to_user(row: &rusqlite::Row<'_>) -> rusqlite::Result<User> {
        let role_s: String = row.get(4)?;
        Ok(User { id: row.get(0)?, username: row.get(1)?, display_name: row.get(2)?, email: row.get(3)?, role: Role::from_str(&role_s).unwrap_or(Role::FieldAgent), is_active: row.get::<_, i64>(5)? != 0, password_hash: row.get(6)?, created_at: row.get(7)?, provider_id: row.get(8)? })
    }
}
impl FleetDataStore for LocalStore {
    fn mode(&self) -> &'static str { "local" }
    fn list_users(&self) -> AppResult<Vec<User>> {
        let conn = self.conn.lock().map_err(|_| AppError::Message("lock poisoned".into()))?;
        let mut stmt = conn.prepare("SELECT id,username,display_name,email,role,is_active,password_hash,created_at,provider_id FROM users ORDER BY created_at").map_err(|e| AppError::Message(e.to_string()))?;
        let rows = stmt.query_map([], Self::row_to_user).map_err(|e| AppError::Message(e.to_string()))?;
        let mut out = Vec::new();
        for r in rows { out.push(r.map_err(|e| AppError::Message(e.to_string()))?); }
        Ok(out)
    }
    fn create_user(&self, actor: &User, user: &User, password: Option<&str>) -> AppResult<User> {
        if !actor.role.can_administer() && self.count_users().unwrap_or(0) > 0 { return Err(AppError::Message("admin required".into())); }
        let mut u = user.clone();
        if let Some(pw) = password { if !pw.is_empty() { u.password_hash = Some(security::hash_password(pw)?); } }
        { let conn = self.conn.lock().map_err(|_| AppError::Message("lock poisoned".into()))?;
          conn.execute("INSERT INTO users (id,username,display_name,email,role,is_active,password_hash,created_at,provider_id) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)", params![u.id,u.username,u.display_name,u.email,u.role.as_str(),u.is_active as i64,u.password_hash,u.created_at,u.provider_id]).map_err(|e| AppError::Message(format!("insert user: {e}")))?; }
        let _ = self.persist_encrypted_snapshot(); Ok(u)
    }
    fn authenticate_local(&self, username: &str, password: &str) -> AppResult<AuthSession> {
        let users = self.list_users()?;
        let user = users.iter().find(|u| u.username == username && u.is_active).ok_or_else(|| AppError::Message("invalid credentials".into()))?;
        if !security::verify_password(password, user.password_hash.as_deref().ok_or_else(|| AppError::Message("no password set".into()))?) { return Err(AppError::Message("invalid credentials".into())); }
        Ok(make_session(user, self.mode()))
    }
    fn set_user_active(&self, actor: &User, target_id: &str, active: bool) -> AppResult<()> {
        if !actor.role.can_administer() { return Err(AppError::Message("admin required".into())); }
        validate_self_deactivation(&actor.id, target_id, active)?;
        { let conn = self.conn.lock().map_err(|_| AppError::Message("lock poisoned".into()))?; conn.execute("UPDATE users SET is_active=?1 WHERE id=?2", params![active as i64, target_id]).map_err(|e| AppError::Message(e.to_string()))?; }
        let _ = self.persist_encrypted_snapshot(); Ok(())
    }
    fn count_users(&self) -> AppResult<usize> { Ok(self.list_users()?.len()) }
}