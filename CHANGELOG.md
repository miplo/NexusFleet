# Changelog

## [0.3.3] - 2026-12-14

### Ajouté (Boutons « + AJOUT … » + édition/suppression en modales floutées sur chaque écran HTC)
- **Boutons primaires « + AJOUT … » visibles partout** (couleur `#62a6a7`, texte blanc, gras — `btnAdd`) à côté de « Importer (coller) » **et juste sous chaque tableau HTC**, sur chaque écran : Parc (« + AJOUT VÉHICULE », « + AJOUT SPÉCIFICATION »), Entretiens (« + AJOUT ENTRETIEN », « + AJOUT FOURNISSEUR »), Échéances & équipements (« + AJOUT CONTRÔLE », « + AJOUT ÉQUIPEMENT SÉCURITÉ »), Carburant & relevés (« + AJOUT RELEVÉ KM », « + AJOUT CARTE CARBURANT », « + AJOUT CONSOMMATION »), Conflits Outlook (« + AJOUT CONFLIT OUTLOOK »), Sinistres (« + AJOUT SINISTRE »), Agents & Fournisseurs (« + AJOUT AGENT », « + AJOUT FOURNISSEUR »). Les boutons restent visibles (désactivés si le rôle n'a pas le droit d'écriture, rejet RBAC côté Rust). Les modales floutées (`fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-md`) contiennent tous les champs CDC de l'entité ; l'enregistrement appelle `htc_upsert_cmd` → `FleetDataStore::htc_upsert`, ferme la modale, affiche « Enregistré ✓ » et recharge immédiatement tableaux, KPIs et graphiques. La fiche véhicule unifiée est présentée en **sections empilées SPECS + COMPTEUR** (création conjointe liée, tous les champs visibles).
- **Colonne « Actions » à droite de chaque tableau HTC** (dont le parc unifié et le tableau des consommations) avec **✏️ Modifier** (modale floutée pré-remplie via `htc_upsert`) et **🗑 Supprimer** ouvrant une **modale de confirmation floutée** (`DeleteConfirmModal`) rappelant le libellé de l'élément et précisant que la suppression est définitive et irréversible (« Annuler » / « Confirmer la suppression » rouge → `htc_delete_cmd`). Le `window.confirm` natif est supprimé partout ; la suppression d'un véhicule unifié se fait en **une seule confirmation** (SPECS + COMPTEUR liés). Clés i18n `common.actions`, `common.confirmDeleteTitle/Body/Btn`, `common.saved`, `common.deleted` dans `fr.json`/`en.json`.

