# Nexus Fleet

Solution open source et souveraine de gestion et suivi de flotte automobile — application desktop Windows (`.exe`), sans abonnement.

**Licence :** GNU AGPL-3.0 (`LICENSE`). **Version :** 1.1.0 (alignement SemVer complet `package.json` / `Cargo.toml` / `tauri.conf.json` + version affichée dynamiquement via `getVersion()` ; aides contextuelles « ? » généralisées, auto-updater signé Minisign via GitHub Releases avec sauvegarde préalable `.bak` du coffre chiffré, assouplissement complet du parseur d'import TSV SharePoint ; sur base 1.0.0 Bloc 3 Final — alertes réglementaires graduées J-60→Jour J, escalade e-mail hiérarchique Gestionnaire→DST→DGS, anti-vol OBD et verrouillage GPS CNIL avec journal d'audit). Voir `CDC.md` (§2.1, §2.3, Bloc 3, §5.3, §5.6) et `CHANGELOG.md`.

## 3 modes de connexion

1. **Local (Offline)** — SQLite embarqué (`rusqlite`), coffre chiffré AES-256-GCM (`nexusfleet.nxdb`), clé maître 256 bits et hashes Argon2id ; création du premier Administrateur au premier lancement.
2. **PostgreSQL (Online)** — connexion directe TLS natif Windows (Schannel), profils sans mot de passe sur disque (mot de passe en Gestionnaire d’identifiants Windows), bouton « Tester la connexion », table `users` créée automatiquement.
3. **Microsoft 365 / Entra ID** — OAuth 2.0 + PKCE (Public Client / Native Desktop, `http://localhost`), Tenant ID / Client ID / URL SharePoint, jetons en `keyring`, vérification Microsoft Graph (`User.Read`, `Sites.Selected`).

## Modèle de données v0.2.0 (12 listes FLEET)

Aligned 1:1 sur les listes SharePoint existantes (CDC §5) : 10 listes métier (`COMPTEUR VÉHICULES`, `SPÉCIFICATIONS VÉHICULE`, `ENTRETIENS VÉHICULES`, `ÉCHÉANCES ET CONTRÔLES`, `RELEVÉS KM`, `CONSOMMATIONS CARBURANT`, `CARTES CARBURANT`, `SINISTRES VÉHICULES`, `ÉQUIPEMENTS SÉCURITÉ VÉHICULES`, `CONFLITS OUTLOOK`), 2 référentielles (`AGENTS` alias `COMPTEUR AGENTS`, `FOURNISSEURS` alias `PRESTATAIRES`) et les tables techniques `telemetrie_obd` / `pointage_depot` (CNIL).

- **Rust :** `src-tauri/src/models.rs` — structs typées + enums `Choix` (valeur inconnue → `Unknown`).
- **TypeScript :** `src/types/fleet.ts` — miroir strict des modèles.
- **Connecteur Microsoft Lists :** `src-tauri/src/graph_lists_store.rs` — découverte par titre, colonnes/`internalName`/`LookupId`, `$expand=fields`, pagination, `If-Match`/`ETag`, cache référentiels. En mode Entra ID, les compteurs réels SharePoint s'affichent dès la connexion.

### Spécifications véhicule — `RÉFÉRENCE` obligatoire, ordre grille SharePoint & tolérances V0.3.8

