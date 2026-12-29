# Changelog

## [1.3.0] - 2026-12-29
### Sécurité
- **Coffre local réellement chiffré.** Jusqu'à la 1.2.11, `nexusfleet.nxdb` était une base SQLite en clair ; seule une copie annexe était chiffrée. La base est désormais tenue en mémoire et seul un fichier AES-256-GCM est écrit. Les coffres existants et leur sauvegarde `.pre-update.bak` sont chiffrés automatiquement à la première ouverture. Des copies faites par vos soins (sauvegardes, synchronisation) peuvent encore contenir l'ancienne version en clair : supprimez-les.
- **Mode PostgreSQL : authentification obligatoire.** Le rôle n'est plus choisi dans une liste ; il provient d'un compte applicatif vérifié (Argon2id). Au premier accès, si aucun administrateur ne peut se connecter, l'application propose d'en créer un.
- **Mode Entra ID : rôle issu des rôles d'application** du jeton d'identité ; lecture seule par défaut. Une attribution des rôles dans Entra ID est nécessaire (voir README).
- **Session détenue par le backend Rust** : identité et rôle ne sont plus transmis par l'interface ; toute commande métier exige une session, et les comptes désactivés ne peuvent plus écrire.
- Création du premier administrateur local refusée dès qu'un compte existe.
- Empreintes de mots de passe jamais transmises à l'interface ; auteur des acquittements et exceptions CNIL déterminé par la session.
- Clé maître jamais régénérée si un coffre chiffré existe ; un fichier non reconnu n'est jamais écrasé.
- Politique de sécurité du contenu (CSP) activée ; mise à jour de `i18next`.

### Modifié
- Une seule instance de l'application peut ouvrir le coffre local à la fois.
- Un échec d'enregistrement est signalé et annule la modification, au lieu d'être ignoré.
- Préfixe de référence par défaut : `FLEET`. Les installations existantes jamais configurées conservent le préfixe déjà présent dans leurs références.
- Une version antérieure à la 1.3.0 ne peut plus ouvrir un coffre migré.

### Corrigé
- Accents corrompus dans plusieurs messages ; suppression de scripts temporaires.

## [1.2.2] - 2026-12-18
### Nouveautés
- Ajout des clés `alerts.cycleDone` et `alerts.dryRun` dans FR/EN
- Ajout des clés `helpTopics.*` (exampleLabel, outlookConflicts.title/body/example) dans FR/EN
- Espace ajouté entre `helpTopics.exampleLabel` et l'exemple dans la modale d'aide
- Version portée à `1.2.2` dans `package.json`, `src‑tauri/Cargo.toml`, `src‑tauri/tauri.conf.json`

## [1.1.5] - 2026-12-18
### Nouveautés
- Traductions FR/EN complètes, kilométrage, onglet Prestataires et référentiels Agents configurables.
- Version portée à `1.1.5` dans `package.json`, `src‑tauri/Cargo.toml`, `src‑tauri/tauri.conf.json`.

## [1.2.0] - 2026-12-18
### Nouveautés
- Traductions FR/EN complètes Organisation, Escalade, Profil et filtres Maintenance/Échéances.
- Version portée à `1.2.0` dans `package.json`, `src‑tauri/Cargo.toml`, `src‑tauri/tauri.conf.json`.

## [1.1.6] - 2026-12-18
### Nouveautés
- Traductions FR/EN restantes (alertes, filtres, explorer, compteurs).
- Renommage onglet FOURNISSEURS → PRESTATAIRES sur page Maintenance.
- Audit automatique des clés `t("filters.*")` et `t("...")` manquantes.
- Version portée à `1.1.6` dans `package.json`, `src‑tauri/Cargo.toml`, `src‑tauri/tauri.conf.json`.

---
## [1.1.4] - 2026-12-18
### Nouveautés
- Raccourcis clavier globaux dans toutes les modales : `Échap` ferme la modale active, `Entrée` soumet le formulaire actif (sauf dans `<textarea>`, `<select>` ouvert, ou bouton Annuler/Fermer).
- Version portée à `1.1.4` dans `package.json`, `src‑tauri/Cargo.toml`, `src‑tauri/tauri.conf.json`.

---
## [1.1.3] - 2026-12-18
### Nouveautés
- Référentiels Administration (onglet « Référentiels ») : éditable en UI, persistance via `saveAppReferentials`, préservation des valeurs existantes même supprimées de la liste.
- Menus Véhicule normalisés : format `nom (immatriculation) — référence`, tri alphabétique par défaut.
- Carburants multi‑valeurs : sélection multiple de carburants dans le formulaire et dans l’import CSV (`["Diesel","Essence"]`).
- Pagination globale et tri par défaut `Référence` ascendant sur tous les tableaux (`CrudTable`, `VehicleSpecsPage`, `CompteurPage`, `Administration`, `AlertsView`, `DataExplorer`, `ExtraViews`).
- Diagnostic INCOMPLET : encart sur le Tableau de bord ouvrant la vue récapitulative `DataQualityView` avec liste des champs manquants et bouton « Renseigner ».
- Clés i18n ajoutées : `pagination.*`, `referentials.*`, `quality.*`, `quality.field.*`, `filters.parking`, `csvImport.multiHint`, `dashboard.blue` → `INCOMPLET`, `nav.qualite` (via `navLabel`).
- Administration : nouvel onglet « Référentiels » avec textes éditables et sauvegarde `saveAppReferentials`.
- Version : passage de `1.1.2` à `1.1.3` dans `package.json`, `src‑tauri/Cargo.toml`, `src‑tauri/tauri.conf.json`.

---
## [1.1.1] - 2026-12-15

### Ajouté / Modifié (références immuables, import CSV fichier, suppression multiple)

