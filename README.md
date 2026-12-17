# Nexus Fleet

**Solution open source et souveraine de gestion et de suivi de flotte automobile.**  
Application desktop native Windows (`.exe`), sans abonnement, compilée avec **Tauri v2**, **Rust** et **React 19**.

* **Version actuelle :** `1.1.1` *(version affichée dynamiquement via `getVersion()`)*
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
  * Format `<PRÉFIXE><CODE><SÉQUENCE>` (ex. `HTCPTSV0001`, `HTCPTCV0001`, `HTCPTEV0001`).
  * Préfixe (défaut `HTCPT`) et longueur de séquence (`2` à `5` chiffres, défaut `4`) configurables dans **Administration → Organisation & Identité** (persistance backend `appSettings`).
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
