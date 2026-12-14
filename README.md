# NexusCars

Solution open source et souveraine de gestion et suivi de flotte automobile — application desktop Windows (`.exe`), sans abonnement.

**Licence :** GNU AGPL-3.0 (`LICENSE`). **Version :** 0.1.0 (Bloc 1 : Authentification à 3 modes & trait `FleetDataStore`). Voir `CDC.md` et `CHANGELOG.md`.

## 3 modes de connexion

1. **Local (Offline)** — SQLite embarqué (`rusqlite`), coffre chiffré AES-256-GCM (`nexuscars.nxdb`), clé maître 256 bits et hashes Argon2id ; création du premier Administrateur au premier lancement.
2. **PostgreSQL (Online)** — connexion directe TLS natif Windows (Schannel), profils sans mot de passe sur disque (mot de passe en Gestionnaire d’identifiants Windows), bouton « Tester la connexion », table `users` créée automatiquement.
3. **Microsoft 365 / Entra ID** — OAuth 2.0 + PKCE (Public Client / Native Desktop, `http://localhost`), Tenant ID / Client ID / URL SharePoint, jetons en `keyring`, vérification Microsoft Graph (`User.Read`, `Sites.Selected`).

## Rôles (RBAC)

`Admin` (DSI) · `FleetManager` (Gestionnaire de flotte) · `Direction` (lecture seule) · `FieldAgent` (Agent terrain). Protection contre l’auto-désactivation.

## Développement

Prérequis : Node 20+, Rust stable, WebView2 (Windows).

```powershell
npm install
npm run dev          # frontend seul (navigateur)
npm run tauri dev    # application Tauri complète
npm run typecheck
npm run lint
cargo check --manifest-path src-tauri/Cargo.toml
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml
```

## Sécurité

Aucun secret sur disque en clair : mots de passe et jetons uniquement dans le Gestionnaire d’identifiants Windows (`keyring`). Chiffrement AES-256-GCM, hachage Argon2id.

## Structure

- `src/` — React 19 + TS strict + Tailwind v4 ; `src/locales/fr.json` (défaut) et `src/locales/en.json` (i18next, zéro texte en dur).
- `src-tauri/src/` — `models.rs`, `security.rs`, `store.rs` (trait `FleetDataStore`), `local_store.rs`, `postgres_store.rs`, `entra.rs`, `lib.rs` (commandes Tauri).
