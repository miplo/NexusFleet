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

const USERS_DDL: &str = "CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, display_name TEXT NOT NULL, email TEXT, role TEXT NOT NULL, is_active BOOLEAN NOT NULL DEFAULT true, password_hash TEXT, created_at TEXT NOT NULL, provider_id TEXT, first_name TEXT, last_name TEXT, phone TEXT, service_unit TEXT, site TEXT, job_title TEXT, signature_notes TEXT)";
const USERS_SELECT: &str = "SELECT id,username,display_name,email,role,is_active,password_hash,created_at,provider_id,first_name,last_name,phone,service_unit,site,job_title,signature_notes FROM users";
const PROFILE_MIGRATION: &str = "ALTER TABLE users ADD COLUMN IF NOT EXISTS first_name TEXT; ALTER TABLE users ADD COLUMN IF NOT EXISTS last_name TEXT; ALTER TABLE users ADD COLUMN IF NOT EXISTS phone TEXT; ALTER TABLE users ADD COLUMN IF NOT EXISTS service_unit TEXT; ALTER TABLE users ADD COLUMN IF NOT EXISTS site TEXT; ALTER TABLE users ADD COLUMN IF NOT EXISTS job_title TEXT; ALTER TABLE users ADD COLUMN IF NOT EXISTS signature_notes TEXT";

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
        client.simple_query(USERS_DDL)
            .await.map_err(|e| AppError::Message(format!("init users: {e}")))?;
        let _ = client.simple_query(PROFILE_MIGRATION).await;
        Ok(format!("connected (TLS Schannel) to {}; users table ready", p.host.as_deref().unwrap_or("localhost")))
    } else {
        let (client, connection) = cfg.connect(NoTls).await
            .map_err(|e| AppError::Message(format!("postgres: {e}")))?;
        tokio::spawn(async move { let _ = connection.await; });
        let client = client;
        client.simple_query(USERS_DDL)
            .await.map_err(|e| AppError::Message(format!("init users: {e}")))?;
        let _ = client.simple_query(PROFILE_MIGRATION).await;
        Ok("connected; users table ready".into())
    }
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

/// Comptes applicatifs du serveur (table créée au besoin).
pub async fn load_accounts(p: &ConnectionProfile, password: Option<&str>) -> AppResult<Vec<User>> {
    test_connection(p, password).await?;
    pg_list_users(p, password).await
}

/// Crée le premier administrateur. La table est verrouillée pendant le contrôle, pour que deux
/// postes ne puissent pas créer chacun le leur.
pub async fn create_first_admin(p: &ConnectionProfile, db_password: Option<&str>, user: &User) -> AppResult<()> {
    let mut client = connect_client(p, db_password).await?;
    let fail = |e: tokio_postgres::Error| AppError::Message(format!("pg first admin: {e}"));
    let tx = client.transaction().await.map_err(fail)?;
    tx.batch_execute("LOCK TABLE users IN EXCLUSIVE MODE").await.map_err(fail)?;
    let rows = tx.query(USERS_SELECT, &[]).await.map_err(fail)?;
    let users: Vec<User> = rows.iter().map(pg_row_to_user).collect();
    if !crate::store::needs_first_admin(&users) {
        return Err(AppError::Message("Un administrateur existe déjà : connectez-vous avec votre compte.".into()));
    }
    if users.iter().any(|u| u.username == user.username) {
        return Err(AppError::Message("Cet identifiant existe déjà : choisissez-en un autre.".into()));
    }
    tx.execute("INSERT INTO users (id,username,display_name,role,is_active,password_hash,created_at) VALUES ($1,$2,$3,$4,$5,$6,$7)",
        &[&user.id, &user.username, &user.display_name, &user.role.as_str(), &user.is_active, &user.password_hash, &user.created_at])
        .await.map_err(fail)?;
    tx.commit().await.map_err(fail)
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
        client.batch_execute(USERS_DDL).await.map_err(|e| AppError::Message(format!("pg users: {e}")))?;
        client.batch_execute(PROFILE_MIGRATION).await.map_err(|e| AppError::Message(format!("pg users profil: {e}")))?;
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
        first_name: r.get(9), last_name: r.get(10), phone: r.get(11), service_unit: r.get(12),
        site: r.get(13), job_title: r.get(14), signature_notes: r.get(15),
    }
}

