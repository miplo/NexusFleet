use crate::models::{AppError, AppResult, ConnectionProfile};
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

pub async fn exchange_code(p: &ConnectionProfile, code: &str, verifier: &str) -> AppResult<String> {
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
    Ok(access)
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
}