- **Références auto-générées immuables sur les 12 listes FLEET** (`src/lib/references.ts`, `src-tauri/src/references.rs`) : format `<PREFIXE><CODE><SEQUENCE>` (séquence = max existant + 1, repli 0 → première valeur selon le nombre de digits ; préfixe majuscules alphanumériques, défaut `FLEET` ; digits 2–5, défaut 4). Codes : `SV` specs, `CV` compteur, `EV` entretiens, `FR` fournisseurs, `CR` échéances, `ES` équipements de sécurité, `CC` cartes carburant, `CO` consommations, `KM` relevés km, `SN` sinistres, `CF` conflits Outlook, `AG` agents. Le backend fait foi (`apply_reference_rules` sur `fleet_upsert_cmd`/`fleet_import_cmd`) : génération si vide, unicité insensible à la casse, immuabilité en mise à jour (référence différente rejetée ; vide ou identique → référence précédente restaurée), alias synchronisés (`refId` compteur, `referenceAgent` agents). Côté UI, le champ est verrouillé en lecture seule et pré-rempli avec la prochaine valeur en création.
- **Configuration organisation des références** (Administration → Organisation & Identité) : préfixe et nombre de digits configurables avec aperçu en direct ; persistés côté backend dans `appSettings` (document `organization-config`) via `bloc3_list`/`bloc3_upsert`, écriture réservée Admin/Gestionnaire (`require_write("appSettings")`). Le cache local n'est synchronisé qu'après succès backend, et le Workspace resynchronise le cache au démarrage pour éviter les prévisualisations périmées. En mode Entra/Graph, repli mémoire de session Bloc 3 (non durable, aucune liste SharePoint). Correctif associé : `appSettings` devient multi-documents par `id` (`escalation-settings`, `organization-config`) — l'upsert Graph ne remplace plus tout le singleton et les réglages d'escalade sont relus par `id` (repli legacy `rows[0]`).
- **Import CSV par fichier remplaçant l'import presse-papier** (`CsvImportModal.tsx`, `src/lib/csv.ts` ; `PasteImport.tsx` supprimé) : sélection ou glisser-déposer, téléchargement d'un modèle par liste (BOM UTF-8, `;`, en-têtes des champs), détection du délimiteur (`;`, `,`, tabulation ; guillemets et cellules multi-lignes gérés). Si la première ligne est un en-tête correspondant aux colonnes attendues → mapping par nom (réordonnancement et colonnes surnuméraires tolérés, état « en-tête détecté » affiché) ; sinon mapping positionnel sur le schéma. Conversions nombre/montant/booléen/date, sentinelles vides → null, résolution des lookups (immatriculation/référence/libellés), aperçu avant import, génération séquentielle des références vides et détection des doublons ; le backend revalide génération/unicité ligne par ligne. Pour les décimales françaises, préférer le modèle `;` : un CSV à virgules non quotées avec virgules décimales reste intrinsèquement ambigu.
- **Suppression multiple par cases à cocher** (`BulkSelection.tsx`, `BulkDeleteConfirmModal`) : sur les listes FLEET (tableaux génériques, Parc, Compteur) et sur le tableau des utilisateurs (Administration) — case « tout cocher » des lignes visibles avec état indeterminate, lignes sélectionnées surlignées, sélection réinitialisée sur changement de filtres/de liste, barre d'action (compteur, désélection, suppression) et modale de confirmation listant les éléments. Backend `fleet_delete_batch_cmd` : RBAC vérifié une fois, suppressions séquentielles — un échec en cours de lot interrompt et remonte l'erreur, les suppressions déjà effectuées restent acquises (pas d'atomicité multi-store). Côté utilisateurs : compte connecté jamais sélectionnable, garde « dernier administrateur actif » conservée (UI + Rust), et en cas d'échec partiel la liste est rechargée avec l'erreur affichée.
- **Validation assouplie du Compteur** : seul `service` reste requis dans le schéma ; `service` et `budget` deviennent des champs libres avec suggestions (`datalist`, anciennes valeurs proposées) et `budget` vaut « Budget général » par défaut lorsqu'il est vide. Les règles des autres entités sont inchangées hors génération de référence.
- **Version portée à 1.1.1** : `package.json` (+ champs racine de `package-lock.json`), `src-tauri/Cargo.toml` (+ `Cargo.lock`), `src-tauri/tauri.conf.json`, repli de version de `src/lib/updater.ts` et son test. Le `1.1.0` résiduel de `package-lock.json` est la dépendance légitime `@isaacs/nonrecursive-glob-match`.

### Tests
- Portes vertes : `cargo test` (33 tests, dont 4 `references`), `cargo clippy --all-targets -- -D warnings`, `npm run typecheck`, `npm run lint`, `npm test` (47 tests Vitest, dont la nouvelle suite `csv.test.ts`).

## [1.1.0] - 2026-12-15

### Modifié (Alignement complet des versions + documentation pour v1.1.0)

- **Synchronisation stricte SemVer `1.1.0`** : `"version": "1.1.0"` dans `package.json` (et les deux champs racine de `package-lock.json`) ; `version = "1.1.0"` dans `src-tauri/Cargo.toml` (`Cargo.lock` régénéré par `cargo check`) ; `"version": "1.1.0"` dans `src-tauri/tauri.conf.json`. Aucune version en dur obsolète (`0.3.9`, `1.0.2`, `1.0.3`…) ne subsiste dans la barre d'état basse ni dans l'écran À propos / Mises à jour.
- **Version affichée dynamiquement** (`src/lib/updater.ts`) : l'ancienne constante `APP_VERSION = "1.0.2"` est remplacée par `useAppVersion()` / `loadAppVersion()` — `getVersion()` (`@tauri-apps/api/app`) résout la version du bundle Tauri, avec repli sur la version de `package.json` importée au build (`resolveJsonModule` activé dans `tsconfig.json`) hors Tauri. Consommateurs migrés : barre d'état basse et bouton « Vérifier les mises à jour » (`src/App.tsx`), panneau Administration → À propos & Mises à jour (`src/components/Administration.tsx`), modale de mise à jour (`src/components/UpdateModal.tsx`). L'exemple `1.0.3` de `helpTopics.autoUpdate` (FR/EN) devient neutre (« Nouvelle version publiée sur GitHub Releases »).
- **Chaîne Auto-Updater & GitHub Actions vérifiée** : `bundle.createUpdaterArtifacts: true` actif ; `plugins.updater.endpoints` = `https://github.com/miplo/NexusFleet/releases/latest/download/latest.json` et `pubkey` Minisign existante préservée (non écrasée). `.github/workflows/release.yml` (tags `v*`) utilise `tauri-apps/tauri-action@v0` avec l'ajout explicite de **`includeUpdaterJson: true`**, `releaseDraft: false`, `prerelease: false`, et transmet `GITHUB_TOKEN`, `TAURI_SIGNING_PRIVATE_KEY` et `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.
- **Récapitulatif des évolutions depuis v1.0.0** : aides contextuelles « ? » avec modales pédagogiques sur tous les termes métiers/techniques (v1.0.1, 34 sujets FR/EN) ; auto-updater signé via GitHub Releases avec sauvegarde préalable `.bak` du coffre chiffré (v1.0.2) ; assouplissement complet du parseur d'import TSV SharePoint pour les entretiens/contrôles/lookups (cellules vides tolérées, dates ISO/FR, alias de choix, lookups par immatriculation/référence/libellé) ; alignement SemVer `1.1.0`. Documentation : README (section « Notes de version — v1.1.0 », bandeau de version), CDC §5.6, cette entrée de changelog.

### Tests
- `npm run typecheck`, `npm run lint`, `cargo check --manifest-path src-tauri/Cargo.toml`, `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings` et `cargo test --manifest-path src-tauri/Cargo.toml` au vert ; `npm test` (Vitest) également vert.

## [1.0.2] - 2026-12-15

### Ajouté (Auto-updater signé Minisign + sauvegarde pré-mise à jour du coffre local)

- **Auto-updater Tauri v2 signé** (`tauri-plugin-updater` 2 + `@tauri-apps/plugin-updater`, `tauri-plugin-process` pour le redémarrage propre) : `bundle.createUpdaterArtifacts: true`, endpoint GitHub Releases `https://github.com/miplo/NexusFleet/releases/latest/download/latest.json`, permission `updater:default` (+ `process:allow-restart`) dans `src-tauri/capabilities/default.json`, clé publique Minisign à renseigner dans `tauri.conf.json` (`plugins.updater.pubkey`, placeholder `<VOTRE_CLE_PUBLIQUE_MINISIGN>` documenté au README).
- **Sauvegarde automatique préalable du coffre** (`backup_vault_before_update(mode)`, Rust `store.rs`/`lib.rs`) : en mode **Local**, copie atomique du coffre `.nxdb` vers `<coffre>.nxdb.pre-update.bak` (fichier temporaire + `fsync` + renommage, store fermé au préalable, `-wal`/`-shm` exclus) ; en mode **PostgreSQL/Microsoft 365**, statut propre sans blocage (`backupPath: null`). Un échec de sauvegarde abandonne l'installation.
- **UI mises à jour** (`src/lib/updater.ts`, `src/components/UpdateModal.tsx`, `src/App.tsx`, onglet Administration → À propos & Mises à jour) : vérification **silencieuse au démarrage** (`check()` dans un `try/catch` non bloquant), bouton « Vérifier les mises à jour » avec version installée (`v1.0.2`), pastille **« Mise à jour vX.Y.Z disponible »** en barre supérieure ouvrant une modale floutée (`backdrop-blur-md`) avec version + notes de version GitHub, barre de progression temps réel (`chunkLength`/`contentLength`), sauvegarde avant `downloadAndInstall()`, puis redémarrage.
- **Release signée GitHub Actions** (`.github/workflows/release.yml`, tags `v*`) : `tauri-apps/tauri-action@v0` sur `windows-latest` avec les secrets `TAURI_SIGNING_PRIVATE_KEY` / `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`, publication de l'installeur `-setup.exe`, de l'archive `.sig` et du manifeste `latest.json`.
- **Documentation** : README § *Mises à jour automatiques & Signature* (génération de la clé Minisign, secrets GitHub), CDC §5.6, i18n FR/EN (`updater.*`, `admin.tabAbout`, `helpTopics.autoUpdate`) ; version portée de 1.0.1 à **1.0.2** (`package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`, pied de page `App.tsx`, README).

### Tests
- `npm run typecheck`, `npm run lint`, `cargo check --manifest-path src-tauri/Cargo.toml`, `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings` et `cargo test --manifest-path src-tauri/Cargo.toml` (dont 2 nouveaux tests `store::pre_update_backup_*` : copie atomique du coffre + statuts distants sans blocage) au vert.

## [1.0.1] - 2026-12-15

### Ajouté (Aide contextuelle « ? » généralisée — info-bulles pédagogiques sur tous les écrans)

- **Bouton d'aide « ? »** (`src/components/InfoHelpButton.tsx`) : pastille ronde discrète placée à côté des titres, libellés, en-têtes de colonnes et réglages ; le clic (bloqué en propagation, sans effet sur le tri, la soumission ni l'ouverture d'un parent) ouvre une petite modale pédagogique centrée à fond flouté (`backdrop-blur-sm`), fermable au clic extérieur, via « Fermer »/✕ ou Échap (interceptée en capture : elle ne ferme que l'aide, jamais la modale parente) ; titre, explication et exemple concret viennent de `helpTopics.<helpKey>` des locales FR/EN — jamais de texte en dur, la langue suit celle de l'application.
- **34 sujets documentés** (`availability`, `tco`, `compliance`, `consumptionKpi`, `specsVsCompteur`, `genre`, `vehicleType`, `energy`, `certificationCode`, `vin`, `revisionPeriodicity`, `acquisitionMode`, `vehicleStatus`, `valueHt`, `downtime`, `warranty`, `quoteVsActual`, `supplier`, `controlTypes`, `safetyEquipment`, `consumption`, `kmReading`, `claim`, `outlookConflicts`, `outlookAgenda`, `obdTelemetry`, `cnilOptOut`, `antiTheft`, `lomRenewal`, `escalationSteps`, `rbacRoles`, `storageModes`, `mailSettings`, `dryRun`) : fond métier/réglementaire (genre/certification sur la carte grise, périodicité de révision, TCO, coûts devis HT vs réel TTC, paliers d'escalade, quotas LOM, verrouillage CNIL, journal d'audit) + exemple concret chiffré par sujet, en FR et EN.
- **Déploiement exhaustif** : `SortableColumnHeader` (nouvelle prop `helpKey`, clic sans effet sur le tri) et `CrudForm`+`schemas.ts` (prop `helpKey` par champ : specs VIN/énergie/genre/périodicité/OBD/CNIL/agenda Outlook, entretiens devis/garantie/immobilisation/prestataire, échéances types de contrôle, relevés km, carburant, sinistres, équipements de sécurité, conflits Outlook, fournisseurs) couvrent toutes les modales et tableaux génériques ; boutons posés aussi sur le Tableau de bord et les cartes KPI (`KpiCharts`), le Parc et sa colonne conformité, le Compteur, la fiche détail véhicule, la vue LOM vétusté, la télémétrie OBD et l'onglet Sécurité OBD (anti-vol/exception CNIL), Alertes & Escalade (paliers, types de contrôle, simulation dry-run, routage mail), Administration et le panneau d'escalade (rôles RBAC, réglages SMTP/Graph, dry-run), les en-têtes d'onglets du Workspace, et les trois écrans de connexion (modes de stockage Local/PostgreSQL/Entra ID).
- Version portée de 1.0.0 à **1.0.1** (`package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`, pied de page `App.tsx`, README) — uniquement additif, aucun comportement existant modifié.

