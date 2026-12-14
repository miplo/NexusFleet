use crate::models::{AppError, AppResult};
use aes_gcm::aead::{Aead, KeyInit, Payload};
use aes_gcm::{Aes256Gcm, Nonce};
use argon2::password_hash::{PasswordHasher, SaltString};
use argon2::{Argon2, PasswordHash};
use argon2::password_hash::PasswordVerifier;
use base64::{engine::general_purpose::STANDARD as B64, Engine};
use rand::rngs::OsRng;
use rand::RngCore;

const SERVICE: &str = "nexus-fleet";

fn keyring_entry(account: &str) -> AppResult<keyring::Entry> {
    keyring::Entry::new(SERVICE, account)
        .map_err(|e| AppError::Message(format!("keyring: {e}")))
}

/// Argon2id hash (PHC string).
pub fn hash_password(password: &str) -> AppResult<String> {
    let salt = SaltString::generate(&mut OsRng);
    Argon2::default()
        .hash_password(password.as_bytes(), &salt)
        .map(|h| h.to_string())
        .map_err(|e| AppError::Message(format!("argon2 hash: {e}")))
}

pub fn verify_password(password: &str, phc: &str) -> bool {
    match PasswordHash::new(phc) {
        Ok(parsed) => Argon2::default()
            .verify_password(password.as_bytes(), &parsed)
            .is_ok(),
        Err(_) => false,
    }
}

/// Master key: 256 bits generated once, stored only in Windows Credential Manager.
pub fn get_or_create_master_key() -> AppResult<[u8; 32]> {
    if let Ok(entry) = keyring_entry("master-key") {
        if let Ok(secret) = entry.get_password() {
            if let Ok(bytes) = B64.decode(secret.trim()) {
                if bytes.len() == 32 {
                    let mut k = [0u8; 32];
                    k.copy_from_slice(&bytes);
                    return Ok(k);
                }
            }
        }
        let mut key = [0u8; 32];
        OsRng.fill_bytes(&mut key);
        entry
            .set_password(&B64.encode(key))
            .map_err(|e| AppError::Message(format!("keyring store: {e}")))?;
        Ok(key)
    } else {
        Err(AppError::Message("keyring unavailable".into()))
    }
}

pub fn store_secret(account: &str, secret: &str) -> AppResult<()> {
    keyring_entry(account)?
        .set_password(secret)
        .map_err(|e| AppError::Message(format!("keyring store: {e}")))
}

pub fn load_secret(account: &str) -> AppResult<Option<String>> {
    match keyring_entry(account)?.get_password() {
        Ok(s) => Ok(Some(s)),
        Err(_) => Ok(None),
    }
}

#[allow(dead_code)]
pub fn delete_secret(account: &str) -> AppResult<()> {
    let _ = keyring_entry(account)?.delete_credential();
    Ok(())
}

/// AES-256-GCM encrypt -> base64(nonce || ciphertext)
pub fn encrypt_bytes(key: &[u8; 32], plaintext: &[u8]) -> AppResult<String> {
    let cipher = Aes256Gcm::new_from_slice(key)
        .map_err(|e| AppError::Message(format!("aes key: {e}")))?;
    let mut nonce = [0u8; 12];
    OsRng.fill_bytes(&mut nonce);
    let ct = cipher
        .encrypt(Nonce::from_slice(&nonce), Payload::from(plaintext))
        .map_err(|e| AppError::Message(format!("aes encrypt: {e}")))?;
    let mut out = nonce.to_vec();
    out.extend(ct);
    Ok(B64.encode(out))
}

#[allow(dead_code)]
pub fn decrypt_bytes(key: &[u8; 32], encoded: &str) -> AppResult<Vec<u8>> {
    let raw = B64
        .decode(encoded)
        .map_err(|e| AppError::Message(format!("base64: {e}")))?;
    if raw.len() < 12 {
        return Err(AppError::Message("ciphertext too short".into()));
    }
    let cipher = Aes256Gcm::new_from_slice(key)
        .map_err(|e| AppError::Message(format!("aes key: {e}")))?;
    cipher
        .decrypt(Nonce::from_slice(&raw[..12]), Payload::from(&raw[12..]))
        .map_err(|e| AppError::Message(format!("aes decrypt: {e}")))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn argon2id_roundtrip() {
        let h = hash_password("correct horse battery staple").unwrap();
        assert!(h.starts_with("$argon2id$"));
        assert!(verify_password("correct horse battery staple", &h));
        assert!(!verify_password("wrong", &h));
    }
    #[test]
    fn aes_gcm_roundtrip() {
        use rand::RngCore;
        let mut key = [0u8; 32];
        OsRng.fill_bytes(&mut key);
        let enc = encrypt_bytes(&key, b"fleet-secret").unwrap();
        assert_eq!(decrypt_bytes(&key, &enc).unwrap(), b"fleet-secret");
        let mut bad = key;
        bad[0] ^= 1;
        assert!(decrypt_bytes(&bad, &enc).is_err());
    }
}
