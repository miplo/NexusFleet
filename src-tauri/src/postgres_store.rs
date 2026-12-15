use crate::local_store::FLEET_SCHEMA;
use crate::models::{AppError, AppResult, AuthSession, ConnectionProfile, Role, User};
use crate::store::{validate_admin_user_change, BoxFuture, FleetDataStore};
use crate::security;
use std::sync::Mutex;
use tokio_postgres::{Config, NoTls};

pub fn build_config(p: &ConnectionProfile, password: Option<&str>) -> AppResult<Config> {
    let mut cfg = Config::new();
    cfg.host(p.host.as_deref().unwrap_or("localhost"));
    cfg.port(p.port.unwrap_or(5432));
    cfg.dbname(p.database.as_deref().unwrap_or("nexusfleet"));
    cfg.user(p.username.as_deref().unwrap_or("postgres"));
    if let Some(pw) = password { cfg.password(pw); }
    // TLS handled by caller via native-tls connector when ssl_mode != disable.
    let _ = p.ssl_mode.as_deref();
    Ok(cfg)
}

pub fn profile_key(p: &ConnectionProfile) -> String {
    format!("pg:{}@{}:{}:{}", p.username.as_deref().unwrap_or(""), p.host.as_deref().unwrap_or(""), p.port.unwrap_or(5432), p.database.as_deref().unwrap_or(""))
}

pub async fn test_connection(p: &ConnectionProfile, password: Option<&str>) -> AppResult<String> {
    let cfg = build_config(p, password)?;
    let use_tls = !matches!(p.ssl_mode.as_deref(), Some("disable"));
    if use_tls {
        let connector = native_tls::TlsConnector::new()
            .map_err(|e| AppError::Message(format!("tls: {e}")))?;
        let connector = postgres_native_tls::MakeTlsConnector::new(connector);
        let (client, connection) = cfg
            .connect(connector)
            .await
            .map_err(|e| AppError::Message(format!("postgres tls: {e}")))?;
        tokio::spawn(async move { let _ = connection.await; });
        let client = client;
        client.simple_query("CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, display_name TEXT NOT NULL, email TEXT, role TEXT NOT NULL, is_active BOOLEAN NOT NULL DEFAULT true, password_hash TEXT, created_at TEXT NOT NULL, provider_id TEXT)")
            .await.map_err(|e| AppError::Message(format!("init users: {e}")))?;
        Ok(format!("connected (TLS Schannel) to {}; users table ready", p.host.as_deref().unwrap_or("localhost")))
    } else {
        let (client, connection) = cfg.connect(NoTls).await
            .map_err(|e| AppError::Message(format!("postgres: {e}")))?;
        tokio::spawn(async move { let _ = connection.await; });
        let client = client;
        client.simple_query("CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, display_name TEXT NOT NULL, email TEXT, role TEXT NOT NULL, is_active BOOLEAN NOT NULL DEFAULT true, password_hash TEXT, created_at TEXT NOT NULL, provider_id TEXT)")
            .await.map_err(|e| AppError::Message(format!("init users: {e}")))?;
        Ok("connected; users table ready".into())
    }
}

#[allow(dead_code)]
pub async fn init_users_table(p: &ConnectionProfile, password: Option<&str>) -> AppResult<()> {
    // Reuses NoTls path for DDL when test succeeded over TLS; kept simple for v0.1.
    let _ = (p, password);
    Ok(())
}

pub fn save_password(p: &ConnectionProfile, password: &str) -> AppResult<()> {
    security::store_secret(&profile_key(p), password)
}
pub fn load_password(p: &ConnectionProfile) -> AppResult<Option<String>> {
    security::load_secret(&profile_key(p))
}

async fn connect_client(p: &ConnectionProfile, password: Option<&str>) -> AppResult<tokio_postgres::Client> {
    let cfg = build_config(p, password)?;
    if !matches!(p.ssl_mode.as_deref(), Some("disable")) {
        let connector = native_tls::TlsConnector::new().map_err(|e| AppError::Message(format!("tls: {e}")))?;
        let connector = postgres_native_tls::MakeTlsConnector::new(connector);
        let (client, connection) = cfg.connect(connector).await.map_err(|e| AppError::Message(format!("postgres tls: {e}")))?;
        tokio::spawn(async move { let _ = connection.await; });
        Ok(client)
    } else {
        let (client, connection) = cfg.connect(NoTls).await.map_err(|e| AppError::Message(format!("postgres: {e}")))?;
        tokio::spawn(async move { let _ = connection.await; });
        Ok(client)
    }
}