async fn pg_list_users(p: &ConnectionProfile, pw: Option<&str>) -> AppResult<Vec<User>> {
    let client = connect_client(p, pw).await?;
    let rows = client.query(&format!("{USERS_SELECT} ORDER BY created_at"), &[])
        .await.map_err(|e| AppError::Message(format!("pg list_users: {e}")))?;
    Ok(rows.iter().map(pg_row_to_user).collect())
}

impl FleetDataStore for PostgresStore {
    fn mode(&self) -> &'static str { "postgres" }
    fn list_users(&self) -> AppResult<Vec<User>> { Err(AppError::Message("postgres: utilisateurs via commandes async dédiées".into())) }
    fn create_user(&self, _a: &User, _u: &User, _p: Option<&str>) -> AppResult<User> { Err(AppError::Message("postgres: create_user non implémenté en v0.2.0".into())) }
    fn authenticate_local(&self, _u: &str, _p: &str) -> AppResult<AuthSession> { Err(AppError::Message("postgres: authentification via profil (v0.2.0: catalogue données)".into())) }
    fn set_user_active(&self, _a: &User, _t: &str, _b: bool) -> AppResult<()> { Err(AppError::Message("postgres: set_user_active non implémenté en v0.2.0".into())) }
    fn update_user(&self, _a: &User, _u: &User) -> AppResult<User> { Err(AppError::Message("postgres: update_user via commande async dédiée".into())) }
    fn reset_user_password(&self, _a: &User, _t: &str, _p: &str) -> AppResult<()> { Err(AppError::Message("postgres: reset_user_password via commande async dédiée".into())) }
    fn delete_user(&self, _a: &User, _t: &str) -> AppResult<()> { Err(AppError::Message("postgres: delete_user via commande async dédiée".into())) }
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
            client.execute("INSERT INTO users (id,username,display_name,email,role,is_active,password_hash,created_at,provider_id,first_name,last_name,phone,service_unit,site,job_title,signature_notes) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)",
                &[&u.id, &u.username, &u.display_name, &u.email, &u.role.as_str(), &u.is_active, &u.password_hash, &u.created_at, &u.provider_id, &u.first_name, &u.last_name, &u.phone, &u.service_unit, &u.site, &u.job_title, &u.signature_notes])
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
    fn get_my_profile<'a>(&'a self, user_id: &'a str) -> BoxFuture<'a, AppResult<User>> {
        Box::pin(async move {
            let users = pg_list_users(&self.profile, self.password.as_deref()).await?;
            users.into_iter().find(|u| u.id == user_id)
                .ok_or_else(|| AppError::Message("user not found".into()))
        })
    }
    fn update_my_profile<'a>(&'a self, updated: &'a User) -> BoxFuture<'a, AppResult<User>> {
        Box::pin(async move {
            let users = pg_list_users(&self.profile, self.password.as_deref()).await?;
            let target = users.into_iter().find(|u| u.id == updated.id)
                .ok_or_else(|| AppError::Message("user not found".into()))?;
            let mut out = target;
            crate::store::apply_profile_personal(&mut out, updated);
            let client = connect_client(&self.profile, self.password.as_deref()).await?;
            client.execute("UPDATE users SET display_name=$1, first_name=$2, last_name=$3, phone=$4, service_unit=$5, site=$6, job_title=$7, signature_notes=$8 WHERE id=$9",
                &[&out.display_name, &out.first_name, &out.last_name, &out.phone, &out.service_unit, &out.site, &out.job_title, &out.signature_notes, &out.id])
                .await.map_err(|e| AppError::Message(format!("pg update_my_profile: {e}")))?;
            Ok(out)
        })
    }
    fn change_my_password<'a>(&'a self, user_id: &'a str, old_password: &'a str, new_password: &'a str) -> BoxFuture<'a, AppResult<()>> {
        Box::pin(async move {
            if new_password.is_empty() { return Err(AppError::Message("password required".into())); }
            let users = pg_list_users(&self.profile, self.password.as_deref()).await?;
            let target = users.into_iter().find(|u| u.id == user_id)
                .ok_or_else(|| AppError::Message("user not found".into()))?;
            let current = target.password_hash.as_deref()
                .ok_or_else(|| AppError::Message("no password set".into()))?;
            if !security::verify_password(old_password, current) {
                return Err(AppError::Message("Identifiants invalides.".into()));
            }
            let hash = security::hash_password(new_password)?;
            let client = connect_client(&self.profile, self.password.as_deref()).await?;
            client.execute("UPDATE users SET password_hash=$1 WHERE id=$2", &[&hash, &user_id])
                .await.map_err(|e| AppError::Message(format!("pg change_my_password: {e}")))?;
            Ok(())
        })
    }
    fn count_users(&self) -> AppResult<usize> { Ok(0) }
    fn fleet_list<'a>(&'a self, key: &'a str) -> BoxFuture<'a, AppResult<Vec<serde_json::Value>>> {
        Box::pin(async move {
            let client = connect_client(&self.profile, self.password.as_deref()).await?;
            let rows = client.query("SELECT payload FROM fleet_items WHERE list_key=$1 ORDER BY id", &[&key]).await.map_err(|e| AppError::Message(format!("pg fleet_list: {e}")))?;
            Ok(rows.into_iter().map(|r| {
                let mut v = r.get::<_, serde_json::Value>(0);
                crate::store::strip_nulls(&mut v);
                v
            }).collect())
        })
    }
    fn fleet_upsert<'a>(&'a self, key: &'a str, value: serde_json::Value) -> BoxFuture<'a, AppResult<serde_json::Value>> {
        Box::pin(async move {
            let mut v = value;
            crate::store::strip_nulls(&mut v);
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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::{needs_first_admin, new_user, verify_login};

    /// Test d'intégration, actif si `NEXUSFLEET_TEST_PG=hôte:port:base:utilisateur:motdepasse`
    /// désigne une base PostgreSQL **vide et jetable**.
    #[tokio::test]
    async fn accounts_bootstrap_and_login() {
        let Ok(dsn) = std::env::var("NEXUSFLEET_TEST_PG") else { return };
        let f: Vec<&str> = dsn.split(':').collect();
        let p: ConnectionProfile = serde_json::from_value(serde_json::json!({
            "id": "t", "name": "t", "kind": "postgres", "host": f[0], "port": f[1].parse::<u16>().unwrap(),
            "database": f[2], "username": f[3], "sslMode": "disable" })).unwrap();
        let pw = Some(f[4]);
        assert!(needs_first_admin(&load_accounts(&p, pw).await.unwrap()));

        let mk = |n: &str| new_user(n, n, Role::Admin, Some(security::hash_password("secret-1").unwrap()));
        let (a, b) = (mk("a"), mk("b"));
        // Deux créations simultanées : une seule aboutit.
        let (ra, rb) = tokio::join!(create_first_admin(&p, pw, &a), create_first_admin(&p, pw, &b));
        assert!(ra.is_ok() != rb.is_ok());
        let users = load_accounts(&p, pw).await.unwrap();
        assert_eq!(users.len(), 1);
        assert!(!needs_first_admin(&users));

        let admin = verify_login(&users, &users[0].username, "secret-1").unwrap();
        assert!(verify_login(&users, &users[0].username, "faux").is_err());
        assert!(verify_login(&users, "inconnu", "secret-1").is_err());

        let store = PostgresStore::connect(p, pw.map(str::to_owned)).await.unwrap();
        let agent = store.create_user_admin(&admin, &new_user("agent", "Agent", Role::FieldAgent, None), Some("secret-2")).await.unwrap();
        assert!(store.list_users_admin(&agent).await.is_err());
        store.fleet_upsert("specs", serde_json::json!({ "id": "v1" })).await.unwrap();
        assert_eq!(store.fleet_list("specs").await.unwrap().len(), 1);
    }
}