### Modifié
- Version portée de 0.3.2 à 0.3.3 (`package.json`, `Cargo.toml`, `tauri.conf.json`, pied de page de l'application, README). Aucune modification du backend Rust (les commandes `htc_upsert_cmd`/`htc_delete_cmd` existantes sont réutilisées telles quelles).

### Tests
- 15 tests Vitest verts : TSV existants (9) + `markdown.test.ts` (4) + `addLabels.test.ts` mis à jour (libellés « + AJOUT … » des 12 listes, clés i18n `add.*`/`help.*`/`common.*` FR+EN).

## [0.3.2] - 2026-12-14

### Ajouté (Boutons d'ajout unitaire + modale README + nettoyage sidebar)
- **Boutons « + Ajouter … » explicites** à côté de « Importer (coller) » sur toutes les listes HTC, selon l'onglet actif : « + Ajouter un véhicule », « + Ajouter un entretien », « + Ajouter un fournisseur », « + Ajouter un contrôle », « + Ajouter une check-list sécurité », « + Ajouter un relevé km », « + Ajouter une carte carburant », « + Ajouter une consommation », « + Ajouter un sinistre », « + Ajouter un conflit Outlook », « + Ajouter un agent » (et « + Ajouter un compteur véhicule »). Clés i18n `add.*` dans `fr.json`/`en.json`.
- **Modales CRUD floutées** (`fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-md`, Échap / clic extérieur) pour l'ajout et la modification de chaque entité, avec tous les champs et listes de choix CDC (`LIST_DEFS`/`CrudForm`) ; soumission via `htc_upsert_cmd` → `FleetDataStore::htc_upsert`, puis rafraîchissement immédiat des tableaux, KPIs et graphiques (tick Workspace). Boutons **Modifier** et **Supprimer** (avec confirmation) sur chaque ligne, y compris le parc unifié (`VehicleFleet`) et le tableau des consommations (`FuelView`).
- **Fiche véhicule unifiée** : « + Ajouter un véhicule » (onglets COMPTEUR/SPECS) crée simultanément la fiche `SPECS VÉHICULES HTC` et sa ligne liée `COMPTEUR VÉHICULES HTC` ; l'édition unitaire d'une ligne COMPTEUR ou SPECS ouvre la même fiche pré-remplie avec l'enregistrement lié.
- **Bouton « ? »** rond en haut à droite de la barre supérieure (juste après le sélecteur Thème) ouvrant une **modale README floutée** : contenu complet du `README.md` embarqué côté Rust via `include_str!("../../README.md")` (commande `get_readme_content`), rendu Markdown propre (titres, listes, tableaux, blocs de code), bouton de copie presser-papier et fermeture Échap. Clés i18n `help.*`.
- **Onglets par vue indépendants** dans `Workspace` (état `onglet par vue`) : plus de liste d'une autre vue affichée par erreur.

### Modifié
- **Mention « Lecture seule » supprimée** sous les titres des 12 listes HTC (`COMPTEUR`, `SPECS`, `ENTRETIENS`, `FOURNISSEURS`, `ÉCHÉANCES ET CONTRÔLES`, `ÉQUIPEMENTS SÉC.`, `RELEVÉS KM`, `CARTES CARB.`, `CONSOMMATIONS CARB.`, `SINISTRES`, `CONFLITS OUTLOOK`, `AGENTS`) pour les rôles `Admin` et `FleetManager` (et même retirée partout dans `CrudTable`).
- **Pied de la barre latérale gauche supprimé** : le texte en double « Bienvenue … · v0.3.x » n'est plus affiché en bas de la colonne `#62a6a7` (ces informations restent dans la barre supérieure et la barre d'état).
- Version portée de 0.3.1 à 0.3.2 (`package.json`, `Cargo.toml`, `tauri.conf.json`, pied de page de l'application, README).

### Tests
- 15 tests Vitest verts : TSV existants (9) + `markdown.test.ts` (rendu titres/listes/tableaux/blocs de code, échappement HTML) + `addLabels.test.ts` (libellés FR des 12 listes, clés i18n `add.*`/`help.*` FR+EN).

## [0.3.1] - 2026-12-14

### Ajouté (Refonte ergonomique pleine largeur)
- **Barre supérieure figée** (`sticky top-0 z-30 w-full`) unique : logo + titre Nexus Fleet, session (Bienvenue · Rôle · Mode actif · Se déconnecter), langue FR/EN et thème Clair/Sombre/Système ; conteneur `h-screen overflow-hidden flex flex-col`, seul le contenu central défile. Layout principal sans contrainte `max-w-*`/`container` (`w-full min-w-0 flex-1`).
- **Charte `#62a6a7`** sur la colonne de gauche (texte blanc, sections `text-white/80`, actif `bg-slate-900/25` + bordure blanche) ; boutons primaires et onglets actifs harmonisés (`#62a6a7`, survol `#4f8f90`, focus ring `#62a6a7`).
- **Icône d'application** vectorielle (véhicule connecté, `#62a6a7`/ardoise) générée dans `src-tauri/icons/` (`icon.ico`, `icon.png`, `32x32.png`, `128x128.png`, `128x128@2x.png`, logos Windows/Store) via `scripts/gen-icons.ps1` ; `bundle.icon` renseigné dans `tauri.conf.json`, logo SVG en en-tête (`src/components/Logo.tsx`) et favicon `public/logo.svg`.
- **Modales CRUD floutées** : composant générique `ModalDialog` (`fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-md`, clic extérieur, bouton ✕, touche Échap, corps défilable) utilisé par tous les formulaires `+ Ajouter / Créer` et `Modifier` des 12 entités HTC, par l'import presse-papier et par la fiche véhicule.
- **Fiche véhicule unifiée** (`VehicleModal`) à onglets `SPECS` + `COMPTEUR` (tous les champs compteur et specs, dont CNIL/OBD), enregistrement conjoint.
- **KPIs & graphiques** (`KpiCharts`) : 4 cartes (Total véhicules, KM moyens/véhicule, Disponibilité globale %, Consommation moyenne L/100 km) et 3 graphiques SVG/CSS (répartition par statut, anneau par catégorie avec %, km cumulés par site) sur le Tableau de bord et en tête du Parc Véhicules.
- **Référentiels** : entrée « Agents & Fournisseurs » dans la colonne de gauche (rubrique Gestion) avec onglets `AGENTS HTC` / `FOURNISSEURS HTC` (consultation, import coller, modales CRUD).
- Mention « Écriture autorisée » pour les rôles avec droit d'écriture (Admin/FleetManager) ; « Lecture seule » uniquement sinon.

### Modifié
- Version portée de 0.3.0 à 0.3.1 (`package.json`, `Cargo.toml`, `tauri.conf.json`, README, pied de page). Aucune modification du backend Rust.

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