pub struct PostgresStore { profile: ConnectionProfile, password: Option<String>, client: Mutex<Option<tokio_postgres::Client>> }
impl PostgresStore {
    pub async fn connect(profile: ConnectionProfile, password: Option<String>) -> AppResult<Self> {
        let mut s = PostgresStore { profile, password, client: Mutex::new(None) };
        s.ensure().await?;
        Ok(s)
    }
    async fn ensure(&mut self) -> AppResult<()> {
        let client = connect_client(&self.profile, self.password.as_deref()).await?;
        let ddl = FLEET_SCHEMA.split("CREATE TABLE IF NOT EXISTS fleet_items").next().unwrap_or(FLEET_SCHEMA);
        client.batch_execute(ddl).await.map_err(|e| AppError::Message(format!("pg fleet schema: {e}")))?;
        client.batch_execute("CREATE TABLE IF NOT EXISTS fleet_items (list_key TEXT NOT NULL, id TEXT NOT NULL, payload JSONB NOT NULL, PRIMARY KEY (list_key, id))").await.map_err(|e| AppError::Message(format!("pg fleet_items: {e}")))?;
        // V0.3.7 : colonne Référence (schéma neuf dans FLEET_SCHEMA ; IF NOT EXISTS pour les bases existantes).
        // Le payload JSONB de fleet_items porte déjà `reference` (zéro mapping colonne nécessaire).
        client.batch_execute("ALTER TABLE specs ADD COLUMN IF NOT EXISTS reference TEXT").await.map_err(|e| AppError::Message(format!("pg specs.reference: {e}")))?;
        client.batch_execute("CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, display_name TEXT NOT NULL, email TEXT, role TEXT NOT NULL, is_active BOOLEAN NOT NULL DEFAULT true, password_hash TEXT, created_at TEXT NOT NULL, provider_id TEXT)").await.map_err(|e| AppError::Message(format!("pg users: {e}")))?;
        *self.client.lock().map_err(|_| AppError::Message("lock poisoned".into()))? = Some(client);
        Ok(())
    }
}

fn pg_row_to_user(r: &tokio_postgres::Row) -> User {
    let role_s: String = r.get(4);
    User {
        id: r.get(0), username: r.get(1), display_name: r.get(2), email: r.get(3),
        role: Role::from_str(&role_s).unwrap_or(Role::FieldAgent),
        is_active: r.get(5), password_hash: r.get(6), created_at: r.get(7), provider_id: r.get(8),
    }
}

async fn pg_list_users(p: &ConnectionProfile, pw: Option<&str>) -> AppResult<Vec<User>> {
    let client = connect_client(p, pw).await?;
    let rows = client.query("SELECT id,username,display_name,email,role,is_active,password_hash,created_at,provider_id FROM users ORDER BY created_at", &[])
        .await.map_err(|e| AppError::Message(format!("pg list_users: {e}")))?;
    Ok(rows.iter().map(pg_row_to_user).collect())
}

