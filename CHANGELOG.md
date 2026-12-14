# Changelog

## [0.3.0] - 2026-12-14

### Ajouté (Interface métier complète HTC)
- **CRUD complet des 12 listes HTC** (`compteur`, `specs`, `entretiens`, `echeances`, `relevesKm`, `consommationsCarb`, `cartesCarb`, `sinistres`, `equipementsSec`, `conflitsOutlook`, `agents`, `fournisseurs`) sur les 3 backends (Local/PostgreSQL/Graph Lists) : commandes `htc_list_cmd` / `htc_upsert_cmd` / `htc_delete_cmd` / `htc_import_cmd`, validation des listes connues et RBAC d'écriture côté Rust (`business.rs`) et miroir TypeScript.
- **Import presse-papier TSV** depuis « Modifier en mode grille » (Lists) ou Excel : parseur guillemets/multi-lignes, détection d'en-tête, mapping automatique par alias + ajustement manuel, aperçu validé (statuts valide/avertissement/erreur), conversions FR (dates JJ/MM/AAAA, montants €, booléens), correction des listes de choix et résolution des lookups (immatriculation → SPECS, réf. → COMPTEUR, libellés → Agents/Fournisseurs).
- **Dashboard** : compteurs couleur vert/orange/rouge/bleu-gris (CDC §2.7), échéances urgentes ≤ 30 j, conflits Outlook ouverts, TCO et véhicules par service, exports CSV/XLSX/PDF natifs vers Téléchargements (`save_export_file`, CSV `;` + BOM UTF-8, XLSX OOXML généré sans dépendance, PDF simple page).
- **Parc véhicules** : filtres service/budget/catégorie/statut/disponibilité, fiche véhicule détaillée, onglet CNIL.
- **Carburant** : consommation L/100 km entre pleins, cartes carburant, relevés km, sinistres.
- **CNIL/LOM/TCO** : masquage géolocalisation hors plage de service ou désactivée, vétusté LOM (âge > 10 ans, km > 150 000, ratio entretien/valeur > 0,35) avec horizon 3-5 ans et budget estimé, TCO = entretiens TTC + carburant + sinistres (+ amortissement HT).
- **Télémétrie OBD** : affichage masqué selon CNIL, **pointage dépôt** via `pointageDepot`.
- **Organisation** : fiche DSI/DST/DGS/RGPD/CNIL/rétention persistée localement, impression.
- Thème : barre latérale bleu nuit `#0e2f44`, accent `#62a6a5`, règles d'impression.
- Tests : 9 tests Vitest (TSV/dates/mapping/lookups), 3 tests Rust `business` supplémentaires (11 tests au total).

### Modifié
- Version portée de 0.2.0 à 0.3.0 (`package.json`, `Cargo.toml`, `tauri.conf.json`, README, pied de page). L'écran d'accueil conserve les 3 modes + admin RBAC ; l'espace métier s'ouvre après connexion (Local via coffre, PostgreSQL/Entra avec rôle RBAC sélectionné au login).

## [0.2.0] - 2026-12-14

### Ajouté (Modèle de domaine unifié HTC + Microsoft Lists)
- CDC §5 : schéma complet des 12 listes SharePoint HTC (10 métier + `AGENTS HTC` alias `COMPTEUR AGENTS` + `FOURNISSEURS HTC` alias `PRESTATAIRES HTC`), valeurs `Choix`, tables `telemetrie_obd` / `pointage_depot`, mapping Graph API.
- `models.rs` + `src/types/fleet.ts` : 14 modèles typés (`CompteurVehiculeHtc` … `DepotCheckinRecord`) et 15 enums `Choix` (valeur inconnue → `Unknown`), extensions CNIL/OBD (`obd_device_id`, `cnil_geo_enabled`, heures de service).
- Trait `FleetDataStore` : `htc_list` / `htc_upsert` / `htc_delete`, `htc_sync_status`, `unified_vehicles` (croisement `COMPTEUR × SPECS`).
- SQLite AES-256-GCM (`local_store.rs`) : tables miroirs 1:1 des 12 listes + `telemetrie_obd` / `pointage_depot` + miroir JSON `htc_items`, snapshot chiffré atomique inchangé.
- PostgreSQL TLS (`postgres_store.rs`) : `PostgresStore` (Schannel), même schéma créé automatiquement, CRUD sur `htc_items` JSONB.
- Microsoft Lists (`graph_lists_store.rs`) : découverte des listes par titre (`GET /sites/{id}/lists`), colonnes `internalName` / `LookupId` (`GET /lists/{id}/columns`), `$expand=fields`, pagination `@odata.nextLink`, `If-Match`/`ETag`, cache `AGENTS HTC` / `FOURNISSEURS HTC` ; refresh token Entra ID ajouté (`entra.rs`).
- Vue explorateur & diagnostic post-connexion (`DataExplorer.tsx`) : compteurs par liste selon le backend actif + parc unifié.
- Tests : sérialisation des modèles HTC, mapping Graph `LookupId`/`ETag`, requêtes SQLite (8 tests Rust verts).

### Modifié
- Version portée de 0.1.1 à 0.2.0 (`package.json`, `Cargo.toml`, `tauri.conf.json`, README, pied de page).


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