- La colonne **`Référence`** est la **première position**, obligatoire (formulaire, import et tableau Parc), avant Titre/Immat. (`requiredFields: ["reference", "immat"]`). Rétrocompatibilité des anciens enregistrements : `#[serde(default)]` côté Rust, migration SQLite idempotente (`PRAGMA table_info` + `ALTER TABLE specs ADD COLUMN reference`), PostgreSQL `ALTER TABLE … ADD COLUMN IF NOT EXISTS` (le payload JSONB `fleet_items` porte déjà `reference`), mapping Graph Lists `Reference` → `reference`.
- **Import presse-papier aligné sur la grille SharePoint** (CDC §5.2) — #1 Référence → #2 Titre → #3 Immat. → #4 Catégorie → #5 Marque → #6 Version → #7 Énergie → #8 Genre → #9 Type → #10 Mise en circulation → #11 Pneus → #12 VIN → #13 Code certif. → #14 Valeur HT → #15 Commentaire → #16 Statut → #17 Date acquisition → #18 Mode acquisition → #19 Agenda Outlook → #20 Périodicité km ; **V0.3.8 : périmètre positionnel limité à #20** — toute colonne au-delà (#21+, tabulation traînante) est mappée par défaut sur « — Ignorer cette colonne — » (mapping manuel et mapping par en-tête explicite inchangés) ; extensions OBD/CNIL ensuite.
- **Cellules vides SharePoint tolérées (V0.3.8)** : toute cellule ne contenant que `;`, `-`, `—`, `null`, `undefined`, `N/A` ou des espaces est traitée comme vide (`isEmptyCell`) avant toute validation de date/nombre/booléen/choix/lookup — une date vide (`;`) ne déclenche plus jamais « date illisible « ; » ». **Enums complétés** : Énergie += `GNR`, `Aucune`, `Autre` (ancien `Autre (GPL…)` relu via alias) ; Type de véhicule += `Voiture` (et correction `Comptacteur/rouleau` → `Compacteur/rouleau`, alias rétrocompatible) — formulaires, import et modèles Rust/TS synchronisés.
- **Robustesse du parseur TSV** : cellules quotées multi-lignes (RFC 4180) ; `<br>`/`<br/>` → saut de ligne dans les textes (commentaire) ; dates `JJ/MM/AAAA`, `AAAA-MM-JJ` et ISO complet (`2006-09-21T22:00:00Z` → `2006-09-21` pour les champs `date` jour) ; alias de choix `HS / Panne` → `Hors Service/Panne` ; détection d'en-tête stricte (repères `reference`/`immat`/…) : une ligne de données commençant par Référence/Titre/Immat. n'est jamais confondue avec un en-tête. En cas d'échec backend, l'erreur détaillée s'affiche en rouge dans la modale d'import.
- Le sélecteur **Véhicule** de la modale Compteur affiche « **Référence — Titre (Immat.)** » (et résout les lookups d'import par référence).

- **Vue diagnostic :** après connexion, état de synchronisation des 12 listes + parc unifié `COMPTEUR × SPECS`.

## CRUD unitaire (modales floutées)

Sur chaque liste FLEET et **chaque écran**, le bouton primaire explicite **« + AJOUT … »** (libellé selon l'onglet actif : véhicule, spécification, entretien, fournisseur, contrôle, équipement sécurité, relevé km, carte carburant, consommation, sinistre, conflit Outlook, agent) est placé **à côté de « Importer (coller) » ET juste sous le tableau** concerné. Le clic ouvre une **modale centrée avec flou d'arrière-plan** (`fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-md`, fermeture Échap ou clic extérieur) contenant tous les champs CDC de l'entité ; la soumission appelle `fleet_upsert_cmd` → `FleetDataStore::fleet_upsert` (Local / PostgreSQL / Microsoft Lists), ferme la modale, affiche « Enregistré ✓ » et recharge immédiatement tableaux, KPIs et graphiques. Séparation stricte des domaines (V0.3.6) : la page **Parc véhicules** affiche uniquement les Spécifications véhicule (en-tête de section, filtres/recherche, tableau unique, `+ AJOUT VÉHICULE` + `Importer (coller)` ; **V0.4.1 : KPIs et graphiques retirés du Parc — ils ne s'affichent que sur le Tableau de bord**) et ouvre exclusivement la modale **Spécifications véhicule** (`fleet_upsert` sur `specs`) ; la nouvelle page **Compteur véhicules** (juste sous Parc dans *Gestion de flotte*) affiche uniquement les compteurs (recherche, tableau unique, `+ AJOUT COMPTEUR` + `Importer (coller)`) et ouvre exclusivement la modale **Compteur véhicule** (`fleet_upsert` sur `compteur`, sélecteur Véhicule pointant vers Spécifications véhicule). L'ancienne fiche unifiée fusionnée est supprimée ; aucune modale ne fusionne deux domaines. Chaque ligne de tableau dispose d'une colonne **Actions** : **✏️ Modifier** (même modale pré-remplie) et **🗑 Supprimer** ouvrant une **modale de confirmation floutée** rappelant le libellé de l'élément et précisant que la suppression est définitive et irréversible (« Annuler » / « Confirmer la suppression » rouge → `fleet_delete_cmd`). La mention « Lecture seule » n'est plus affichée pour les rôles `Admin` et `FleetManager`. **V0.4.2 :** le menu latéral gauche est **repliable vers la gauche** (bouton chevron `‹`/`›` en tête de colonne, état persisté en `localStorage`) : en mode replié (`w-16`), seuls les icônes centrées s'affichent, avec infobulle au survol ; l'entrée **Organisation** a quitté la rubrique *Gestion* — elle vit désormais dans l'onglet **« Organisation & Identité »** de la page Administration.

## Bloc 3 Final v1.0.0 : alertes graduées, escalade e-mail, anti-vol OBD & CNIL

- **Alertes réglementaires graduées** (`src-tauri/src/alerts_engine.rs`, vue **Alertes & Escalade**, rubrique Opérations) : CT/Mines/VGP, entretien, antipollution, airbag, révision km/date (dernier `RELEVÉS KM` ; base = acquisition sinon 1ʳᵉ circulation), extincteur/trousse. Paliers **J-60 / J-30 / J-15 / J-7 / Jour J** (60/30/15/7 j ou 3 000/1 500/750/300 km avant seuil) ; RDV garage à venir → pas d'escalade J-15 ; `Vendu` exclus ; une alerte par véhicule, dédupliquée (`dedup_key`) ; statuts `active`/`escalated`/`acknowledged` (acquittement justifié, Réglages Admin/Gestionnaire uniquement). Bouton **Lancer le cycle** + modale **Simuler les e-mails** (`mailto:`).
- **Escalade hiérarchique** (Administration → Organisation & Identité, panneau `EscalationSettingsPanel`) : Gestionnaire (J-60/J-30) → +DST (J-15/J-7) → +DGS (Jour J — interdiction de circuler), astreinte pour l'anti-vol OBD. Envoi SMTP (clair/STARTTLS/TLS implicite, même socket), **Graph `Mail.Send`** (jeton Entra) ou dry-run ; mot de passe SMTP en `keyring` uniquement.
- **Anti-vol OBD & verrouillage CNIL** (onglet Sécurité OBD de Télémétrie, `obd_security.rs`) : débranchement, perte de signal ≥ 24 h, mouvement nuit/week-end/férié ou hors heures de service, chute carburant ≥ 20 % à l'arrêt. GPS illisible hors service/CNIL désactivé sauf **exception tracée** au journal CNIL (`cnil_audit_log`) ; simulation d'événements complète. Notifications bureau critiques (toast dédupliqué J-7/Jour J/OBD, interrupteur `notificationsEnabled`) + entrées cloche (`view: alertes`). Pas de permission Tauri `notification` : toasts in-app.
- **Persistance** : trait `bloc3_list`/`bloc3_upsert` — SQLite dédié (`alert_history`/`cnil_audit_log`/`app_settings`), PostgreSQL JSONB générique ; en Entra, repli mémoire de session (aucune liste SharePoint Bloc 3, `FLEET_LISTS` inchangé).

## Aide contextuelle « ? » v1.0.1 : info-bulles pédagogiques partout

- **Bouton « ? »** (`InfoHelpButton`) : pastille à côté des titres, libellés, en-têtes de colonnes et réglages — ouverture d'une petite modale centrée floutée (`backdrop-blur-sm`) avec titre, explication et exemple concret, fermée au clic extérieur, via « Fermer »/✕ ou Échap (sans fermer la modale parente). Le clic ne déclenche ni tri, ni soumission, ni ouverture de ligne parente.
- **34 sujets** traduits FR/EN (`helpTopics.*` dans `src/locales/fr.json`/`en.json`) : disponibilité, TCO, conformité, consommation, Spécifications vs Compteur, genre, type de véhicule, énergie (GNR), code de certification, VIN, périodicité de révision, mode d'acquisition, statut, valeur HT, immobilisation, garantie, devis HT vs coût réel TTC, fournisseurs, types de contrôle (CT/Mines/VGP/pollution…), équipements de sécurité, relevé km, sinistre, conflits et agendas Outlook, télémétrie OBD, coupe-circuit CNIL, anti-vol hors plages, renouvellement LOM, paliers d'escalade, rôles RBAC, modes de stockage (Local chiffré/PostgreSQL Schannel/Entra ID+Lists), réglages mail SMTP/Graph et dry-run. Branches génériques `SortableColumnHeader` (`helpKey`) + `CrudForm`/`schemas.ts` (aide par champ) pour toutes les modales et tous les tableaux, plus les écrans Dashboard/KPIs, Parc, Compteur, LOM, Télémétrie/Sécurité OBD, Alertes & Escalade, Administration/panneau d'escalade et les écrans de connexion.

## Notes de version — v1.1.0

Release d'alignement et de consolidation depuis la **v1.0.0** (Bloc 3 Final) :

- **Aides contextuelles « ? » généralisées** (v1.0.1) : pastille « ? » à côté des titres, libellés, en-têtes de colonnes et réglages, ouvrant une petite modale pédagogique floutée (titre, explication, exemple concret) — **34 sujets** traduits FR/EN (`helpTopics.*`) couvrant tous les termes métiers et techniques : disponibilité, TCO, conformité, consommation, Spécifications vs Compteur, genre (VP/CTTE/CAM…), type de véhicule, énergie (GNR), code de certification, VIN, périodicité de révision, mode d'acquisition, statut, valeur HT, immobilisation, garantie, devis HT vs coût réel TTC, fournisseurs, types de contrôle (CT/Mines/VGP/pollution…), équipements de sécurité, relevé km, sinistre, conflits et agendas Outlook, télémétrie OBD, coupe-circuit CNIL, anti-vol hors plages, renouvellement LOM, paliers d'escalade, rôles RBAC, modes de stockage, réglages SMTP/Graph et dry-run. Branches génériques `SortableColumnHeader` (`helpKey`) + `CrudForm`/`schemas.ts` pour toutes les modales et tous les tableaux.
- **Auto-updater signé via GitHub Releases** (v1.0.2, consolidé en v1.1.0) : `tauri-plugin-updater` + `@tauri-apps/plugin-updater`, signatures **Minisign** (`bundle.createUpdaterArtifacts: true`, clé publique dans `tauri.conf.json` → `plugins.updater.pubkey`), endpoint `https://github.com/miplo/NexusFleet/releases/latest/download/latest.json`. Vérification **silencieuse au démarrage** (non bloquante), pastille « Mise à jour vX.Y.Z disponible » et Administration → À propos & Mises à jour ; avant installation, **sauvegarde préalable `.bak` du coffre chiffré** (`nexusfleet.nxdb.pre-update.bak`, copie atomique en mode Local uniquement) — un échec de sauvegarde abandonne l'installation. Release publiée par `.github/workflows/release.yml` sur les tags `v*` (`tauri-apps/tauri-action@v0`, `includeUpdaterJson: true`, `releaseDraft: false`, secrets `GITHUB_TOKEN` / `TAURI_SIGNING_PRIVATE_KEY` / `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`).
- **Assouplissement complet du parseur d'import TSV SharePoint** (héritage V0.3.7/V0.3.8, consolidé) : cellules vides `;`, `-`, `—`, `null`, `undefined`, `N/A` traitées comme vides avant toute validation (plus jamais « date illisible « ; » ») ; cellules quotées multi-lignes (RFC 4180) ; `<br>` → saut de ligne ; dates `JJ/MM/AAAA`, `AAAA-MM-JJ` et ISO complètes ; alias de choix SharePoint normalisés (`HS / Panne` → `Hors Service/Panne`, `Autre (GPL…)` → `Autre`, `Comptacteur/rouleau` → `Compacteur/rouleau`) ; périmètre positionnel aligné sur la grille Lists (#1 Référence → #20 Périodicité km, colonnes au-delà ignorées par défaut) ; **lookups résolus automatiquement par immatriculation, référence et libellé** pour tous les domaines importés (entretiens, échéances/contrôles, relevés, consommations, sinistres, équipements, conflits Outlook, agents et fournisseurs) ; détection d'en-tête stricte sans confusion avec une ligne de données.
- **Alignement SemVer `1.1.0` complet** : `"version": "1.1.0"` dans `package.json` (et `package-lock.json`), `version = "1.1.0"` dans `src-tauri/Cargo.toml` (`Cargo.lock` régénéré), `"version": "1.1.0"` dans `src-tauri/tauri.conf.json`. La version affichée dans l'application (barre d'état basse, bouton « Vérifier les mises à jour », Administration → À propos, modale de mise à jour) est désormais **dynamique** : `getVersion()` (`@tauri-apps/api/app`) avec repli sur `package.json` hors Tauri (`src/lib/updater.ts` → `useAppVersion()`) — plus aucune version en dur obsolète (`0.3.9`, `1.0.2`, `1.0.3`…) dans l'UI.

