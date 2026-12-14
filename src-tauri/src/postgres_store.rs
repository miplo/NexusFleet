use crate::local_store::FLEET_SCHEMA;
use crate::models::{AppError, AppResult, AuthSession, ConnectionProfile, User};
use crate::store::{BoxFuture, FleetDataStore};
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
        *self.client.lock().map_err(|_| AppError::Message("lock poisoned".into()))? = Some(client);
        Ok(())
    }
}

impl FleetDataStore for PostgresStore {
    fn mode(&self) -> &'static str { "postgres" }
    fn list_users(&self) -> AppResult<Vec<User>> { Err(AppError::Message("postgres: utilisateurs via commandes async dédiées".into())) }
    fn create_user(&self, _a: &User, _u: &User, _p: Option<&str>) -> AppResult<User> { Err(AppError::Message("postgres: create_user non implémenté en v0.2.0".into())) }
    fn authenticate_local(&self, _u: &str, _p: &str) -> AppResult<AuthSession> { Err(AppError::Message("postgres: authentification via profil (v0.2.0: catalogue données)".into())) }
    fn set_user_active(&self, _a: &User, _t: &str, _b: bool) -> AppResult<()> { Err(AppError::Message("postgres: set_user_active non implémenté en v0.2.0".into())) }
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