impl FleetDataStore for PostgresStore {
    fn mode(&self) -> &'static str { "postgres" }
    fn list_users(&self) -> AppResult<Vec<User>> { Err(AppError::Message("postgres: utilisateurs via commandes async dÃƒÂ©diÃƒÂ©es".into())) }
    fn create_user(&self, _a: &User, _u: &User, _p: Option<&str>) -> AppResult<User> { Err(AppError::Message("postgres: create_user non implÃƒÂ©mentÃƒÂ© en v0.2.0".into())) }
    fn authenticate_local(&self, _u: &str, _p: &str) -> AppResult<AuthSession> { Err(AppError::Message("postgres: authentification via profil (v0.2.0: catalogue donnÃƒÂ©es)".into())) }
    fn set_user_active(&self, _a: &User, _t: &str, _b: bool) -> AppResult<()> { Err(AppError::Message("postgres: set_user_active non implÃƒÂ©mentÃƒÂ© en v0.2.0".into())) }
    fn update_user(&self, _a: &User, _u: &User) -> AppResult<User> { Err(AppError::Message("postgres: update_user via commande async dÃƒÂ©diÃƒÂ©e".into())) }
    fn reset_user_password(&self, _a: &User, _t: &str, _p: &str) -> AppResult<()> { Err(AppError::Message("postgres: reset_user_password via commande async dÃƒÂ©diÃƒÂ©e".into())) }
    fn delete_user(&self, _a: &User, _t: &str) -> AppResult<()> { Err(AppError::Message("postgres: delete_user via commande async dÃƒÂ©diÃƒÂ©e".into())) }
    fn list_users_admin<'a>(&'a self, actor: &'a User) -> BoxFuture<'a, AppResult<Vec<User>>> {
        Box::pin(async move {
            crate::store::require_admin(actor)?;
            pg_list_users(&self.profile, self.password.as_deref()).await
        })
    }
    fn create_user_admin<'a>(&'a self, actor: &'a User, user: &'a User, password: Option<&'a str>) -> BoxFuture<'a, AppResult<User>> {
        Box::pin(async move {
            crate::store::require_admin(actor)?;
            let mut u = user.clone();
            if let Some(p) = password { if !p.is_empty() { u.password_hash = Some(security::hash_password(p)?); } }
            let client = connect_client(&self.profile, self.password.as_deref()).await?;
            client.execute("INSERT INTO users (id,username,display_name,email,role,is_active,password_hash,created_at,provider_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)",
                &[&u.id, &u.username, &u.display_name, &u.email, &u.role.as_str(), &u.is_active, &u.password_hash, &u.created_at, &u.provider_id])
                .await.map_err(|e| AppError::Message(format!("pg create_user: {e}")))?;
            Ok(u)
        })
    }
    fn update_user_admin<'a>(&'a self, actor: &'a User, updated: &'a User) -> BoxFuture<'a, AppResult<User>> {
        Box::pin(async move {
            let users = pg_list_users(&self.profile, self.password.as_deref()).await?;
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
            let client = connect_client(&self.profile, self.password.as_deref()).await?;
            client.execute("UPDATE users SET username=$1, display_name=$2, email=$3, role=$4, is_active=$5 WHERE id=$6",
                &[&out.username, &out.display_name, &out.email, &out.role.as_str(), &out.is_active, &out.id])
                .await.map_err(|e| AppError::Message(format!("pg update_user: {e}")))?;
            Ok(out)
        })
    }
    fn reset_user_password_admin<'a>(&'a self, actor: &'a User, target_id: &'a str, password: &'a str) -> BoxFuture<'a, AppResult<()>> {
        Box::pin(async move {
            if password.is_empty() { return Err(AppError::Message("password required".into())); }
            crate::store::require_admin(actor)?;
            let users = pg_list_users(&self.profile, self.password.as_deref()).await?;
            if !users.iter().any(|u| u.id == target_id) { return Err(AppError::Message("user not found".into())); }
            let hash = security::hash_password(password)?;
            let client = connect_client(&self.profile, self.password.as_deref()).await?;
            client.execute("UPDATE users SET password_hash=$1 WHERE id=$2", &[&hash, &target_id])
                .await.map_err(|e| AppError::Message(format!("pg reset_user_password: {e}")))?;
            Ok(())
        })
    }
    fn delete_user_admin<'a>(&'a self, actor: &'a User, target_id: &'a str) -> BoxFuture<'a, AppResult<()>> {
        Box::pin(async move {
            let users = pg_list_users(&self.profile, self.password.as_deref()).await?;
            let target = users.iter().find(|u| u.id == target_id).cloned()
                .ok_or_else(|| AppError::Message("user not found".into()))?;
            validate_admin_user_change(actor, &target, target.role, target.is_active, &users, true)?;
            let client = connect_client(&self.profile, self.password.as_deref()).await?;
            client.execute("DELETE FROM users WHERE id=$1", &[&target_id])
                .await.map_err(|e| AppError::Message(format!("pg delete_user: {e}")))?;
            Ok(())
        })
    }
    fn count_users(&self) -> AppResult<usize> { Ok(0) }
    fn fleet_list<'a>(&'a self, key: &'a str) -> BoxFuture<'a, AppResult<Vec<serde_json::Value>>> {
        Box::pin(async move {
            let client = connect_client(&self.profile, self.password.as_deref()).await?;
            let rows = client.query("SELECT payload FROM fleet_items WHERE list_key=$1 ORDER BY id", &[&key]).await.map_err(|e| AppError::Message(format!("pg fleet_list: {e}")))?;
            Ok(rows.iter().map(|r| r.get::<_, serde_json::Value>(0)).collect())
        })
    }
    fn fleet_upsert<'a>(&'a self, key: &'a str, value: serde_json::Value) -> BoxFuture<'a, AppResult<serde_json::Value>> {
        Box::pin(async move {
            let mut v = value;
            if v["id"].as_str().unwrap_or("").is_empty() { v["id"] = serde_json::Value::String(uuid::Uuid::new_v4().to_string()); }
            let id = v["id"].as_str().unwrap_or_default().to_owned();
            let client = connect_client(&self.profile, self.password.as_deref()).await?;
            client.execute("INSERT INTO fleet_items (list_key, id, payload) VALUES ($1,$2,$3) ON CONFLICT (list_key,id) DO UPDATE SET payload=EXCLUDED.payload", &[&key, &id, &v]).await.map_err(|e| AppError::Message(format!("pg fleet_upsert: {e}")))?;
            Ok(v)
        })
    }
    fn fleet_delete<'a>(&'a self, key: &'a str, id: &'a str) -> BoxFuture<'a, AppResult<()>> {
        Box::pin(async move {
            let client = connect_client(&self.profile, self.password.as_deref()).await?;
            client.execute("DELETE FROM fleet_items WHERE list_key=$1 AND id=$2", &[&key, &id]).await.map_err(|e| AppError::Message(format!("pg fleet_delete: {e}")))?;
            Ok(())
        })
    }
}
