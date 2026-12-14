use serde::{Deserialize, Serialize};
use std::fmt;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Role {
    Admin,
    FleetManager,
    Direction,
    FieldAgent,
}

impl Role {
    pub fn as_str(&self) -> &'static str {
        match self {
            Role::Admin => "Admin",
            Role::FleetManager => "FleetManager",
            Role::Direction => "Direction",
            Role::FieldAgent => "FieldAgent",
        }
    }
    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "Admin" => Some(Role::Admin),
            "FleetManager" => Some(Role::FleetManager),
            "Direction" => Some(Role::Direction),
            "FieldAgent" => Some(Role::FieldAgent),
            _ => None,
        }
    }
    /// RBAC: who may administer users.
    pub fn can_administer(&self) -> bool {
        matches!(self, Role::Admin)
    }
    /// RBAC: who may write fleet data.
    #[allow(dead_code)]
    pub fn can_write(&self) -> bool {
        matches!(self, Role::Admin | Role::FleetManager)
    }
    #[allow(dead_code)]
    pub fn can_read_dashboard(&self) -> bool {
        true
    }
}

impl fmt::Display for Role {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.as_str())
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct User {
    pub id: String,
    pub username: String,
    pub display_name: String,
    pub email: Option<String>,
    pub role: Role,
    pub is_active: bool,
    pub password_hash: Option<String>,
    pub created_at: String,
    pub provider_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthSession {
    pub user_id: String,
    pub username: String,
    pub role: Role,
    pub mode: String,
    pub issued_at: String,
    pub expires_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnectionProfile {
    pub id: String,
    pub name: String,
    pub kind: String, // postgres | entra
    pub host: Option<String>,
    pub port: Option<u16>,
    pub database: Option<String>,
    pub username: Option<String>,
    pub ssl_mode: Option<String>,
    pub tenant_id: Option<String>,
    pub client_id: Option<String>,
    pub site_url: Option<String>,
}

#[derive(Debug)]
pub enum AppError {
    Message(String),
}
impl fmt::Display for AppError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            AppError::Message(m) => f.write_str(m),
        }
    }
}
impl std::error::Error for AppError {}
impl From<String> for AppError {
    fn from(s: String) -> Self {
        AppError::Message(s)
    }
}
impl From<&str> for AppError {
    fn from(s: &str) -> Self {
        AppError::Message(s.to_owned())
    }
}
impl serde::Serialize for AppError {
    fn serialize<S: serde::Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        s.serialize_str(&self.to_string())
    }
}
pub type AppResult<T> = Result<T, AppError>;

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rbac_admin_only() {
        assert!(Role::Admin.can_administer());
        assert!(!Role::FleetManager.can_administer());
        assert!(!Role::Direction.can_administer());
        assert!(!Role::FieldAgent.can_administer());
    }
    #[test]
    fn rbac_write() {
        assert!(Role::Admin.can_write() && Role::FleetManager.can_write());
        assert!(!Role::Direction.can_write() && !Role::FieldAgent.can_write());
    }
    #[test]
    fn role_roundtrip() {
        for r in [Role::Admin, Role::FleetManager, Role::Direction, Role::FieldAgent] {
            assert_eq!(Role::from_str(r.as_str()), Some(r));
        }
        assert_eq!(Role::from_str("Nope"), None);
    }
}