## [1.0.0] - 2026-12-15

### Ajouté (Bloc 3 Final — alertes graduées J-60→Jour J, escalade e-mail hiérarchique, anti-vol OBD & verrouillage CNIL)

- **Moteur d'alertes réglementaires graduées** (`src-tauri/src/alerts_engine.rs`) : échéances CT/Mines/VGP, entretien, antipollution, rappel airbag et révision (km et/ou date, sur `specs.period_rev_km`/`period_rev_mois` — km courant = dernier `RELEVÉS KM`, base date = acquisition sinon 1ʳᵉ mise en circulation), extincteur et trousse de secours. Paliers **J-60 (60 j / 3 000 km), J-30 (30 j / 1 500 km), J-15 (15 j / 750 km), J-7 (7 j / 300 km), Jour J (≤ 0 — interdiction de circuler)** ; un RDV garage à venir sur l'échéance empêche l'escalade J-15 ; les véhicules `Vendu` sont exclus, une seule alerte (palier le plus sévère) par véhicule, dédupliquée par `dedup_key` contre l'historique persisté. Statuts `active` / `escalated` / `acknowledged` (acquittement avec justification).
- **Escalade hiérarchique par e-mail** (`src-tauri/src/notifier.rs` + panneau `EscalationSettingsPanel`, Administration → Organisation) : Gestionnaire (J-60/J-30) → Gestionnaire+DST (J-15/J-7) → Gestionnaire+DST+DGS (Jour J, mise en demeure d'immobiliser), astreinte/sécurité pour l'anti-vol OBD. Fournisseurs : SMTP (clair / STARTTLS / TLS implicite sur le même socket, AUTH LOGIN, réponses multilignes, dot-stuffing), **Microsoft Graph `Mail.Send`** via le jeton Entra, ou **dry-run** (aperçu + lien `mailto:`) ; mot de passe SMTP uniquement dans le Gestionnaire d'identifiants Windows (`keyring`), jamais persisté ni renvoyé au frontend. Interrupteur « Notifications bureau » branché sur les toasts critiques du Workspace.
- **Sécurité anti-vol OBD + conformité CNIL stricte** (`src-tauri/src/obd_security.rs`, onglet Sécurité OBD de Télémétrie) : débranchement boîtier hors intervention garage, perte de signal ≥ 24 h, mouvement nocturne/week-end/jours fériés (jours fériés FR fixes + Pâques calculée) ou hors heures de service, baisse brutale de carburant ≥ 20 % à l'arrêt → alerte `anti_vol_obd`. **Verrouillage GPS CNIL** : lecture GPS bloquée quand la géoloc est désactivée ou hors heures de service, sauf **exception tracée** (date, véhicule étiqueté, acteur, motif) au **journal CNIL** (`cnil_audit_log`). Simulation d'événements OBD de bout en bout depuis l'UI. Pas de permission Tauri `notification` : les « notifications bureau » restent des toasts in-app.
- **Persistance unifiée** (`bloc3_list` / `bloc3_upsert` sur le trait `FleetDataStore`) : SQLite dédié (`alert_history`, `cnil_audit_log`, `app_settings` + miroir `fleet_items`) et payload JSONB PostgreSQL générique par `list_key` ; en mode Entra/Graph, **repli mémoire de session** (le cache alimente les cycles de la session, aucune liste SharePoint pour les clés Bloc 3) — `FLEET_LISTS` (12 listes) inchangé.
- **RBAC double face** : écritures (cycle, acquittement, réglages, simulations, exception GPS) réservées Admin/Gestionnaire de flotte, vérifiées côté Rust (`resolve_role` + `require_write` sur la clé `alertHistory`, identité relue depuis la session) et mirrored en TS (`roleCanWrite` / `bloc3CanWrite`) ; Organization reste Admin-only dans l'UI (comportement hérité, panneau d'escalade monté sous le garde-fou existant).
- **UI affinées** : vue **Alertes & Escalade** (`nav.alertes`, rubrique Opérations) — filtres, tri par chevrons (`levelRank`), badges de palier, **Lancer le cycle**, modale Simuler les e-mails (`mailto:`), acquittement motivé ; intégration **centre de notifications** (kind `alert`, toast bureau J-7/Jour J/OBD dédupliqué, gated by `notificationsEnabled`) ; i18n FR/EN complet (`alerts.*`, `escalation.*`, `obdsec.*`, `nav.alertes`, `notifications.kind.alert`).
- Version portée de 0.4.3 à **1.0.0** (`package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`, pied de page `App.tsx`, README, CDC §2.1/§2.3/§3 Bloc 3).

### Tests
- `npm run typecheck`, `npm run lint`, `npm test` (28 tests Vitest, 5 suites), `cargo check`, `cargo clippy --all-targets -- -D warnings` et `cargo test` (**27 tests** Rust : paliers/routing/exclusion vendus/dédup/RDV J-15/km dépassés, SMTP/Graph/dry-run, jours fériés CNIL/OBD) au vert.

## [0.4.3] - 2026-12-15

### Corrigé (Perte de focus à la frappe dans les modales de formulaire)

