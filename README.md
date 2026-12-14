# Nexus Fleet

Solution open source et souveraine de gestion et suivi de flotte automobile — application desktop Windows (`.exe`), sans abonnement.

**Licence :** GNU AGPL-3.0 (`LICENSE`). **Version :** 0.3.4 (Libellés de rôles traduits partout — « Administrateur », « Gestionnaire de flotte », « Direction », « Agent terrain » — via normalisation des rôles bruts ; CRUD Administrateur/Gestionnaire débloqué sans restriction sur toutes les listes ; suppression du tableau doublon au-dessus des onglets « Carburant & relevés » ; retrait intégral de l'ancienne dénomination des listes, avec correspondance souple des listes SharePoint existantes par titre de base). Voir `CDC.md` (§5) et `CHANGELOG.md`.

## 3 modes de connexion

1. **Local (Offline)** — SQLite embarqué (`rusqlite`), coffre chiffré AES-256-GCM (`nexusfleet.nxdb`), clé maître 256 bits et hashes Argon2id ; création du premier Administrateur au premier lancement.
2. **PostgreSQL (Online)** — connexion directe TLS natif Windows (Schannel), profils sans mot de passe sur disque (mot de passe en Gestionnaire d’identifiants Windows), bouton « Tester la connexion », table `users` créée automatiquement.
3. **Microsoft 365 / Entra ID** — OAuth 2.0 + PKCE (Public Client / Native Desktop, `http://localhost`), Tenant ID / Client ID / URL SharePoint, jetons en `keyring`, vérification Microsoft Graph (`User.Read`, `Sites.Selected`).

## Modèle de données v0.2.0 (12 listes FLEET)

Aligned 1:1 sur les listes SharePoint existantes (CDC §5) : 10 listes métier (`COMPTEUR VÉHICULES`, `SPECS VÉHICULES`, `ENTRETIENS VÉHICULES`, `ÉCHÉANCES ET CONTRÔLES`, `RELEVÉS KM`, `CONSOMMATIONS CARBURANT`, `CARTES CARBURANT`, `SINISTRES VÉHICULES`, `ÉQUIPEMENTS SÉCURITÉ VÉHICULES`, `CONFLITS OUTLOOK`), 2 référentielles (`AGENTS` alias `COMPTEUR AGENTS`, `FOURNISSEURS` alias `PRESTATAIRES`) et les tables techniques `telemetrie_obd` / `pointage_depot` (CNIL).

- **Rust :** `src-tauri/src/models.rs` — structs typées + enums `Choix` (valeur inconnue → `Unknown`).
- **TypeScript :** `src/types/fleet.ts` — miroir strict des modèles.
- **Connecteur Microsoft Lists :** `src-tauri/src/graph_lists_store.rs` — découverte par titre, colonnes/`internalName`/`LookupId`, `$expand=fields`, pagination, `If-Match`/`ETag`, cache référentiels. En mode Entra ID, les compteurs réels SharePoint s'affichent dès la connexion.
- **Vue diagnostic :** après connexion, état de synchronisation des 12 listes + parc unifié `COMPTEUR × SPECS`.

## CRUD unitaire (modales floutées)

Sur chaque liste FLEET et **chaque écran**, le bouton primaire explicite **« + AJOUT … »** (libellé selon l'onglet actif : véhicule, spécification, entretien, fournisseur, contrôle, équipement sécurité, relevé km, carte carburant, consommation, sinistre, conflit Outlook, agent) est placé **à côté de « Importer (coller) » ET juste sous le tableau** concerné. Le clic ouvre une **modale centrée avec flou d'arrière-plan** (`fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-md`, fermeture Échap ou clic extérieur) contenant tous les champs CDC de l'entité ; la soumission appelle `fleet_upsert_cmd` → `FleetDataStore::fleet_upsert` (Local / PostgreSQL / Microsoft Lists), ferme la modale, affiche « Enregistré ✓ » et recharge immédiatement tableaux, KPIs et graphiques. Pour les véhicules, « + AJOUT VÉHICULE » ouvre la **fiche unifiée en sections empilées SPECS + COMPTEUR** créant simultanément la ligne `SPECS VÉHICULES` et sa ligne liée `COMPTEUR VÉHICULES`. Chaque ligne de tableau dispose d'une colonne **Actions** : **✏️ Modifier** (même modale pré-remplie) et **🗑 Supprimer** ouvrant une **modale de confirmation floutée** rappelant le libellé de l'élément et précisant que la suppression est définitive et irréversible (« Annuler » / « Confirmer la suppression » rouge → `fleet_delete_cmd`). La mention « Lecture seule » n'est plus affichée pour les rôles `Admin` et `FleetManager`.

## Aide « ? » (README embarqué)

Le bouton rond **« ? »** en haut à droite de la barre supérieure (juste après le sélecteur **Thème**) ouvre une modale floutée affichant le présent `README.md`, embarqué côté Rust via `include_str!("../../README.md")` et exposé par la commande `get_readme_content`, avec rendu Markdown (titres, listes, tableaux, blocs de code), bouton de copie et fermeture Échap.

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
