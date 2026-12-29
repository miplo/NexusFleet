use crate::models::{AppError, AppResult, ConnectionProfile, Role};
use crate::security;
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use rand::rngs::OsRng;
use rand::RngCore;
use sha2::{Digest, Sha256};

pub fn pkce_pair() -> (String, String) {
    let mut verifier_bytes = [0u8; 32];
    OsRng.fill_bytes(&mut verifier_bytes);
    let verifier = URL_SAFE_NO_PAD.encode(verifier_bytes);
    let hash = Sha256::digest(verifier.as_bytes());
    let challenge = URL_SAFE_NO_PAD.encode(hash);
    (verifier, challenge)
}

pub fn authorize_url(p: &ConnectionProfile, challenge: &str, state: &str) -> String {
    let tenant = p.tenant_id.as_deref().unwrap_or("common");
    let client = p.client_id.as_deref().unwrap_or("");
    format!(
        "https://login.microsoftonline.com/{}/oauth2/v2.0/authorize?client_id={}&response_type=code&redirect_uri={}&response_mode=query&scope={}&code_challenge={}&code_challenge_method=S256&state={}",
        tenant,
        urlencoding::encode(client),
        urlencoding::encode("http://localhost"),
        urlencoding::encode("openid profile offline_access User.Read Sites.Selected"),
        urlencoding::encode(challenge),
        urlencoding::encode(state),
    )
}

/// Rôle applicatif issu des « rôles d'application » Entra ID (revendication `roles` du jeton d'identité).
/// Le jeton est reçu directement de Microsoft en TLS lors de l'échange du code (OIDC Core §3.1.3.7) ;
/// destinataire, annuaire et expiration sont contrôlés. Sans rôle attribué : lecture seule.
pub fn role_from_id_token(id_token: &str, p: &ConnectionProfile, now: i64) -> AppResult<Role> {
    let invalid = |why: &str| AppError::Message(format!("entra id_token: {why}"));
    let payload = id_token.split('.').nth(1).ok_or_else(|| invalid("format"))?;
    let bytes = URL_SAFE_NO_PAD.decode(payload.trim_end_matches('=')).map_err(|_| invalid("encodage"))?;
    let claims: serde_json::Value = serde_json::from_slice(&bytes).map_err(|_| invalid("contenu"))?;
    let client = p.client_id.as_deref().unwrap_or("").trim();
    if client.is_empty() || !claims["aud"].as_str().unwrap_or("").eq_ignore_ascii_case(client) {
        return Err(invalid("destinataire inattendu"));
    }
    // Contrôle possible seulement si l'annuaire est configuré par son identifiant (et non par son domaine).
    let tenant = p.tenant_id.as_deref().unwrap_or("").trim();
    if uuid::Uuid::parse_str(tenant).is_ok() && !claims["tid"].as_str().unwrap_or("").eq_ignore_ascii_case(tenant) {
        return Err(invalid("annuaire inattendu"));
    }
    if claims["exp"].as_i64().unwrap_or(0) <= now { return Err(invalid("expiré")); }
    let granted: Vec<Role> = claims["roles"].as_array().into_iter().flatten()
        .filter_map(|r| r.as_str()).filter_map(Role::from_str).collect();
    Ok([Role::Admin, Role::FleetManager, Role::FieldAgent].into_iter()
        .find(|r| granted.contains(r)).unwrap_or(Role::Direction))
}

/// Échange le code d'autorisation ; retourne (jeton d'accès, jeton d'identité).
pub async fn exchange_code(p: &ConnectionProfile, code: &str, verifier: &str) -> AppResult<(String, String)> {
    let tenant = p.tenant_id.as_deref().unwrap_or("common");
    let client = p.client_id.as_deref().unwrap_or("");
    let url = format!("https://login.microsoftonline.com/{}/oauth2/v2.0/token", tenant);
    let resp = reqwest::Client::new()
        .post(&url)
        .form(&[
            ("client_id", client),
            ("grant_type", "authorization_code"),
            ("code", code),
            ("redirect_uri", "http://localhost"),
            ("code_verifier", verifier),
            ("scope", "openid profile offline_access User.Read Sites.Selected"),
        ])
        .send()
        .await
        .map_err(|e| AppError::Message(format!("entra token http: {e}")))?;
    let body: serde_json::Value = resp
        .json()
        .await
        .map_err(|e| AppError::Message(format!("entra token json: {e}")))?;
    let access = body["access_token"].as_str().unwrap_or("").to_owned();
    if access.is_empty() {
        return Err(AppError::Message(format!("entra token error: {}", body["error_description"].as_str().unwrap_or("unknown"))));
    }
    if let Some(rt) = body["refresh_token"].as_str() {
        let _ = security::store_secret("entra-refresh-token", rt);
    }
    security::store_secret("entra-access-token", &access)?;
    Ok((access, body["id_token"].as_str().unwrap_or("").to_owned()))
}

