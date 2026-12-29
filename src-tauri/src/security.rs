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

/// Clé maître de 256 bits, conservée uniquement dans le Gestionnaire d'identifiants Windows.
///
/// Une clé n'est créée que si le gestionnaire confirme son absence ET qu'aucun coffre chiffré
/// n'existe (`allow_create`). Toute autre situation est une erreur : générer une nouvelle clé
/// rendrait définitivement illisible un coffre existant.
pub fn load_or_create_master_key(allow_create: bool) -> AppResult<[u8; 32]> {
    let entry = keyring_entry("master-key")?;
    match entry.get_password() {
        Ok(secret) => decode_key(&secret),
        Err(keyring::Error::NoEntry) if allow_create => {
            let mut key = [0u8; 32];
            OsRng.fill_bytes(&mut key);
            entry
                .set_password(&B64.encode(key))
                .map_err(|e| AppError::Message(format!("keyring store: {e}")))?;
            // Relecture : on ne chiffre rien avec une clé qui n'aurait pas été conservée.
            let stored = entry
                .get_password()
                .map_err(|e| AppError::Message(format!("keyring verify: {e}")))?;
            if decode_key(&stored)? != key {
                return Err(AppError::Message("keyring verify: clé relue différente".into()));
            }
            Ok(key)
        }
        Err(keyring::Error::NoEntry) => Err(AppError::Message(
            "Clé du coffre introuvable dans le Gestionnaire d'identifiants Windows : le coffre existant ne peut pas être déchiffré et n'a pas été modifié.".into(),
        )),
        Err(e) => Err(AppError::Message(format!("keyring: {e}"))),
    }
}

fn decode_key(secret: &str) -> AppResult<[u8; 32]> {
    B64.decode(secret.trim())
        .ok()
        .and_then(|b| <[u8; 32]>::try_from(b).ok())
        .ok_or_else(|| AppError::Message("Clé du coffre invalide dans le Gestionnaire d'identifiants Windows.".into()))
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

const VAULT_MAGIC: &[u8; 4] = b"NXFL";
const VAULT_VERSION: u8 = 1;
const VAULT_AAD: &[u8] = b"NXFL-AES256-GCM-V1";
const NONCE_LEN: usize = 12;
const HEADER_LEN: usize = 4 + 1 + NONCE_LEN;

pub fn is_sealed_vault(bytes: &[u8]) -> bool {
    bytes.starts_with(VAULT_MAGIC)
}

/// Chiffre en AES-256-GCM : `NXFL` | version | nonce (12) | texte chiffré + étiquette.
pub fn seal_vault(key: &[u8; 32], plaintext: &[u8]) -> AppResult<Vec<u8>> {
    let cipher = Aes256Gcm::new_from_slice(key)
        .map_err(|e| AppError::Message(format!("aes key: {e}")))?;
    let mut nonce = [0u8; NONCE_LEN];
    OsRng.fill_bytes(&mut nonce);
    let ct = cipher
        .encrypt(Nonce::from_slice(&nonce), Payload { msg: plaintext, aad: VAULT_AAD })
        .map_err(|e| AppError::Message(format!("aes encrypt: {e}")))?;
    let mut out = Vec::with_capacity(HEADER_LEN + ct.len());
    out.extend_from_slice(VAULT_MAGIC);
    out.push(VAULT_VERSION);
    out.extend_from_slice(&nonce);
    out.extend_from_slice(&ct);
    Ok(out)
}

pub fn open_vault(key: &[u8; 32], sealed: &[u8]) -> AppResult<Vec<u8>> {
    if !is_sealed_vault(sealed) || sealed.len() < HEADER_LEN + 16 {
        return Err(AppError::Message("Coffre Nexus Fleet invalide ou tronqué.".into()));
    }
    if sealed[4] != VAULT_VERSION {
        return Err(AppError::Message(format!("Version de coffre non prise en charge : {}", sealed[4])));
    }
    let cipher = Aes256Gcm::new_from_slice(key)
        .map_err(|e| AppError::Message(format!("aes key: {e}")))?;
    cipher
        .decrypt(Nonce::from_slice(&sealed[5..HEADER_LEN]), Payload { msg: &sealed[HEADER_LEN..], aad: VAULT_AAD })
        .map_err(|_| AppError::Message("Déchiffrement du coffre impossible : clé incorrecte ou fichier altéré.".into()))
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
    fn vault_roundtrip_and_tampering() {
        let key = [7u8; 32];
        let sealed = seal_vault(&key, b"fleet-secret").unwrap();
        assert!(is_sealed_vault(&sealed));
        assert!(!sealed.windows(12).any(|w| w == b"fleet-secret"));
        assert_ne!(sealed, seal_vault(&key, b"fleet-secret").unwrap());
        assert_eq!(open_vault(&key, &sealed).unwrap(), b"fleet-secret");
        assert!(open_vault(&[8u8; 32], &sealed).is_err());
        let mut altered = sealed.clone();
        *altered.last_mut().unwrap() ^= 1;
        assert!(open_vault(&key, &altered).is_err());
        assert!(open_vault(&key, &sealed[..10]).is_err());
    }
}