- **Perte de focus à chaque frappe dans « + Nouvel utilisateur » (et toutes les modales) supprimée** (`src/components/ModalDialog.tsx`, `src/components/Administration.tsx`) : cause racine — l'effet d'auto-focus de `ModalDialog` dépendait de `[onClose]`, alors que tous les appelants passent un `onClose` inline (nouvelle identité à chaque rendu) ; chaque frappe relançait l'effet, dont le `querySelector("input,select,textarea,button")` désignait le bouton **✕** de l'en-tête (premier élément du DOM) et volait le focus au champ en cours de saisie. Correctif : `onClose` lu via un ref toujours à jour (l'écouteur Échap est abonné une seule fois au montage, jamais relancé) et auto-focus **uniquement au montage**, sur le premier champ du **corps** de la modale (`input/select/textarea` non désactivés, hors boutons) — à défaut, focus sur le conteneur (`tabIndex={-1}`) ; plus aucun focus forcé sur ✕ ni à chaque frappe. La correction s'applique d'un coup à **toutes** les modales construites sur `ModalDialog` : Administration (Nouvel utilisateur, Modifier, Réinitialiser le mot de passe, suppression), CRUD (`+ AJOUT VÉHICULE`/`+ AJOUT COMPTEUR`/`+ AJOUT ENTRETIEN`/… via `VehicleSpecsModal`, `CompteurModal`, `CrudTable`, `Workspace`), import presse-papier (`PasteImport`), aide « ? » (`ReadmeModal`) et confirmations de suppression (`DeleteConfirmModal`).
- **Champs utilisateur extraits au niveau racine du module** (`src/components/Administration.tsx`) : la fabrique de JSX `userFields` définie dans le composant est remplacée par le composant `UserFields` déclaré au niveau module (identité stable, aucun remontage à la frappe), avec `selfLocked` (rôle/statut verrouillés pour soi-même, inchangé) et `withPassword` (champ mot de passe uniquement en création, comme avant) ; les `onClose` des quatre modales Administration sont stabilisés en `useCallback` (`closeCreate`/`closeEdit`/`closePassword`/`closeDelete`) en complément du ref interne de `ModalDialog`. Vérifications globales : aucun autre composant de modale/champ n'est défini dans un parent, aucune prop `key` dynamique (`Math.random`/`JSON.stringify`/valeur saisie) sur les modales et leurs champs, les seuls `key` des formulaires sont stables (champs, options, lignes). Saisie continue (plusieurs caractères sans recliquer) validée sur tous les champs (Nom affiché, Identifiant / Email, Rôle, Statut, Email, Mot de passe) des modales Administration et sur les formulaires `CrudForm` de toutes les listes CRUD.
- **Test de non-régression de focus** (`src/components/ModalDialog.test.tsx`) : rend un parent passant un `onClose` inline neuf à chaque frappe et vérifie que le focus reste sur l'`<input>` pendant une saisie continue de plusieurs caractères (« a » → « ab » → « abc »), que l'auto-focus initial vise le premier champ du corps (jamais ✕), et qu'Échap appelle toujours le `onClose` courant (ref). Environnement Vitest passé à **jsdom** (`vitest.config.ts`, les suites `src/lib/` y tournent à l'identique) avec `jsdom` installé en `--no-save` (aucune dépendance ajoutée au `package.json`, `package-lock.json` inchangé).
- Version portée de 0.4.2 à 0.4.3 (`package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`, pied de page, README, CDC §2.1/§5.4).

### Tests
- `npm run typecheck`, `npm run lint`, `npm test` (28 tests Vitest, 5 suites — dont 2 nouveaux tests de focus `ModalDialog`) et `cargo check --manifest-path src-tauri/Cargo.toml` au vert.

## [0.4.2] - 2026-12-15

### Ajouté (Menu latéral repliable + Organisation dans Administration + bouton « Quitter ✕ »)

- **Menu latéral gauche repliable vers la gauche** (`src/components/Workspace.tsx`) : bouton discret en tête de la colonne latérale (`#62a6a7`), chevron `‹` quand le menu est ouvert et `›` quand il est replié, infobulle **« Replier le menu » / « Déplier le menu »** (`sidebar.collapse` / `sidebar.expand`, `aria-expanded`), état mémorisé dans `localStorage` (`nexus-fleet-sidebar-collapsed`). En mode **replié** (`w-16`, `transition-all duration-200`) : titres de rubriques et libellés masqués, **icônes centrées sur fond transparent** avec infobulle (`title`/`aria-label`) indiquant le nom de chaque section au survol — y compris **Administration** et **Profil** en pied de barre ; le badge des conflits Outlook ouverts passe en pastille positionnée sur l'icône. En mode **étendu** (`w-64`) : affichage complet inchangé (icône + libellé, nom connecté sous Profil).
- **« Organisation » intégrée à la page Administration** (`src/components/Administration.tsx`, `src/components/ExtraViews.tsx`) : l'entrée **Organisation** disparaît de la rubrique *Gestion* de la barre latérale ; la fiche organisation (`OrganizationView`, persistée en `localStorage` sous `nexus-fleet-org`, inchangée) devient l'onglet **« Organisation & Identité »** de la page ⚙️ Administration, aux côtés de l'onglet **« Utilisateurs & Droits (RBAC) »** (CRUD utilisateurs inchangé, affiché par défaut) — toute la configuration globale est regroupée au même endroit, visible aux seuls administrateurs. L'ancienne clé de vue `organisation` reste reconnue en rétro-compatibilité et ouvre Administration directement sur l'onglet Organisation.
- **Bouton « Quitter ✕ » en barre supérieure** (`src/App.tsx`) : le bouton **Se déconnecter** disparaît du pied de la barre latérale (qui ne conserve que **Profil**, accessible aussi en mode replié via son icône) ; tout à droite de la barre supérieure figée, **juste après le bouton rond `?`**, un bouton bien visible **« Quitter »** (`auth.quit`) accompagné d'une **croix rouge vive `✕` (`text-red-500`, `#ef4444`)** déconnecte proprement la session active (`handleLogout`) et ramène à l'écran de connexion. Le bouton n'apparaît que lorsque l'utilisateur est connecté.
- **i18n** : nouveaux blocs `auth.quit` (« Quitter » / « Quit ») et `sidebar.collapse` / `sidebar.expand`, plus `admin.tabUsers` / `admin.tabOrganisation` / `admin.tabsLabel` dans `src/locales/fr.json` et `src/locales/en.json` ; la clé `nav.organisation` (entrée sidebar supprimée) est retirée des deux locales.
- Version portée de 0.4.1 à 0.4.2 (`package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`, pied de page, README, CDC §2.1/§2.3/§5.4 — `package-lock.json` inchangé, conformément à la convention des versions précédentes).

### Tests
- `npm run typecheck`, `npm run lint`, `cargo check --manifest-path src-tauri/Cargo.toml`, `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings` et `cargo test --manifest-path src-tauri/Cargo.toml` au vert.

## [Correctif post-0.4.1] - 2026-12-15

### Corrigé (Crash Vite EBUSY au démarrage de `npm run tauri dev`)
- **Fichiers de build Rust exclus du watcher Vite** (`vite.config.ts`) : `server.watch.ignored: ["**/src-tauri/**"]`. Cause racine — Vite surveillait `src-tauri/target/debug/build/.../nexus_fleet_lib.dll` pendant que Cargo la compilait/verrouillait, d'où `Error: EBUSY: resource busy or locked` puis l'arrêt du `beforeDevCommand`. Le frontend seul est surveillé (HMR inchangé), Tauri continue de recompiler le backend via son propre watcher. Vérifié : `npm run typecheck`/`npm run lint` verts et démarrage `npm run dev` validé (port 1420 en écoute, aucun EBUSY).

## [0.4.1] - 2026-12-15

### Corrigé (Stabilité Administration + icônes latérales transparentes + menu latéral fixe + Parc sans doublon)
- **Clignotement de la liste des utilisateurs supprimé** (`src/components/Administration.tsx`, `src/App.tsx`) : cause racine — l'objet `ctx` était recréé à chaque rendu d'`App` et servait de dépendance à `useCallback([ctx])`, relançant `adminListUsers` en boucle (tableau ↔ `loading`). Correctif : `ctx` mémoïsé dans `App` (`useMemo` sur `session`/`mode`/`profile`) et `load` stabilisé sur les **primitives de session uniquement** (`mode`, `profile`, `userId`, `role`, `username`) — chargement à l'ouverture de l'onglet Administration, puis rafraîchissements silencieux après chaque mutation CRUD (création, édition, mot de passe, suppression). Le tableau n'est plus jamais remplacé par l'état `loading` pendant un rafraîchissement : les lignes restent affichées (`refreshing` + `aria-busy`, bouton Actualiser désactivé le temps du refresh).
- **Icônes de la barre latérale gauche sur fond transparent** (`src/components/NavIcons.tsx`, `src/components/Workspace.tsx`) : suppression de tout fond blanc / pastille opaque (`bg-white/95`, champ `badgeClass` retiré) derrière les icônes du menu ; chaque glyphe SVG est désormais dessiné en blanc pur `#ffffff` / pastel très clair (détails en `#62a6a7` en « découpe ») directement sur `bg-transparent`, net et lisible sur le fond `#62a6a7`. Même traitement pour le bouton **Se déconnecter** en pied de sidebar (pastille blanche retirée, flèche SVG blanche).
- **Menu latéral gauche fixe lors du défilement** (shell Flexbox `src/App.tsx` / `src/components/Workspace.tsx`) : conteneur racine `h-screen flex flex-col overflow-hidden`, barre supérieure `shrink-0 z-30` (retrait du `sticky`, devenu inutile), zone principale `flex-1 flex min-h-0 overflow-hidden`, colonne latérale `#62a6a7` `w-64 shrink-0 h-full flex flex-col overflow-y-auto` (bloc Administration / Profil / Se déconnecter ancré en bas via `mt-auto`), zone centrale `<main>` `flex-1 min-w-0 h-full overflow-y-auto` — seule cette zone défile verticalement ; l'écran de connexion défile dans son propre conteneur.
- **KPIs et graphiques doublons retirés du Parc véhicules** (`src/components/VehicleSpecsPage.tsx`) : les 4 cartes KPI (Total véhicules, KM moyens / véhicule, Disponibilité globale, Consommation moyenne) et les 3 graphiques de répartition ne s'affichent plus en tête de la page Parc — ils restent exclusivement sur le **Tableau de bord** (`Dashboard.tsx` + `KpiCharts.tsx` inchangés). La page Parc démarre directement sur son en-tête de section, ses boutons (`+ AJOUT VÉHICULE`, `Importer (coller)`), sa barre de filtres et le tableau triable des **Spécifications véhicule** ; les props `releves`/`consommations`/`echeances` devenues inutiles sont retirées de `VehicleSpecsPage` et de son appel dans `Workspace.tsx`.
- Version portée de 0.4.0 à 0.4.1 (`package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`, pied de page, README, CDC §2.1/§5.4 — `package-lock.json` inchangé).