pub async fn refresh_access_token(p: &ConnectionProfile) -> AppResult<String> {
    let rt = security::load_secret("entra-refresh-token")?.unwrap_or_default();
    if rt.is_empty() { return Err(AppError::Message("entra refresh token missing".into())); }
    let tenant = p.tenant_id.as_deref().unwrap_or("common");
    let client = p.client_id.as_deref().unwrap_or("");
    let url = format!("https://login.microsoftonline.com/{}/oauth2/v2.0/token", tenant);
    let resp = reqwest::Client::new().post(&url).form(&[
        ("client_id", client), ("grant_type", "refresh_token"), ("refresh_token", &rt),
        ("scope", "openid profile offline_access User.Read Sites.Selected"),
    ]).send().await.map_err(|e| AppError::Message(format!("entra refresh http: {e}")))?;
    let body: serde_json::Value = resp.json().await.map_err(|e| AppError::Message(format!("entra refresh json: {e}")))?;
    let access = body["access_token"].as_str().unwrap_or("").to_owned();
    if access.is_empty() { return Err(AppError::Message(format!("entra refresh error: {}", body["error_description"].as_str().unwrap_or("unknown")))); }
    if let Some(nrt) = body["refresh_token"].as_str() { let _ = security::store_secret("entra-refresh-token", nrt); }
    security::store_secret("entra-access-token", &access)?;
    Ok(access)
}

pub async fn graph_me(access_token: &str) -> AppResult<serde_json::Value> {
    let me = reqwest::Client::new()
        .get("https://graph.microsoft.com/v1.0/me")
        .bearer_auth(access_token)
        .send()
        .await
        .map_err(|e| AppError::Message(format!("graph me: {e}")))?;
    if !me.status().is_success() {
        return Err(AppError::Message(format!("graph me status {}", me.status())));
    }
    me.json().await.map_err(|e| AppError::Message(format!("graph json: {e}")))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn pkce_deterministic_shape() {
        let (v, c) = pkce_pair();
        assert!(v.len() >= 43 && c.len() == 43);
        assert_ne!(v, c);
    }

    #[test]
    fn role_comes_from_validated_token_only() {
        let tid = "11111111-1111-1111-1111-111111111111";
        let p: ConnectionProfile = serde_json::from_value(serde_json::json!({ "id": "e", "name": "e", "kind": "entra", "tenantId": tid, "clientId": "app" })).unwrap();
        let token = |aud: &str, tid: &str, exp: i64, roles: serde_json::Value| format!("h.{}.s",
            URL_SAFE_NO_PAD.encode(serde_json::json!({ "aud": aud, "tid": tid, "exp": exp, "roles": roles }).to_string()));
        let ok = |r| role_from_id_token(&token("app", tid, 100, r), &p, 50).unwrap();
        assert_eq!(ok(serde_json::json!(["FieldAgent", "Admin"])), Role::Admin);
        assert_eq!(ok(serde_json::json!(["FleetManager"])), Role::FleetManager);
        assert_eq!(ok(serde_json::json!(null)), Role::Direction);
        assert_eq!(ok(serde_json::json!(["Inconnu"])), Role::Direction);
        let admin = serde_json::json!(["Admin"]);
        assert!(role_from_id_token(&token("autre", tid, 100, admin.clone()), &p, 50).is_err());
        assert!(role_from_id_token(&token("app", "autre", 100, admin.clone()), &p, 50).is_err());
        assert!(role_from_id_token(&token("app", tid, 10, admin), &p, 50).is_err());
        assert!(role_from_id_token("", &p, 50).is_err());
    }
}
