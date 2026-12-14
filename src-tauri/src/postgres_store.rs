use crate::models::{AppError, AppResult, ConnectionProfile};
use crate::security;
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