### Tests
- `npm run typecheck`, `npm run lint`, `cargo check --manifest-path src-tauri/Cargo.toml` au vert (voir § Développement du README).

## [0.4.0] - 2026-12-15

### Ajouté (Icônes SVG colorées + toasts fermables + centre de notifications + page Profil persistée)
- **Icônes SVG colorées de la barre latérale** (`src/components/NavIcons.tsx`) : chaque entrée de navigation (Tableau de bord, Parc, Compteur, Entretiens, Échéances, Carburant, Conflits, Télémétrie, LOM, Agents & Fournisseurs, Organisation, Administration, Profil) porte un glyphe vectoriel à aplats vifs monté sur une pastille arrondie blanche `bg-white/95`, lisible sur le fond `#62a6a7` de la sidebar. Les anciens glyphes texte Unicode (🚗, 🔧, ⛽…) sont remplacés. Le pied de sidebar gagne un bloc **Profil** (avec le nom d'utilisateur connecté) et **Se déconnecter**, sous l'entrée Administration (visible Admin uniquement) ; le bouton « Se déconnecter » n'est plus en barre supérieure.
- **Toasts fermables** (`src/components/ToastBanner.tsx`) : les messages de succès du Workspace passent d'un bandeau statique à un toast avec bouton **×**, auto-fermeture après 6 s mise en pause au survol/focus, et bouton **« Afficher dans le dossier »** (plugin opener `revealItemInDir`, package JS `@tauri-apps/plugin-opener` ajouté) lorsque le message concerne un fichier exporté. Le bandeau d'erreur rouge du Workspace est lui aussi fermable par **×** (`toast.close`).
- **Centre de notifications (cloche)** (`src/components/NotificationCenter.tsx` + `src/lib/notifications.ts`) : cloche ronde en barre supérieure, juste avant « ? », avec badge du nombre de notifications non lues. `buildNotifications()` agrège, à partir des données déjà chargées par le Workspace : **critiques** (couleur véhicule rouge ou statut `Hors Service/Panne`), **échéances à venir** (< 30 j ou < 1 500 km avant révision km, hors doublon critique) et **conflits Outlook à traiter** ; tri critique > à venir > conflit puis date. Les identifiants « lus » sont persistés en `localStorage` (`nexus-fleet-notif-seen-{userId}`), le popover se ferme au clic extérieur/Échap, le bouton **Actualiser** force un rechargement des données, et le clic sur une notification navigue vers la vue concernée (`parc`/`echeances`/`conflits`) via `onNavigateRequest`.
- **Page Profil self-service persistée** (`src/components/ProfilPage.tsx`, commandes Rust `get_my_profile` / `update_my_profile` / `change_my_password`) : chaque utilisateur connecté peut consulter et modifier ses propres informations — nom affiché, prénom, nom, téléphone, service/unité, site, fonction, signature/notes — et changer son mot de passe local. Le modèle `User` gagne 7 champs optionnels (`first_name`, `last_name`, `phone`, `service_unit`, `site`, `job_title`, `signature_notes`) avec migration SQLite idempotente (`PRAGMA table_info` + `ALTER TABLE`) et `ADD COLUMN IF NOT EXISTS` en PostgreSQL. **Sécurité** : l'identité est résolue côté Rust (`resolve_self` par mode/id/username), jamais le rôle/email du payload ; la whitelist `apply_profile_personal` ignore email, username, rôle, statut et mot de passe ; le changement de mot de passe vérifie l'ancien mot de passe et hache le nouveau en Argon2id via `security::verify/hash_password` (test Rust `profile_personal_update_and_password_change`). En mode **Entra SSO**, le profil synthétique est en lecture seule : édition et changement de mot de passe sont refusés et désactivés côté UI.
- **Barre d'état basse** : les badges **Rôle** et **Mode actif** quittent la barre supérieure (qui ne garde que « Bienvenue, … ») et apparaissent à droite de la barre d'état basse (`justify-between`), la version `v0.4.0` et l'état de connexion restant à gauche.
- **i18n** : nouveaux blocs `toast.*`, `notifications.*` (+ `kind.*`) et `profile.*`, plus `nav.profil`, dans `fr.json`/`en.json`.
- Version portée de 0.3.9 à 0.4.0 (`package.json`, `Cargo.toml`, `tauri.conf.json`, pied de page, README, CDC — `package-lock.json` régénéré pour `@tauri-apps/plugin-opener`). Cette version inclut aussi le travail V0.3.9 non commité (thème segmenté, tri chevrons, filtres dynamiques, `vitest.config.ts`).

### Tests
- `npm run typecheck`, `npm run lint` et `npm test` (26 tests Vitest, 4 suites) au vert ; `cargo check` et `cargo clippy --all-targets -- -D warnings` au vert ; `cargo test` au vert, dont le nouveau test `profile_personal_update_and_password_change`.

## [0.3.9] - 2026-12-15

### Ajouté (Thème segmenté Clair/Sombre/Système + tri chevrons + filtres dynamiques sur tous les tableaux)
- **Thème segmenté** (`src/components/ThemeSwitch.tsx`) : le `<select>` de thème est remplacé par une pilule `role="radiogroup"` **☀️ Clair / 🌙 Sombre / 🖥️ Système** (option active détachée en blanc surélevé) dans la barre supérieure figée, visible aussi sur l'écran de connexion ; bascule instantanée via `useTheme`, choix persisté en `localStorage`. Composant aligné sur `LanguageSwitch` (FR/EN).
- **Tri par chevrons partout** (`src/components/Sortable.tsx` — `SortableColumnHeader` : `↕` au repos, `↑`/`↓` en `#62a6a7` sur la colonne active, `aria-sort`, libellés accessibles) avec cycle **ascendant → descendant → ordre par défaut**. Moteur typé `src/lib/tableSort.ts` : nombres localisés FR (« 1 500,50 € », « 1.500 » milliers, « 49.5 »), dates ISO et `JJ/MM/AAAA` chronologiques, booléens, chaînes naturelles (`localeCompare` numérique : références `…0001`…`…0038`), vides en fin de tri croissant, tri stable. Intégré à `CrudTable` (8 premières colonnes, tri sur libellés résolus pour les lookups), **Parc** (dont Valeur HT numérique et État par rang couleur), **Compteur**, **Administration** (rôle/statut sur libellés traduits), **LOM**, explorateur de données et aperçu d'import presse-papier.
- **Filtres dynamiques enrichis**, alimentés par les valeurs réellement présentes (enums du modèle fusionnés aux valeurs du terrain) : recherche sur les libellés résolus, filtres par liste (entretiens : type + prestataire ; échéances : type de contrôle + état dérivé de `dateCont` — dépassée / ≤ 30 j / OK / aucune — + prestataire ; relevés, consommations, cartes, sinistres, équipements, conflits, agents, fournisseurs, compteur ; Parc : catégorie/énergie/type/statut/marque ; Compteur : site/service/budget/disponibilité), bouton **Réinitialiser** et compteur « X enregistrements affichés sur Y ».
- **i18n** : nouveaux blocs `sort.*` et `filters.*` (réinitialisation, compteurs, libellés des filtres) dans `fr.json`/`en.json` ; `theme.*` réutilisé tel quel.
- Version portée de 0.3.8 à 0.3.9 (`package.json`, `Cargo.toml`, `tauri.conf.json`, pied de page, README, CDC §2.1/§5.4 — `package-lock.json` inchangé comme aux versions précédentes). Aucune modification du modèle de données ni du backend Rust métier.

### Tests
- Vitest : **26 tests verts (4 suites)**, dont 7 nouveaux pour `tableSort` (cycle de tri, montants FR numériques, chronologie ISO/FR, références naturelles, stabilité asc/desc/null, état d'échéance, options de filtres). Nouvelle configuration dédiée `vitest.config.ts` (pool `vmThreads` : sous Node 26, les pools IPC `forks`/`threads` perdaient les suites collectées — « No test suite found » y compris sur une sonde minimale) et script `npm test`.
- `npm run typecheck`, `npm run lint`, `cargo check`, `cargo clippy --all-targets -- -D warnings`, `cargo test` (13 tests Rust) au vert.

## [0.3.8] - 2026-12-15

### Corrigé / Ajouté (Tolérance cellules vides « ; » + enums Voiture/GNR/Aucune + colonnes finales ignorées)
- **Cellules vides SharePoint** (`src/lib/tsv.ts`) : nouvelle garde `isEmptyCell()` appliquée dans `convertField` avant toute validation (date, nombre, booléen, choix, lookup) et dans `parseFrDate`/`parseFrNumber`/`parseFrBool` — toute cellule ne contenant que `;`, `-`, `—`, `null`, `undefined`, `N/A` ou des espaces vaut vide (`null`, champ omis). Une date vide (`;`) ne déclenche plus « date illisible « ; » ».
- **Enums `SpecsVehicule` complétés** (Rust `models.rs` + TS `fleet.ts` + `schemas.ts`, donc formulaires `CrudForm` et import) : `Energie` += `GNR`, `Aucune`, `Autre` (remplace `Autre (GPL…)`) ; `TypeVehicule` += `Voiture` en tête de liste, et correction `Comptacteur/rouleau` → `Compacteur/rouleau`. Rétrocompatibilité : alias serde Rust + alias TSV normalisent les anciens libellés stockés/importés (`Autre (GPL…)` → `Autre`, `Comptacteur/rouleau` → `Compacteur/rouleau`) ; macro `choice_enum!` étendue au 3e élément optionnel d'alias.
- **Colonnes finales hors périmètre ignorées** : périmètre positionnel (sans en-tête) limité à #20 pour `specs` (`GRID_COLUMN_LIMITS`/`gridColumnLimit`) — toute colonne au-delà est mappée par défaut sur « — Ignorer cette colonne — » (`import.ignoreColumn` FR/EN) afin qu'une valeur texte en fin de ligne ne bloque jamais un champ numérique. Mapping manuel et mapping explicite par en-tête inchangés (#21 `periodRevMois` reste sélectionnable avec en-tête).
- **i18n** : `import.hint` précisé (cellules vides + colonnes hors périmètre) et nouvelle clé `import.ignoreColumn` dans `fr.json`/`en.json`.
- Version portée de 0.3.7 à 0.3.8 (`package.json`, `Cargo.toml`, `tauri.conf.json`, pied de page, README, CDC §5.2 — `package-lock.json` inchangé comme aux versions précédentes).

### Tests
- Vitest : 2 tests V0.3.8 ajoutés (cellules vides « ; »/« - »/« N/A »/« null » sans erreur + périmètre #20 ; enums + alias legacy) et test positionnel V0.3.7 adapté (#21 ignoré sans en-tête, mappable avec en-tête) ; test Rust `fleet_serialization` étendu (from_choice + relecture serde des alias legacy).

## [0.3.7] - 2026-12-15

### Ajouté / Corrigé (Référence obligatoire + import TSV aligné grille SharePoint)
- **Colonne `RÉFÉRENCE` obligatoire** sur Spécifications véhicule : premier champ de la modale, première colonne du tableau Parc, incluse dans la recherche ; `requiredFields: ["reference", "immat"]` imposés à l'import comme au formulaire (`CrudForm`). Modèle Rust `SpecsVehicule.reference` avec `#[serde(default)]` (rétrocompatible), type TS `reference: string`, migration SQLite idempotente (`PRAGMA table_info` + `ALTER TABLE`) pour les coffres existants, mapping Graph Lists `("Reference", "reference")`, PostgreSQL : payload JSONB `fleet_items` + schéma `specs.reference TEXT` (`ADD COLUMN IF NOT EXISTS`).
- **Import presse-papier aligné sur l'ordre grille SharePoint #1–#21** (CDC §5.2) : `commentaire` (#15) avant `statut` (#16), extensions OBD/CNIL après #21 ; le mapping positionnel sans en-tête suit exactement cet ordre.
- **Robustesse TSV** : cellules quotées multi-lignes (RFC 4180) conservées ; `<br>`/`<br/>` → saut de ligne dans les textes (commentaire) ; dates `JJ/MM/AAAA`, `AAAA-MM-JJ` et ISO complet (`2006-09-21T22:00:00Z` → `2006-09-21` pour les champs `date` jour) ; alias de choix SharePoint `HS / Panne` → `Hors Service/Panne`, `Aucune` → `Autre` ; détection d'en-tête durcie (repères stricts — aucune confusion avec une ligne de données commençant par Référence/Titre/Immat.).
- **Compteur** : le sélecteur Véhicule affiche « Référence — Titre (Immat.) », résolution des lookups d'import par référence ajoutée, libellé de suppression Parc aligné.
- **Import** : l'échec backend s'affiche en alerte rouge détaillée (« Échec de l'import : … ») au lieu d'un message neutre.
- Version portée de 0.3.6 à 0.3.7 (`package.json`, `Cargo.toml`, `tauri.conf.json`, pied de page, README, CDC §5.2).

### Tests
- Vitest au vert, dont 2 tests V0.3.7 (ordre grille #1–#21 sans en-tête, en-tête SharePoint + alias/`<br>`/dates ISO) ; `npm run typecheck`, `npm run lint`, `cargo check`, `cargo clippy --all-targets -- -D warnings`, `cargo test` au vert.


## [0.3.6] - 2026-12-14

### Corrigé / Ajouté (Switch FR/EN + séparation stricte Parc / Compteur)
- **Switch de langue `FR | EN`** : le `<select>` de langue est remplacé par un interrupteur segmenté/pilule compacte (`LanguageSwitch`, état actif contrasté) dans la barre supérieure figée (entre « Se déconnecter » et « Thème ») et sur l'écran de connexion ; bascule instantanée via `i18n.changeLanguage` (`setLanguage`), choix sauvegardé dans `localStorage` (`nexus-fleet-lang`).
- **Règle « 1 domaine = 1 page = 1 tableau = 1 modale »** : suppression de l'affichage empilé COMPTEUR + SPECS sur la page Parc et de l'ancienne fiche véhicule unifiée (`VehicleModal`) qui fusionnait les deux domaines. Chaque bouton `+ AJOUT …` n'ouvre désormais que le formulaire de son domaine.
- **Page « Parc véhicules »** : KPIs (4 cartes) + 3 graphiques + filtres/recherche + tableau unique **Spécifications véhicule** (Actions Modifier/Supprimer avec confirmation), boutons `+ AJOUT VÉHICULE` (`#62a6a7`) et `Importer (coller)` uniquement ; modale dédiée Spécifications (titre/ID, catégorie, marque, version, énergie, genre, type, immatriculation, mise en circulation, dimensions pneus, N° série, code certificat immat., valeur HT, statut, date/mode acquisition, agenda Outlook, périodicités révision km/mois, commentaire, CNIL/OBD) — aucun champ compteur.
- **Nouvelle page « Compteur véhicules »** (menu *Gestion de flotte*, juste sous Parc) : recherche + tableau unique Compteurs (Réf. ID, Véhicule (Spécifications), Site, Parking, Assurance, Photo, Disponible, Service, Budget, Actions), boutons `+ AJOUT COMPTEUR` et `Importer (coller)` uniquement ; modale dédiée Compteur (sélecteur Véhicule vers les Spécifications enregistrées) — aucun champ specs.
- **Renommage** `SPECS VÉHICULES` → **`SPÉCIFICATIONS VÉHICULE`** partout (UI, `LIST_DEFS`, `FLEET_LISTS` Rust, CDC, README, locales) ; alias legacy `SPECS VÉHICULES` conservé dans la découverte Graph Lists pour les listes SharePoint existantes. Clés i18n `add.specs`/`add.compteur` inversées (`+ AJOUT VÉHICULE` / `+ AJOUT COMPTEUR`), `fleet.specsTitle`/`specsHint`/`compteurTitle`, `nav.compteur` FR+EN.
- Version portée de 0.3.5 à 0.3.6 (`package.json`, `Cargo.toml`, `tauri.conf.json`, pied de page, README, CDC §5).

### Tests
- `npm run typecheck`, `npm run lint`, `cargo check`, `cargo clippy --all-targets -- -D warnings`, `cargo test` et Vitest au vert.

## [0.3.5] - 2026-12-14

### Corrigé / Ajouté (Suppression du bandeau RBAC permanent + vraie page Administration)
- **Bandeau permanent supprimé** : le bloc « Administration des utilisateurs (RBAC) » qui s'affichait en permanence tout en haut de la zone centrale (au-dessus de toutes les vues) est intégralement retiré de `App.tsx`. Aucune vue métier ne l'affiche plus ; l'ancien composant `AdminUsers` est supprimé.
- **Entrée « Administration » dédiée** : tout en bas de la colonne latérale gauche (`#62a6a7`, `mt-auto`, filet discret `border-t border-white/25`), l'entrée **⚙️ Administration** n'est visible que pour un utilisateur connecté de rôle `Admin` (`roles.admin` / `Role::Admin`). Elle a été retirée de la section « Gestion » du menu principal.
- **Page Administration complète (CRUD utilisateurs)** : barre d'actions avec bouton primaire `+ Nouvel utilisateur` (accent `#62a6a7`, modale floutée `backdrop-blur-md`), champ de recherche/filtre par rôle et par statut, tableau complet (`Nom affiché`, `Identifiant / Email`, `Rôle` en badge traduit Administrateur/Gestionnaire de flotte/Direction/Agent terrain, `Statut` Actif/Désactivé) et colonne Actions par ligne : **Modifier** (modale floutée pré-remplie, auto-déclassement et auto-désactivation interdits), **🔑 Mot de passe** (réinitialisation, hachage Argon2id côté Rust), **Supprimer** (modale de confirmation explicite floutée, suppression définitive et irréversible, interdite sur le compte connecté et sur le dernier administrateur actif).
- **Backend Rust durci** : `FleetDataStore` étendu (`update_user`, `reset_user_password`, `delete_user`, variantes async `*_admin`) avec garde-fous centralisés (`require_admin`, `validate_admin_user_change` : acteur Admin actif relu en BDD, auto-suppression/auto-déclassement/auto-désactivation interdits, protection du dernier administrateur actif). Implémenté en SQLite AES-256-GCM (`local_store.rs`, snapshot chiffré) et PostgreSQL TLS (`postgres_store.rs`, table `users` créée automatiquement) ; stubs explicites en mode Entra (SSO). Commandes IPC `admin_list_users`, `admin_create_user`, `admin_update_user`, `admin_reset_user_password`, `admin_delete_user` vérifiant strictement `Role::Admin` côté Rust.
- **Tests** : nouveau test unitaire Rust `update_and_delete_user_protects_last_admin` (mise à jour, réinitialisation refusée à un non-admin, protection du dernier administrateur actif, suppression) — 12 tests Rust au vert.
- Version portée de 0.3.4 à 0.3.5 (`package.json`, `Cargo.toml`, `tauri.conf.json`, pied de page de l'application, README, CDC §2.3).

### Tests
- `npm run typecheck`, `npm run lint`, `cargo check`, `cargo clippy --all-targets -- -D warnings`, `cargo test` (12 tests) et Vitest (15 tests) au vert.


## [0.3.4] - 2026-12-14

### Corrigé (Rôles propres, CRUD Administrateur débloqué, doublon Carburant, retrait intégral de l'ancienne dénomination)
- **Libellés de rôles propres partout** : la barre supérieure (et l'administration RBAC) traduisent désormais le rôle via i18n après normalisation (`normalizeRole` TS / `Role::from_str` Rust tolérant : formes canoniques, camelCase sérialisé, clés i18n brutes, libellés FR) → « Administrateur », « Gestionnaire de flotte », « Direction », « Agent terrain » au lieu de la clé brute.
- **CRUD intégral Admin/FleetManager** : cause racine — l'enum Rust `Role` sérialisait en camelCase (`admin`) alors que le TS attendait `Admin`, ce qui grisaient les boutons et faisait échouer les écritures. `roleCanWrite` (TS) et `require_write` (Rust) donnent désormais à `Admin` et `FleetManager` tous les droits d'écriture sur toutes les listes ; tous les boutons « + AJOUT … », « Modifier » et « Supprimer » (modale de confirmation irréversible) sont actifs (accent `#62a6a7`, curseur `pointer`) et ouvrent les modales floutées (`backdrop-blur-md`).
- **Tableau doublon supprimé** : l'écran « Carburant & relevés » ne rend plus le tableau récapitulatif des consommations au-dessus des onglets ; il affiche uniquement la barre d'onglets pilules puis le tableau unique de l'onglet actif (filtres, « + AJOUT … », « Importer (coller) », actions par ligne). Composant `FuelView` retiré.
- **Retrait intégral de l'ancienne dénomination** des listes (suffixe de 3 lettres, toutes casses) sur tout le dépôt : identifiants TS/Rust (`FleetListKey`, structs sans suffixe), commandes IPC `fleet_list` / `fleet_upsert` / `fleet_delete` / `fleet_sync_status`, table miroir `fleet_items`, titres de listes UI (`COMPTEUR VÉHICULES`, `CONSOMMATIONS CARBURANT`, `ÉQUIPEMENTS SÉCURITÉ VÉHICULES`, …), tests et documentation. Aucune occurrence ne subsiste dans les fichiers suivis (hors faux positif d'un hash base64 dans `package-lock.json`). En mode Entra ID, `graph_lists_store.rs` fait correspondre les listes SharePoint par comparaison souple du titre de base (`starts_with` insensible à la casse + retrait d'un éventuel suffixe final de 3 lettres), compatible avec les listes existantes sans aucun titre codé en dur avec l'ancien suffixe.
- Version portée de 0.3.3 à 0.3.4 (`package.json`, `Cargo.toml`, `tauri.conf.json`, pied de page de l'application, README).

### Tests
- `npm run typecheck`, `npm run lint`, `cargo check`, `cargo clippy --all-targets -- -D warnings`, `cargo test` et suite Vitest au vert (voir § Développement du README).

## [0.3.3] - 2026-12-14

### Ajouté (Boutons « + AJOUT … » + édition/suppression en modales floutées sur chaque écran FLEET)
- **Boutons primaires « + AJOUT … » visibles partout** (couleur `#62a6a7`, texte blanc, gras — `btnAdd`) à côté de « Importer (coller) » **et juste sous chaque tableau FLEET**, sur chaque écran : Parc (« + AJOUT VÉHICULE », « + AJOUT SPÉCIFICATION »), Entretiens (« + AJOUT ENTRETIEN », « + AJOUT FOURNISSEUR »), Échéances & équipements (« + AJOUT CONTRÔLE », « + AJOUT ÉQUIPEMENT SÉCURITÉ »), Carburant & relevés (« + AJOUT RELEVÉ KM », « + AJOUT CARTE CARBURANT », « + AJOUT CONSOMMATION »), Conflits Outlook (« + AJOUT CONFLIT OUTLOOK »), Sinistres (« + AJOUT SINISTRE »), Agents & Fournisseurs (« + AJOUT AGENT », « + AJOUT FOURNISSEUR »). Les boutons restent visibles (désactivés si le rôle n'a pas le droit d'écriture, rejet RBAC côté Rust). Les modales floutées (`fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-md`) contiennent tous les champs CDC de l'entité ; l'enregistrement appelle `fleet_upsert_cmd` → `FleetDataStore::fleet_upsert`, ferme la modale, affiche « Enregistré ✓ » et recharge immédiatement tableaux, KPIs et graphiques. La fiche véhicule unifiée est présentée en **sections empilées SPECS + COMPTEUR** (création conjointe liée, tous les champs visibles).
- **Colonne « Actions » à droite de chaque tableau FLEET** (dont le parc unifié et le tableau des consommations) avec **✏️ Modifier** (modale floutée pré-remplie via `fleet_upsert`) et **🗑 Supprimer** ouvrant une **modale de confirmation floutée** (`DeleteConfirmModal`) rappelant le libellé de l'élément et précisant que la suppression est définitive et irréversible (« Annuler » / « Confirmer la suppression » rouge → `fleet_delete_cmd`). Le `window.confirm` natif est supprimé partout ; la suppression d'un véhicule unifié se fait en **une seule confirmation** (SPECS + COMPTEUR liés). Clés i18n `common.actions`, `common.confirmDeleteTitle/Body/Btn`, `common.saved`, `common.deleted` dans `fr.json`/`en.json`.

### Modifié
- Version portée de 0.3.2 à 0.3.3 (`package.json`, `Cargo.toml`, `tauri.conf.json`, pied de page de l'application, README). Aucune modification du backend Rust (les commandes `fleet_upsert_cmd`/`fleet_delete_cmd` existantes sont réutilisées telles quelles).

### Tests
- 15 tests Vitest verts : TSV existants (9) + `markdown.test.ts` (4) + `addLabels.test.ts` mis à jour (libellés « + AJOUT … » des 12 listes, clés i18n `add.*`/`help.*`/`common.*` FR+EN).

## [0.3.2] - 2026-12-14

### Ajouté (Boutons d'ajout unitaire + modale README + nettoyage sidebar)
- **Boutons « + Ajouter … » explicites** à côté de « Importer (coller) » sur toutes les listes FLEET, selon l'onglet actif : « + Ajouter un véhicule », « + Ajouter un entretien », « + Ajouter un fournisseur », « + Ajouter un contrôle », « + Ajouter une check-list sécurité », « + Ajouter un relevé km », « + Ajouter une carte carburant », « + Ajouter une consommation », « + Ajouter un sinistre », « + Ajouter un conflit Outlook », « + Ajouter un agent » (et « + Ajouter un compteur véhicule »). Clés i18n `add.*` dans `fr.json`/`en.json`.
- **Modales CRUD floutées** (`fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-md`, Échap / clic extérieur) pour l'ajout et la modification de chaque entité, avec tous les champs et listes de choix CDC (`LIST_DEFS`/`CrudForm`) ; soumission via `fleet_upsert_cmd` → `FleetDataStore::fleet_upsert`, puis rafraîchissement immédiat des tableaux, KPIs et graphiques (tick Workspace). Boutons **Modifier** et **Supprimer** (avec confirmation) sur chaque ligne, y compris le parc unifié (`VehicleFleet`) et le tableau des consommations (`FuelView`).
- **Fiche véhicule unifiée** : « + Ajouter un véhicule » (onglets COMPTEUR/SPECS) crée simultanément la fiche `SPECS VÉHICULES` et sa ligne liée `COMPTEUR VÉHICULES` ; l'édition unitaire d'une ligne COMPTEUR ou SPECS ouvre la même fiche pré-remplie avec l'enregistrement lié.
- **Bouton « ? »** rond en haut à droite de la barre supérieure (juste après le sélecteur Thème) ouvrant une **modale README floutée** : contenu complet du `README.md` embarqué côté Rust via `include_str!("../../README.md")` (commande `get_readme_content`), rendu Markdown propre (titres, listes, tableaux, blocs de code), bouton de copie presser-papier et fermeture Échap. Clés i18n `help.*`.
- **Onglets par vue indépendants** dans `Workspace` (état `onglet par vue`) : plus de liste d'une autre vue affichée par erreur.

### Modifié
- **Mention « Lecture seule » supprimée** sous les titres des 12 listes FLEET (`COMPTEUR`, `SPECS`, `ENTRETIENS`, `FOURNISSEURS`, `ÉCHÉANCES ET CONTRÔLES`, `ÉQUIPEMENTS SÉC.`, `RELEVÉS KM`, `CARTES CARB.`, `CONSOMMATIONS CARB.`, `SINISTRES`, `CONFLITS OUTLOOK`, `AGENTS`) pour les rôles `Admin` et `FleetManager` (et même retirée partout dans `CrudTable`).
- **Pied de la barre latérale gauche supprimé** : le texte en double « Bienvenue … · v0.3.x » n'est plus affiché en bas de la colonne `#62a6a7` (ces informations restent dans la barre supérieure et la barre d'état).
- Version portée de 0.3.1 à 0.3.2 (`package.json`, `Cargo.toml`, `tauri.conf.json`, pied de page de l'application, README).

### Tests
- 15 tests Vitest verts : TSV existants (9) + `markdown.test.ts` (rendu titres/listes/tableaux/blocs de code, échappement HTML) + `addLabels.test.ts` (libellés FR des 12 listes, clés i18n `add.*`/`help.*` FR+EN).

## [0.3.1] - 2026-12-14

### Ajouté (Refonte ergonomique pleine largeur)
- **Barre supérieure figée** (`sticky top-0 z-30 w-full`) unique : logo + titre Nexus Fleet, session (Bienvenue · Rôle · Mode actif · Se déconnecter), langue FR/EN et thème Clair/Sombre/Système ; conteneur `h-screen overflow-hidden flex flex-col`, seul le contenu central défile. Layout principal sans contrainte `max-w-*`/`container` (`w-full min-w-0 flex-1`).
- **Charte `#62a6a7`** sur la colonne de gauche (texte blanc, sections `text-white/80`, actif `bg-slate-900/25` + bordure blanche) ; boutons primaires et onglets actifs harmonisés (`#62a6a7`, survol `#4f8f90`, focus ring `#62a6a7`).
- **Icône d'application** vectorielle (véhicule connecté, `#62a6a7`/ardoise) générée dans `src-tauri/icons/` (`icon.ico`, `icon.png`, `32x32.png`, `128x128.png`, `128x128@2x.png`, logos Windows/Store) via `scripts/gen-icons.ps1` ; `bundle.icon` renseigné dans `tauri.conf.json`, logo SVG en en-tête (`src/components/Logo.tsx`) et favicon `public/logo.svg`.
- **Modales CRUD floutées** : composant générique `ModalDialog` (`fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-md`, clic extérieur, bouton ✕, touche Échap, corps défilable) utilisé par tous les formulaires `+ Ajouter / Créer` et `Modifier` des 12 entités FLEET, par l'import presse-papier et par la fiche véhicule.
- **Fiche véhicule unifiée** (`VehicleModal`) à onglets `SPECS` + `COMPTEUR` (tous les champs compteur et specs, dont CNIL/OBD), enregistrement conjoint.
- **KPIs & graphiques** (`KpiCharts`) : 4 cartes (Total véhicules, KM moyens/véhicule, Disponibilité globale %, Consommation moyenne L/100 km) et 3 graphiques SVG/CSS (répartition par statut, anneau par catégorie avec %, km cumulés par site) sur le Tableau de bord et en tête du Parc Véhicules.
- **Référentiels** : entrée « Agents & Fournisseurs » dans la colonne de gauche (rubrique Gestion) avec onglets `AGENTS` / `FOURNISSEURS` (consultation, import coller, modales CRUD).
- Mention « Écriture autorisée » pour les rôles avec droit d'écriture (Admin/FleetManager) ; « Lecture seule » uniquement sinon.

### Modifié
- Version portée de 0.3.0 à 0.3.1 (`package.json`, `Cargo.toml`, `tauri.conf.json`, README, pied de page). Aucune modification du backend Rust.

## [0.3.0] - 2026-12-14

### Ajouté (Interface métier complète FLEET)
- **CRUD complet des 12 listes FLEET** (`compteur`, `specs`, `entretiens`, `echeances`, `relevesKm`, `consommationsCarb`, `cartesCarb`, `sinistres`, `equipementsSec`, `conflitsOutlook`, `agents`, `fournisseurs`) sur les 3 backends (Local/PostgreSQL/Graph Lists) : commandes `fleet_list_cmd` / `fleet_upsert_cmd` / `fleet_delete_cmd` / `fleet_import_cmd`, validation des listes connues et RBAC d'écriture côté Rust (`business.rs`) et miroir TypeScript.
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

### Ajouté (Modèle de domaine unifié FLEET + Microsoft Lists)
- CDC §5 : schéma complet des 12 listes SharePoint FLEET (10 métier + `AGENTS` alias `COMPTEUR AGENTS` + `FOURNISSEURS` alias `PRESTATAIRES`), valeurs `Choix`, tables `telemetrie_obd` / `pointage_depot`, mapping Graph API.
- `models.rs` + `src/types/fleet.ts` : 14 modèles typés (`CompteurVehicule` … `DepotCheckinRecord`) et 15 enums `Choix` (valeur inconnue → `Unknown`), extensions CNIL/OBD (`obd_device_id`, `cnil_geo_enabled`, heures de service).
- Trait `FleetDataStore` : `fleet_list` / `fleet_upsert` / `fleet_delete`, `fleet_sync_status`, `unified_vehicles` (croisement `COMPTEUR × SPECS`).
- SQLite AES-256-GCM (`local_store.rs`) : tables miroirs 1:1 des 12 listes + `telemetrie_obd` / `pointage_depot` + miroir JSON `fleet_items`, snapshot chiffré atomique inchangé.
- PostgreSQL TLS (`postgres_store.rs`) : `PostgresStore` (Schannel), même schéma créé automatiquement, CRUD sur `fleet_items` JSONB.
- Microsoft Lists (`graph_lists_store.rs`) : découverte des listes par titre (`GET /sites/{id}/lists`), colonnes `internalName` / `LookupId` (`GET /lists/{id}/columns`), `$expand=fields`, pagination `@odata.nextLink`, `If-Match`/`ETag`, cache `AGENTS` / `FOURNISSEURS` ; refresh token Entra ID ajouté (`entra.rs`).
- Vue explorateur & diagnostic post-connexion (`DataExplorer.tsx`) : compteurs par liste selon le backend actif + parc unifié.
- Tests : sérialisation des modèles FLEET, mapping Graph `LookupId`/`ETag`, requêtes SQLite (8 tests Rust verts).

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