## Mises à jour automatiques & Signature (V1.0.2)

- **Auto-updater signé** (`tauri-plugin-updater` + `@tauri-apps/plugin-updater`, endpoint `https://github.com/miplo/NexusFleet/releases/latest/download/latest.json`) : vérification **silencieuse au démarrage** (`check()` dans un `try/catch` non bloquant — hors-ligne ou clé publique pas encore renseignée = aucun message bloquant), pastille **« Mise à jour vX.Y.Z disponible »** en barre supérieure et/ou **Administration → À propos & Mises à jour** (bouton « Vérifier les mises à jour », version installée résolue dynamiquement (`getVersion()`, repli `package.json`)). La modale floutée (`backdrop-blur-md`) affiche la version et les notes de version GitHub, déclenche `backup_vault_before_update()` juste avant `downloadAndInstall()` (progression temps réel `Started`/`Progress`/`Finished` — `contentLength`/`chunkLength`), puis redémarre proprement (`tauri-plugin-process`, `relaunch()`).
- **Sauvegarde préalable du coffre** : en mode **Local chiffré**, le coffre `%APPDATA%/Nexus Fleet/nexusfleet.nxdb` est copié **atomiquement** (fichier temporaire + `fsync` + renommage) vers `nexusfleet.nxdb.pre-update.bak` avant l'installation ; en mode **PostgreSQL** ou **Microsoft 365**, la commande retourne un statut propre sans bloquer la mise à jour. Un échec de sauvegarde **abandonne l'installation** (données protégées d'abord).
- **Release signée** : `.github/workflows/release.yml` (déclenché sur les tags `v*`) compile la release Windows (`tauri-apps/tauri-action@v0`) et publie l'installeur `-setup.exe`, l'archive signée `.sig` et le manifeste `latest.json`. `bundle.createUpdaterArtifacts: true` est activé dans `src-tauri/tauri.conf.json`.

### Initialiser la clé Minisign et déclarer les secrets GitHub (3 commandes exactes)

À exécuter **une seule fois**, sur la machine de release (la clé publique générée doit ensuite être collée dans `src-tauri/tauri.conf.json` → `plugins.updater.pubkey`, à la place de `<VOTRE_CLE_PUBLIQUE_MINISIGN>`) :

```powershell
# 1) Générer la paire de clés de signature Minisign (clé privée + mot de passe demandés pendant la génération)
npm run tauri signer generate -w ~/.tauri/nexusfleet.key

# 2) Coller la clé PUBLIQUE affichée dans src-tauri/tauri.conf.json :
#    "plugins": { "updater": { "pubkey": "<VOTRE_CLE_PUBLIQUE_MINISIGN>", … } }
#    (puis committer le changement)

# 3) Déclarer les secrets dans GitHub (Settings → Secrets and variables → Actions) :
#    TAURI_SIGNING_PRIVATE_KEY            = contenu complet de ~/.tauri/nexusfleet.key
#    TAURI_SIGNING_PRIVATE_KEY_PASSWORD   = mot de passe défini à l'étape 1
```

## Correctif V0.4.3 : plus de perte de focus à la frappe dans les modales

- **Cause racine** (`src/components/ModalDialog.tsx`) : l'effet d'auto-focus dépendait de `[onClose]` ; tous les appelants passent un `onClose` inline (nouvelle identité à chaque frappe), l'effet se relançait à chaque caractère et son `querySelector("input,select,textarea,button")` focusait le **bouton ✕** de l'en-tête — d'où l'impossible saisie continue dans « + Nouvel utilisateur » (et toutes les modales sur `ModalDialog`). Correctif : `onClose` lu via un ref (écouteur Échap abonné une seule fois au montage), auto-focus **uniquement au montage** sur le premier champ du corps (hors boutons et champs désactivés), à défaut sur le conteneur `tabIndex={-1}`.
- **Champs utilisateur au niveau racine** (`src/components/Administration.tsx`) : `userFields` (fabrique JSX interne) → composant module `UserFields` à identité stable (création avec mot de passe / édition verrouillée pour soi-même, inchangés) et `onClose` des 4 modales Administration stabilisés en `useCallback`. Aucun composant défini dans un parent ni aucune `key` dynamique sur les modales/champs d'aucun formulaire — saisie continue vérifiée sur Administration (Nouvel, Modifier, Réinitialisation) et toutes les modales CRUD (`+ AJOUT VÉHICULE`, `+ AJOUT COMPTEUR`, `+ AJOUT ENTRETIEN`, … via `CrudForm`/`ModalDialog`). Non-régression : `src/components/ModalDialog.test.tsx` (focus conservé malgré un `onClose` inline neuf à chaque frappe, Échap via ref), Vitest en environnement jsdom.

## Interface V0.4.2 : menu latéral repliable, Organisation dans Administration, bouton « Quitter ✕ »

- **Menu latéral gauche repliable vers la gauche** (`src/components/Workspace.tsx`) : bouton discret en tête de la colonne `#62a6a7` (chevron `‹` ouvert / `›` replié, infobulle « Replier le menu » / « Déplier le menu » via `sidebar.collapse`/`sidebar.expand`, `aria-expanded`), état mémorisé dans `localStorage` (`nexus-fleet-sidebar-collapsed`). Mode **étendu** `w-64` : affichage complet actuel. Mode **replié** `w-16` (`transition-all duration-200`) : titres de rubriques et libellés masqués, **icônes centrées sur fond transparent** avec infobulle (`title`) nommant chaque section au survol — Administration et Profil inclus (badge conflits Outlook en pastille sur l'icône).
- **Organisation → Administration** (`src/components/Administration.tsx`) : l'entrée **Organisation** est retirée de la barre latérale (rubrique *Gestion*) ; la fiche organisation (`OrganizationView`, `localStorage` `nexus-fleet-org` inchangé) devient l'onglet **« Organisation & Identité »** de la page ⚙️ Administration, face à **« Utilisateurs & Droits (RBAC) »** (onglet par défaut, CRUD inchangé) — toute la configuration globale au même endroit, réservée aux administrateurs. L'ancienne clé de vue `organisation` ouvre encore Administration directement sur cet onglet (rétro-compatibilité).
- **Bouton « Quitter ✕ » en haut à droite** (`src/App.tsx`) : le bouton **Se déconnecter** est retiré du pied de la barre latérale (seul **Profil** y subsiste, accessible aussi en mode replié via son icône) ; juste après le bouton rond **`?`**, tout à droite de la barre supérieure figée, le bouton bien visible **« Quitter »** (`auth.quit`) + **croix rouge vive `✕` (`text-red-500`)** déconnecte la session active et revient à l'écran de connexion (visible uniquement connecté).

## Interface V0.4.1 : stabilité Administration, icônes transparentes, menu fixe, Parc allégé

- **Administration sans clignotement** (`src/components/Administration.tsx`) : le chargement `adminListUsers` dépend uniquement des primitives de session (`mode`/`profile`/`userId`/`role`/`username`, jamais de l'objet `ctx` recréé à chaque rendu d'`App`, lui-même mémoïsé) — `load`/`useEffect` stables, chargement à l'ouverture de l'onglet Administration puis rafraîchissements silencieux après chaque mutation CRUD ; le tableau n'est jamais remplacé par l'état `loading` lors d'un rafraîchissement (lignes conservées, `aria-busy`).
- **Icônes latérales sur fond transparent** (`src/components/NavIcons.tsx`) : plus aucun fond blanc ni pastille (`bg-white/95` retiré) derrière les icônes du menu gauche ; chaque glyphe SVG est dessiné en blanc pur `#ffffff` / pastel très clair directement sur le fond transparent (`bg-transparent`), lisible sur `#62a6a7`. (Le bouton **Se déconnecter** de pied de sidebar a depuis migré en V0.4.2 vers « Quitter ✕ » en barre supérieure.)
- **Menu latéral gauche fixe au défilement** (shell Flexbox `App.tsx`/`Workspace.tsx`) : racine `h-screen flex flex-col overflow-hidden`, barre supérieure `shrink-0 z-30`, zone principale `flex-1 flex min-h-0 overflow-hidden`, colonne `#62a6a7` `w-64 shrink-0 h-full flex flex-col overflow-y-auto` (Administration et Profil / Se déconnecter ancrés en bas), et seul le `<main>` central `flex-1 min-w-0 h-full overflow-y-auto` défile verticalement.
- **Parc véhicules sans doublon** (`src/components/VehicleSpecsPage.tsx`) : les 4 cartes KPI et les 3 graphiques de répartition sont retirés de la page Parc (ils restent exclusivement sur le **Tableau de bord**) ; la page démarre directement sur son en-tête de section, ses boutons (`+ AJOUT VÉHICULE`, `Importer (coller)`), sa barre de filtres et le tableau triable des **Spécifications véhicule**.

## Interface V0.4.0 : icônes SVG, toasts, notifications et Profil

- **Icônes SVG colorées** (`src/components/NavIcons.tsx`) : chaque entrée de la barre latérale affichait un glyphe vectoriel à aplats vifs sur pastille blanche arrondie (`bg-white/95`), lisible sur le fond `#62a6a7` — **remplacé en V0.4.1 par des glyphes blancs/pastel sur fond transparent**. En pied de sidebar, sous Administration (Admin uniquement), le bloc **Profil** (avec le nom connecté) remplacent le bouton de déconnexion de la barre supérieure.
- **Toasts fermables** (`src/components/ToastBanner.tsx`) : bouton **×**, auto-fermeture 6 s (pause au survol/focus), bouton « Afficher dans le dossier » pour les exports (`revealItemInDir` via le plugin opener). Le bandeau d'erreur du Workspace est fermable lui aussi.
- **Centre de notifications** (cloche 🛎 avant « ? », `NotificationCenter.tsx` + `src/lib/notifications.ts`) : critiques (véhicule rouge ou `Hors Service/Panne`), échéances à venir (< 30 j ou < 1 500 km), conflits Outlook à traiter ; badge non-lus, « lu » persisté en `localStorage` par utilisateur, navigation au clic vers la vue concernée, bouton Actualiser.
- **Page Profil** (`ProfilPage.tsx`, Rust `get_my_profile`/`update_my_profile`/`change_my_password`) : nom affiché, prénom, nom, téléphone, service/unité, site, fonction, signature/notes modifiables par l'utilisateur lui-même, persistés côté Rust (7 nouveaux champs optionnels du modèle `User`, migration SQLite idempotente, `ADD COLUMN IF NOT EXISTS` PostgreSQL) ; changement de mot de passe local vérifié + haché Argon2id côté Rust. L'identité est résolue côté Rust (`resolve_self`) : jamais le rôle/email du payload ; en Entra SSO le profil est en lecture seule. Les badges **Rôle**/**Mode actif** sont désormais en barre d'état basse, à droite.

## Tri, filtres dynamiques et thème (V0.3.9)

- **Thème segmenté** (`src/components/ThemeSwitch.tsx`) : pilule `role="radiogroup"` **☀️ Clair / 🌙 Sombre / 🖥️ Système** dans la barre supérieure (visible aussi sur l'écran de connexion) ; l'option active est détachée en blanc surélevé, le choix est persisté en `localStorage` via `useTheme` et la bascule est immédiate.
- **Tri par chevrons** (`src/components/Sortable.tsx`, en-têtes `SortableColumnHeader`) : chevron `↕` au repos, `↑`/`↓` en `#62a6a7` sur la colonne active, cycle **ascendant → descendant → ordre par défaut**, avec `aria-sort` et libellés accessibles i18n (`sort.*`). La comparaison typée vit dans `src/lib/tableSort.ts` : montants localisés FR (« 1 500,50 € », « 1.500 »), km/années/litres numériques, dates ISO et `JJ/MM/AAAA` chronologiques, références naturelles (`…0001` à `…0038` dans l'ordre numérique), valeurs vides en fin de tri croissant, tri stable.
- **Filtres dynamiques** alimentés par les valeurs réellement présentes (enums du modèle fusionnés avec les valeurs du terrain), recherche sur les libellés résolus (lookups), bouton **Réinitialiser** et compteur « X enregistrements affichés sur Y » (`filters.*` FR/EN) : `CrudTable` générique (entretiens : type + prestataire ; échéances : type de contrôle + état d'échéance dérivé de `dateCont` — dépassée / ≤ 30 j / OK / aucune — + prestataire ; relevés, consommations, cartes, sinistres, équipements, conflits, agents, fournisseurs, compteur), page **Parc** (catégorie/énergie/type/statut/marque), page **Compteur** (site/service/budget/disponibilité), **Administration** (rôle/statut traduits), vue **LOM**, explorateur de données et aperçu d'import presse-papier.

## Aide « ? » (README embarqué)

Le bouton rond **« ? »** en haut à droite de la barre supérieure (juste après le sélecteur **Thème** et la cloche de notifications ; **V0.4.2 :** suivi du bouton **« Quitter ✕ »** à croix rouge, uniquement lorsque l'utilisateur est connecté) ouvre une modale floutée affichant le présent `README.md`, embarqué côté Rust via `include_str!("../../README.md")` et exposé par la commande `get_readme_content`, avec rendu Markdown (titres, listes, tableaux, blocs de code), bouton de copie et fermeture Échap.

## Rôles (RBAC)

`Admin` (DSI) · `FleetManager` (Gestionnaire de flotte) · `Direction` (lecture seule) · `FieldAgent` (Agent terrain). Protection contre l’auto-désactivation.

## Administration des utilisateurs (page dédiée, V0.3.5)

L'entrée **⚙️ Administration**, tout en bas de la colonne latérale gauche (`#62a6a7`, `mt-auto`, séparée par un filet), est visible **uniquement** lorsque l'utilisateur connecté a le rôle Administrateur (`Admin` / `roles.admin`). Elle ouvre une **page dédiée complète** (aucun bandeau permanent sur les vues métier) **à deux onglets (V0.4.2)** — **`Utilisateurs & Droits (RBAC)`** (défaut) et **`Organisation & Identité`** (fiche organisation DSI/DST/DGS/RGPD/CNIL/rétention, déplacée ici depuis l'ancienne entrée latérale) : bouton primaire **« + Nouvel utilisateur »** (accent `#62a6a7`, modale floutée `backdrop-blur-md`), recherche/filtres par rôle et statut, tableau complet (`Nom affiché`, `Identifiant / Email`, `Rôle` en badge traduit, `Statut` Actif/Désactivé) et, par ligne : **✏️ Modifier** (modale floutée pré-remplie ; un administrateur ne peut ni se retirer son propre rôle Admin, ni se désactiver), **🔑 Mot de passe** (réinitialisation par l'administrateur, hachage Argon2id côté Rust), **🗑 Supprimer** (modale de confirmation explicite floutée : suppression définitive et irréversible, interdite sur le compte connecté et sur le dernier administrateur actif). Les commandes IPC `admin_list_users` / `admin_create_user` / `admin_update_user` / `admin_reset_user_password` / `admin_delete_user` vérifient strictement `Role::Admin` côté Rust (acteur relu en BDD en mode local, table `users` PostgreSQL relue en mode distant), sur SQLite AES-256-GCM comme sur PostgreSQL TLS. L'onglet **Organisation & Identité** (`OrganizationView`, `ExtraViews.tsx`) conserve la fiche d'identité (nom, DSI, DST, DGS, responsable RGPD/DPO, correspondant CNIL, rétention des données) persistée en `localStorage` (`nexus-fleet-org`), avec sauvegarde et impression.

## Développement

Prérequis : Node 20+, Rust stable, WebView2 (Windows).

```powershell
npm install
npm run dev          # frontend seul (navigateur)
npm run tauri dev    # application Tauri complète
npm run typecheck
npm run lint
npm test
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
- `src-tauri/src/` — `models.rs`, `security.rs`, `store.rs` (trait `FleetDataStore`), `local_store.rs`, `postgres_store.rs`, `entra.rs`, `lib.rs` (commandes Tauri), modules Bloc 3 : `alerts_engine.rs`, `notifier.rs`, `obd_security.rs`, `bloc3.rs`.
