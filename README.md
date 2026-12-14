# Nexus Fleet

Solution open source et souveraine de gestion et suivi de flotte automobile — application desktop Windows (`.exe`), sans abonnement.

**Licence :** GNU AGPL-3.0 (`LICENSE`). **Version :** 0.3.1 (Refonte ergonomique pleine largeur : barre supérieure figée, sidebar `#62a6a7`, icône d'application, KPIs/graphiques, formulaires CRUD en modales floutées `backdrop-blur`). Voir `CDC.md` (§5) et `CHANGELOG.md`.

## 3 modes de connexion

1. **Local (Offline)** — SQLite embarqué (`rusqlite`), coffre chiffré AES-256-GCM (`nexusfleet.nxdb`), clé maître 256 bits et hashes Argon2id ; création du premier Administrateur au premier lancement.
2. **PostgreSQL (Online)** — connexion directe TLS natif Windows (Schannel), profils sans mot de passe sur disque (mot de passe en Gestionnaire d’identifiants Windows), bouton « Tester la connexion », table `users` créée automatiquement.
3. **Microsoft 365 / Entra ID** — OAuth 2.0 + PKCE (Public Client / Native Desktop, `http://localhost`), Tenant ID / Client ID / URL SharePoint, jetons en `keyring`, vérification Microsoft Graph (`User.Read`, `Sites.Selected`).

## Modèle de données v0.2.0 (12 listes HTC)

Aligned 1:1 sur les listes SharePoint existantes (CDC §5) : 10 listes métier (`COMPTEUR VÉHICULES HTC`, `SPECS VÉHICULES HTC`, `ENTRETIENS VÉHICULES HTC`, `ÉCHÉANCES ET CONTRÔLES HTC`, `RELEVÉS KM HTC`, `CONSOMMATIONS CARB. HTC`, `CARTES CARB. HTC`, `SINISTRES VÉHICULES HTC`, `ÉQUIPEMENTS SÉC. VÉHICULES HTC`, `CONFLITS OUTLOOK HTC`), 2 référentielles (`AGENTS HTC` alias `COMPTEUR AGENTS`, `FOURNISSEURS HTC` alias `PRESTATAIRES HTC`) et les tables techniques `telemetrie_obd` / `pointage_depot` (CNIL).

- **Rust :** `src-tauri/src/models.rs` — structs typées + enums `Choix` (valeur inconnue → `Unknown`).
- **TypeScript :** `src/types/fleet.ts` — miroir strict des modèles.
- **Connecteur Microsoft Lists :** `src-tauri/src/graph_lists_store.rs` — découverte par titre, colonnes/`internalName`/`LookupId`, `$expand=fields`, pagination, `If-Match`/`ETag`, cache référentiels. En mode Entra ID, les compteurs réels SharePoint s'affichent dès la connexion.
- **Vue diagnostic :** après connexion, état de synchronisation des 12 listes + parc unifié `COMPTEUR × SPECS`.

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

## Identifiants techniques

- Produit / titre de fenêtre : **Nexus Fleet** — identifiant Tauri `com.synir.nexusfleet`.
- Paquets : `nexus-fleet` (`package.json`, `src-tauri/Cargo.toml`) ; crate Rust `nexus_fleet_lib`.
- Coffre local : `%APPDATA%/Nexus Fleet/nexusfleet.nxdb` ; service Gestionnaire d'identifiants Windows (`keyring`) : `nexus-fleet` ; base PostgreSQL par défaut : `nexusfleet`.
- **Migration 0.1.1 :** les données locales créées avant le renommage (coffre et secrets du Gestionnaire d'identifiants sous les anciens identifiants) ne sont pas reprises automatiquement : renommer manuellement le dossier/fichier du coffre et les entrées du Gestionnaire d'identifiants, ou recréer le compte Administrateur.

## Sécurité

Aucun secret sur disque en clair : mots de passe et jetons uniquement dans le Gestionnaire d’identifiants Windows (`keyring`). Chiffrement AES-256-GCM, hachage Argon2id.

## Structure

- `src/` — React 19 + TS strict + Tailwind v4 ; `src/locales/fr.json` (défaut) et `src/locales/en.json` (i18next, zéro texte en dur).
- `src-tauri/src/` — `models.rs`, `security.rs`, `store.rs` (trait `FleetDataStore`), `local_store.rs`, `postgres_store.rs`, `entra.rs`, `lib.rs` (commandes Tauri).
