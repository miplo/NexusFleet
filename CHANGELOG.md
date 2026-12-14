# Changelog

## [0.1.1] - 2026-12-14

### Modifié
- Renommage du projet en **Nexus Fleet** : paquet `nexus-fleet`, produit et titre de fenêtre `Nexus Fleet`, identifiant Tauri `com.synir.nexusfleet`, crate Rust `nexus_fleet_lib`, coffre local `nexusfleet.nxdb`, service Windows Credential Manager (`keyring`) `nexus-fleet`, base PostgreSQL par défaut `nexusfleet`, clés `localStorage` préfixées `nexus-fleet-`.
- Version portée de 0.1.0 à 0.1.1 (`package.json`, `Cargo.toml`, `tauri.conf.json`, README, pied de page de l'application).

### Migration (modification cassante d'identifiants)
- Les coffres locaux et secrets du Gestionnaire d'identifiants créés avant cette version, sous les anciens identifiants, ne sont pas repris automatiquement : migration manuelle du fichier de coffre et des entrées Credential Manager, ou recréation du compte Administrateur (voir README).


## [0.1.0] - 2026-12-14

### Ajouté (Bloc 1)
- Socle Tauri v2 + Rust + React 19 + TypeScript strict + Tailwind CSS v4, licence AGPL-3.0.
- Trait unifié `FleetDataStore`, modèles `User`/`Role` (Admin, FleetManager, Direction, FieldAgent), `AuthSession`, `ConnectionProfile`.
- `security.rs` : Argon2id, clé maître 256 bits et secrets en `keyring` (Windows Credential Manager), AES-256-GCM.
- Mode Local : SQLite (`rusqlite`), coffre chiffré `nexusfleet.nxdb` (snapshot AES-256-GCM atomique), création du premier Administrateur.
- Mode PostgreSQL : TLS natif Windows (Schannel via native-tls), bouton « Tester la connexion », création de la table `users`, mot de passe en `keyring`.
- Mode Entra ID : OAuth 2.0 + PKCE (Public Client, `http://localhost`), jetons en `keyring`, vérification Graph (`User.Read`, `Sites.Selected`).
- Écran 3 modes, thème Clair/Sombre/Système, i18n FR (défaut) / EN via i18next, administration RBAC minimale avec protection anti-auto-désactivation.
