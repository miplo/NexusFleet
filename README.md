# Nexus Fleet

**Solution open source et souveraine de gestion et de suivi de flotte automobile.**  
Application desktop native Windows (`.exe`), sans abonnement, compilée avec **Tauri v2**, **Rust** et **React 19**.

* **Version actuelle :** `1.3.0` *(version affichée dynamiquement via `getVersion()`)*
* **Nouveautés v1.3.0 (sécurité)** : coffre local réellement chiffré, authentification obligatoire en modes PostgreSQL et Entra ID, session et droits contrôlés par le backend. **Mise à jour recommandée à tous** — voir [`CHANGELOG.md`](CHANGELOG.md).
* **Nouveautés v1.1.4** : raccourcis clavier globaux (Échap/Entrée), référentiels Administration, pagination globale, tri par défaut `Référence`, diagnostic INCOMPLET, carburants multi‑valeurs, clés i18n ajoutées.
* **Licence :** [GNU AGPL-3.0](LICENSE)
* **Documentation associée :** [`CDC.md`](CDC.md) · [`CHANGELOG.md`](CHANGELOG.md)

---

## Sommaire

1. [Fonctionnalités principales](#fonctionnalités-principales)
2. [Modes de connexion](#modes-de-connexion)
3. [Modèle de données (12 listes FLEET)](#modèle-de-données-12-listes-fleet)
4. [Sécurité, RBAC et conformité CNIL](#sécurité-rbac-et-conformité-cnil)
5. [Mises à jour automatiques & signature](#mises-à-jour-automatiques--signature)
6. [Développement & tests](#développement--tests)
7. [Structure du projet & identifiants](#structure-du-projet--identifiants)

---

## Fonctionnalités principales

### Gestion du parc et des opérations
* **Séparation claire des domaines :** *Parc véhicules* (`specs`) et *Compteur véhicules* (`compteur`) disposent de vues dédiées ; le tableau de bord centralise les KPIs et graphiques.
* **Références auto-générées et immuables (`v1.1.1`) :**
  * Format `<PRÉFIXE><CODE><SÉQUENCE>` (ex. `FLEETSV0001`, `FLEETCV0001`, `FLEETEV0001`).
  * Préfixe (défaut `FLEET`) et longueur de séquence (`2` à `5` chiffres, défaut `4`) configurables dans **Administration → Organisation & Identité** (persistance backend `appSettings`).
  * Génération et vérification d'unicité côté backend Rust (`fleet_upsert_cmd` / `fleet_import_cmd`), verrouillage en lecture seule dans les formulaires.
* **Import CSV par fichier (`v1.1.1`) :**
  * Bouton **« Importer (CSV) »** avec glisser-déposer et **modèle téléchargeable par liste** (BOM UTF-8, séparateur `;`).
  * Détection automatique du délimiteur (`;`, `,`, tabulation), gestion des guillemets/multi-lignes (RFC 4180), mapping par en-tête ou positionnel, résolution des lookups (immatriculation, référence, libellé), génération séquentielle des références vides et aperçu avec validation ligne par ligne.
* **CRUD unitaire et suppression multiple (`v1.1.1`) :**
  * Modales floutées (`backdrop-blur-md`, fermeture `Échap`), édition et suppression unitaire confirmée.
  * Cases à cocher sur les 12 listes FLEET et le tableau des utilisateurs (tout cocher, état indéterminé), modale de confirmation listant les éléments et suppression en lot séquentielle (`fleet_delete_batch_cmd`).
* **Tableaux intelligents :** tri typé par chevrons (montants FR, km, dates ISO/FR, tri naturel des références), filtres dynamiques alimentés par les données présentes et recherche sur les libellés résolus.

### Alertes réglementaires, escalade et sécurité OBD
* **Alertes graduées (`alerts_engine.rs`) :** CT/Mines/VGP, entretiens, antipollution, airbag, révisions km/date (base acquisition ou 1ʳᵉ circulation), extincteur/trousse. Paliers **J-60 / J-30 / J-15 / J-7 / Jour J** (ou 3 000 / 1 500 / 750 / 300 km), exclusion des véhicules *Vendu*, déduplication (`dedup_key`), acquittement justifié.
* **Escalade e-mail hiérarchique :** Gestionnaire (J-60/J-30) → +DST (J-15/J-7) → +DGS (Jour J — interdiction de circuler) et astreinte OBD. Envoi via **SMTP** (clair / STARTTLS / TLS implicite), **Microsoft Graph (`Mail.Send`)** ou mode simulation (**dry-run**).
* **Anti-vol OBD & verrouillage CNIL (`obd_security.rs`) :** détection de débranchement, perte de signal ≥ 24 h, mouvement hors plages/nuit/week-end/férié, chute carburant ≥ 20 % à l'arrêt. Géolocalisation masquée hors service sauf exception tracée dans le journal d'audit (`cnil_audit_log`).

### Interface et ergonomie
* **Thèmes :** Clair / Sombre / Système (sélecteur segmenté dans la barre supérieure, persisté en `localStorage`).
* **Navigation :** menu latéral gauche fixe et repliable (`w-64` / `w-16`), bouton **« Quitter ✕ »** en barre supérieure, toasts fermables avec action *« Afficher dans le dossier »* sur les exports.
* **Centre de notifications (cloche) :** alertes critiques, échéances < 30 j / < 1 500 km et conflits Outlook à traiter.
* **Aide contextuelle « ? » :** 34 sujets pédagogiques bilingues FR/EN (`helpTopics.*`) accessibles en modale floutée sur les KPIs, en-têtes de colonnes, champs de formulaire et réglages, plus le lecteur Markdown embarqué du présent `README.md`.
* **Profil utilisateur :** modification de la fiche et du mot de passe local (Argon2id) côté Rust (lecture seule en mode Entra ID SSO).

---

## Modes de connexion

Nexus Fleet s'appuie sur un trait Rust unifié (`FleetDataStore`) offrant trois backends interchangeables :

| Mode | Authentification | Stockage des données | Cas d'usage |
| :--- | :--- | :--- | :--- |
| **1. Local (Offline)** | Compte local (Argon2id) ; assistant 1ᵉʳ Admin au lancement | SQLite (`rusqlite`) **en mémoire**, enregistré dans un coffre chiffré **AES-256-GCM** (`nexusfleet.nxdb`) | Mono-poste, autonomie totale sans serveur |
| **2. PostgreSQL (Online)** | Identifiants du serveur, puis compte applicatif (Argon2id) ; assistant 1ᵉʳ Admin ; profils sans mot de passe sur disque | PostgreSQL via TLS natif Windows (**Schannel**) ; table `users` créée automatiquement | Déploiement multi-postes souverain |
| **3. Microsoft 365 / Entra ID** | OAuth 2.0 + PKCE (Public Client, `http://localhost`) ; droits issus des rôles d'application Entra ID | **Microsoft Lists** via Microsoft Graph (`User.Read`, `Sites.Selected`), gestion ETag / `If-Match` | Intégration dans un tenant M365 existant |

> **Réserve en mode Entra ID / Graph :** les documents `appSettings` (configuration organisation et réglages d'escalade) ainsi que l'historique Bloc 3 sont conservés en **mémoire de session** uniquement (aucune liste SharePoint supplémentaire créée). En modes Local et PostgreSQL, la persistance est durable.

---

## Modèle de données (12 listes FLEET)

Aligné 1:1 sur les listes SharePoint (voir `CDC.md §5`, `src-tauri/src/models.rs` et `src/types/fleet.ts`) :

| Code réf. | Liste / Entité | Rôle |
| :---: | :--- | :--- |
| `SV` | **SPÉCIFICATIONS VÉHICULE** (`specs`) | Fiche technique du parc (référence, immat., VIN, énergie, acquisition…) |
| `CV` | **COMPTEUR VÉHICULES** (`compteur`) | Affectation, site, service, budget (défaut *Budget général*), disponibilité |
| `EV` | **ENTRETIENS VÉHICULES** | Interventions, immobilisations, garanties, devis HT / coût réel TTC |
| `CR` | **ÉCHÉANCES ET CONTRÔLES** | CT, Mines, VGP, pollution, rappels |
| `ES` | **ÉQUIPEMENTS SÉCURITÉ** | Extincteurs, trousses, gilets, dates de péremption |
| `KM` | **RELEVÉS KM** | Historique kilométrique |
| `CC` | **CARTES CARBURANT** | Cartes actives et affectations |
| `CO` | **CONSOMMATIONS CARBURANT** | Pleins, litrages et montants |
| `SN` | **SINISTRES VÉHICULES** | Constats, coûts et suivi |
| `CF` | **CONFLITS OUTLOOK** | Chevauchements d'agendas véhicules |
| `AG` | **AGENTS** *(alias COMPTEUR AGENTS)* | Référentiel des conducteurs |
| `FR` | **FOURNISSEURS** *(alias PRESTATAIRES)* | Garages, centres de contrôle, prestataires |

Tables techniques associées : `telemetrie_obd`, `pointage_depot` (CNIL), `alert_history`, `cnil_audit_log`, `app_settings`.

---

## Sécurité, RBAC et conformité CNIL

* **Aucun secret en clair sur disque :** clés maîtres 256 bits, mots de passe PostgreSQL/SMTP et jetons OAuth sont stockés exclusivement dans le **Gestionnaire d'identifiants Windows (`keyring`)**.
* **Chiffrement & hachage :** coffre local chiffré **AES-256-GCM**, mots de passe hachés en **Argon2id**. La base n'est jamais écrite en clair sur le disque.
* **⚠️ Clé du coffre :** elle n'existe que dans le Gestionnaire d'identifiants du compte Windows. Si ce compte est perdu ou réinitialisé, le coffre **et ses sauvegardes** sont définitivement illisibles : exportez régulièrement vos listes en CSV vers un emplacement protégé.
* **Session tenue par le backend :** l'interface ne transmet ni identité ni rôle ; les droits sont relus dans le stockage à chaque écriture.
* **Limite du mode PostgreSQL :** les droits sont contrôlés par l'application. Une personne qui détient les identifiants du serveur PostgreSQL peut s'y connecter avec un autre outil et contourner ces droits. Restreignez l'accès réseau au serveur et la diffusion de ces identifiants.
* **Contrôle d'accès (RBAC) vérifié côté Rust :**
  * `Admin` (DSI) : accès complet, gestion des utilisateurs, des droits, des backends et de l'organisation.
  * `FleetManager` (Gestionnaire de flotte) : création, modification, import et suppression métier.
  * `Direction` : lecture seule sur le tableau de bord et destinataire des escalades critiques.
  * `FieldAgent` (Agent terrain) : accès restreint.
* **Rôles en mode Entra ID :** dans *Inscriptions d'applications → Rôles d'application*, créez les rôles de valeur `Admin`, `FleetManager`, `FieldAgent` et `Direction`, puis attribuez-les dans *Applications d'entreprise → Utilisateurs et groupes*. Sans rôle attribué, l'accès est en **lecture seule**.
* **Protections Administration :** un administrateur ne peut ni se supprimer, ni se retirer son propre rôle, ni se désactiver ; le dernier administrateur actif est protégé.

---

## Mises à jour automatiques & signature

Nexus Fleet intègre `tauri-plugin-updater` avec signature cryptographique **Minisign** via GitHub Releases (`latest.json`).

* **Fonctionnement :** vérification silencieuse au démarrage et manuelle depuis **Administration → À propos & Mises à jour**. Avant toute installation en mode Local, le coffre `%APPDATA%/Nexus Fleet/nexusfleet.nxdb` est copié atomiquement vers `nexusfleet.nxdb.pre-update.bak` ; en cas d'échec de sauvegarde, la mise à jour est annulée.
* **Workflow CI/CD :** `.github/workflows/release.yml` compile et publie automatiquement l'installeur `-setup.exe`, sa signature `.sig` et `latest.json` à chaque push de tag `v*`.

### Initialiser la signature Minisign (une seule fois)

* 1) Générer la paire de clés Minisign
npm run tauri signer generate -w ~/.tauri/nexusfleet.key

* 2) Copier la clé publique générée dans src-tauri/tauri.conf.json → plugins.updater.pubkey (en UTF-8 sans BOM).

* 3) Déclarer les deux secrets dans GitHub → Settings → Secrets and variables → Actions :
TAURI_SIGNING_PRIVATE_KEY : contenu complet de ~/.tauri/nexusfleet.key
TAURI_SIGNING_PRIVATE_KEY_PASSWORD : mot de passe défini à la génération

---

## Développement & tests
Prérequis : Node.js 20+, Rust stable, WebView2 (Windows).

npm install

* Lancement
npm run dev          # Frontend seul (navigateur)
npm run tauri dev    # Application desktop Tauri complète

* Vérifications frontend
npm run typecheck
npm run lint
npm test             # Vitest

* Vérifications backend Rust
cargo check --manifest-path src-tauri/Cargo.toml
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml

---

## Structure du projet & identifiants

* Identifiants techniques
Nom / identifiant Tauri : Nexus Fleet / com.synir.nexusfleet

* Paquets : nexus-fleet (package.json, src-tauri/Cargo.toml) · crate Rust nexus_fleet_lib

* Coffre local : %APPDATA%/Nexus Fleet/nexusfleet.nxdb

* Service keyring Windows : nexus-fleet

* Base PostgreSQL par défaut : nexusfleet

---

## Arborescence principale :
src/ — React 19, TypeScript strict, Tailwind CSS v4, i18next (src/locales/fr.json par défaut, en.json).

src/components/ — écrans métier (VehicleSpecsPage, Administration, Workspace, CsvImportModal, BulkSelection, ModalDialog, InfoHelpButton, NotificationCenter, ProfilPage, ThemeSwitch, ToastBanner…).

src/lib/ — csv.ts, references.ts, tableSort.ts, notifications.ts, updater.ts.

src-tauri/src/ — lib.rs (commandes IPC), models.rs, security.rs, references.rs, store.rs (trait FleetDataStore), local_store.rs, postgres_store.rs, graph_lists_store.rs, entra.rs, et modules Bloc 3 (alerts_engine.rs, notifier.rs, obd_security.rs, bloc3.rs).
