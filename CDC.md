\# CAHIER DES CHARGES FONCTIONNEL \& TECHNIQUE

\## Projet : \*\*Nexus Fleet\*\* — Solution Open Source \& Souveraine de Gestion et Suivi de Flotte Automobile



\* \*\*Licence :\*\* GNU Affero General Public License v3.0 (AGPL-3.0)

\* \*\*Maître d'ouvrage :\*\* Collectivité / Entreprise — Direction des Services Techniques (DST) / Logistique

\* \*\*Maître d'œuvre :\*\* Direction des Systèmes d'Information (DSI) / Développement interne

\* \*\*Stack cible :\*\* Tauri v2, Rust, React 19, TypeScript strict, Tailwind CSS v4, i18next (FR par défaut / EN)



\---



\## 1. CONTEXTE, VISION \& OBJECTIFS



\### 1.1 Contexte opérationnel

L'organisation gère un parc hétérogène d'environ 35 à 100+ véhicules et engins immatriculés destinés aux services opérationnels et généraux (collecte des déchets, voirie, espaces verts, transport, portage de repas, véhicules légers de service partagés, remorques immatriculées et engins spéciaux).

\* L'entretien et les réparations sont externalisés auprès de garages, concessionnaires et centres de contrôle agréés.

\* La gestion opérationnelle et administrative est centralisée par un gestionnaire de flotte référent (avec supervision de la Direction et remontées terrain des chefs d'équipe/agents).

\* Dans les environnements équipés de Microsoft 365, les réservations de véhicules de service s'appuient sur des agendas de ressources Outlook et des listes SharePoint / Microsoft Lists.



\### 1.2 Objectifs stratégiques

1\. \*\*Souveraineté \& Double déploiement (Open Source + M365) :\*\* Proposer une application bureautique native Windows (`.exe`) sans abonnement, fonctionnant au choix en mode local chiffré, sur serveur PostgreSQL auto-hébergé, ou connectée directement à Microsoft Entra ID et Microsoft Lists.

2\. \*\*Pilotage administratif, technique et budgétaire :\*\* Centraliser les fiches véhicules, entretiens, factures, sinistres, consommation et coûts complets (TCO) sans charge administrative lourde.

3\. \*\*Conformité réglementaire \& sécurité :\*\* Éviter tout dépassement d'échéance (contrôle technique, Mines/VGP, révision, assurance, extincteurs/trousses) via un moteur d'alertes graduées et d'escalade hiérarchique.

4\. \*\*Synchronisation Outlook \& gestion des conflits :\*\* Bloquer automatiquement l'agenda de ressource Outlook d'un véhicule déposé au garage ou immobilisé et notifier les agents impactés.

5\. \*\*Télémétrie \& anti-vol (boîtier OBD sans atelier) :\*\* Suivre les positions, trajets, consommations, excès de vitesse et anomalies (débranchement boîtier, vol de carburant) tout en garantissant le strict respect des règles CNIL (coupure individuelle de la géolocalisation hors service).

6\. \*\*Aide à la décision pluriannuelle :\*\* Planifier le renouvellement du parc (vétusté, budget sur 3 à 5 ans, verdissement loi LOM).



\---



\## 2. ARCHITECTURE TECHNIQUE \& MODES D'AUTHENTIFICATION



\### 2.1 Socle technologique

\* \*\*Application desktop :\*\* Tauri v2 + Rust (édition 2021+) + React 19 + TypeScript strict + Tailwind CSS v4.

\* \*\*Internationalisation :\*\* Multilingue natif via `i18next` — Français par défaut (`src/locales/fr.json`) et Anglais (`src/locales/en.json`), extensible par fichiers JSON.

\* \*\*Thèmes visuels :\*\* Clair, Sombre et Système via variables sémantiques Tailwind CSS v4 ; sélecteur segmenté en pilules ☀️ Clair / 🌙 Sombre / 🖥️ Système (`ThemeSwitch`, `role="radiogroup"`, option active surélevée, bascule instantanée via `useTheme`/`localStorage`) dans la barre supérieure, visible aussi sur l'écran de connexion. **V0.3.9 :** tous les tableaux offrent un tri par chevrons (`SortableColumnHeader` : `↕` au repos, `↑`/`↓` en `#62a6a7` sur la colonne active, cycle ascendant → descendant → ordre par défaut, `aria-sort`) adossé à une comparaison typée (`src/lib/tableSort.ts` : nombres localisés FR, dates ISO/FR chronologiques, chaînes naturelles, valeurs vides en fin de tri croissant, tri stable) et des filtres dynamiques alimentés par les valeurs présentes (recherche sur libellés résolus, réinitialisation, compteur des enregistrements affichés). **V0.4.0 :** icônes vectorielles SVG colorées (`NavIcons`, pastille blanche arrondie `bg-white/95` sur fond `#62a6a7`) pour chaque entrée de la barre latérale ; toasts de succès fermables (`ToastBanner` : bouton ×, auto-fermeture 6 s en pause au survol/focus, bouton « Afficher dans le dossier » via le plugin opener `revealItemInDir`, package JS `@tauri-apps/plugin-opener`) ; centre de notifications par cloche en barre supérieure (`NotificationCenter` + `src/lib/notifications.ts`, « lu » persisté en `localStorage` par utilisateur) ; badges Rôle/Mode actif déplacés en barre d’état basse. **V0.4.1 :** icônes latérales SVG blanches/pastel directement sur fond transparent (`bg-transparent`, aucun fond blanc ni pastille) sur `#62a6a7` ; shell Flexbox fixe (racine `h-screen flex flex-col overflow-hidden`, barre supérieure `shrink-0 z-30`, zone principale `flex-1 flex min-h-0 overflow-hidden`, colonne latérale `w-64 shrink-0 h-full flex flex-col overflow-y-auto`, `<main>` central `flex-1 min-w-0 h-full overflow-y-auto` seul défilant) ; liste Administration sans clignotement (chargement `adminListUsers` à dépendances primitives de session stables, `ctx` mémoïsé, rafraîchissements silencieux conservant les lignes affichées). **V0.4.2 :** menu latéral gauche repliable vers la gauche (bouton chevron `‹`/`›` en tête de colonne, `sidebar.collapse`/`sidebar.expand`, état persisté en `localStorage` `nexus-fleet-sidebar-collapsed`) — mode étendu `w-64` (icône + libellé) ↔ mode compact `w-16` (`transition-all duration-200`, titres/libellés masqués, icônes centrées sur fond transparent avec infobulle `title`, badge conflits en pastille sur l'icône) ; l'entrée **Organisation** quitte la rubrique *Gestion* pour l'onglet **« Organisation & Identité »** de la page Administration (face à **« Utilisateurs & Droits (RBAC) »**) ; le bouton **Se déconnecter** du pied de sidebar est remplacé par le bouton **« Quitter ✕ »** (`auth.quit`, croix `text-red-500`) tout à droite de la barre supérieure, juste après le bouton rond `?` — le pied de sidebar ne conserve que **Profil** (accessible aussi en mode replié via son icône). **V0.4.3 :** correction de la perte de focus à la frappe dans toutes les modales de formulaire (`ModalDialog` : effet d'auto-focus dépendant de `[onClose]` relancé à chaque frappe par les `onClose` inline des appelants, focalisant le bouton ✕ de l'en-tête — corrigé par un ref `onClose` toujours à jour, un écouteur Échap abonné une seule fois au montage et un auto-focus uniquement initial sur le premier champ du corps hors boutons/désactivés, à défaut conteneur `tabIndex={-1}` ; champs utilisateur extraits en composant module `UserFields` à identité stable dans `Administration`, `onClose` stabilisés en `useCallback`) — saisie continue fluide sur « + Nouvel utilisateur », Modifier, Réinitialiser le mot de passe et toutes les modales CRUD (`CrudForm`/`ModalDialog`), couverte par le test de non-régression `ModalDialog.test.tsx` (Vitest jsdom).

\* \*\*Sécurité des secrets :\*\* Aucun secret en clair sur disque ; utilisation systématique du \*\*Gestionnaire d'identifiants Windows\*\* (`keyring`).

\* \*\*Identifiant application (Tauri) :\*\* `com.synir.nexusfleet` — produit **Nexus Fleet**, paquets `nexus-fleet`, coffre local `nexusfleet.nxdb`, service Keyring `nexus-fleet`, base PostgreSQL par défaut `nexusfleet`.



\### 2.2 Les 3 modes de connexion sur un trait Rust unifié (`FleetDataStore`)

Toute la logique métier s'appuie sur une interface d'abstraction unique `FleetDataStore` sélectionnable sur l'écran de démarrage :



| Mode de connexion | Authentification \& Contrôle d'accès | Backend de données \& Temps réel | Cas d'usage cible |

| :--- | :--- | :--- | :--- |

| \*\*1. Mode Local (Offline)\*\* | Compte local (hachage \*\*Argon2id\*\* + RBAC) + clé maître 256 bits dans `keyring`. | Base SQLite embarquée (`rusqlite`) persistée atomiquement en coffre chiffré \*\*AES-256-GCM\*\* (`nexusfleet.nxdb`), pièces jointes chiffrées individuellement. | Usage mono-poste, collectivités sans serveur, évaluation Open Source immédiate. |

| \*\*2. Mode PostgreSQL (Online)\*\* | Compte applicatif (\*\*Argon2id\*\* + RBAC) + profils de connexion sauvegardés sans mot de passe (`keyring`). | Serveur \*\*PostgreSQL\*\* direct via TLS natif Windows (\*\*Schannel\*\*), migrations SQL automatiques, pièces jointes en `BYTEA`, temps réel `LISTEN / NOTIFY`. | Déploiement multi-postes souverain sur infrastructure interne ou cloud (Neon, Supabase, Docker). |

| \*\*3. Mode Microsoft 365 / Entra ID\*\* | Authentification unique SSO via \*\*Microsoft Entra ID\*\* (OAuth 2.0 + PKCE, jetons rafraîchis et isolés dans `keyring`). | \*\*Microsoft Lists\*\* (via \*\*Microsoft Graph API\*\* REST) sur le site SharePoint de l'organisation + bibliothèques SharePoint pour les pièces jointes + gestion des conflits via `ETag` (`If-Match`). | Intégration native dans un tenant M365 existant sans serveur SQL dédié. |



\### 2.3 Profils utilisateurs et droits (RBAC)

Les droits sont appliqués côté backend Rust (et hérités des permissions SharePoint en mode Entra ID) :

1\. \*\*Administrateur (DSI) :\*\* Gestion des comptes locaux/PostgreSQL, configuration des connexions (Entra ID, PostgreSQL, connecteur télémétrie OBD, SMTP/Graph mail), sauvegardes et journaux d'audit. **V0.3.5 :** la gestion des utilisateurs est une **page Administration dédiée** (CRUD complet : création, modification, réinitialisation de mot de passe Argon2id, suppression définitive avec confirmation floutée), accessible via l'entrée **⚙️ Administration** tout en bas de la colonne latérale gauche, visible uniquement pour le rôle Administrateur — aucun bandeau permanent sur les vues métier. Garde-fous Rust : acteur `Role::Admin` actif relu en BDD, auto-suppression/auto-déclassement/auto-désactivation interdits, protection du dernier administrateur actif. **V0.4.2 :** la page Administration devient à **deux onglets** — **`Utilisateurs & Droits (RBAC)`** et **`Organisation & Identité`** (fiche d'identité de l'organisation déplacée depuis l'ancienne entrée « Organisation » de la barre latérale, même persistance `localStorage` `nexus-fleet-org`) — regroupant toute la configuration globale au même endroit, toujours réservée au rôle Administrateur.

2\. \*\*Gestionnaire de flotte (Agent référent) :\*\* Accès complet en lecture/écriture (création/modification véhicules, prestataires, entretiens, factures, sinistres, règles d'alertes, résolution des conflits Outlook, exports).

3\. \*\*Direction (DST / DGS) :\*\* Accès en lecture seule au tableau de bord synthétique, aux rapports financiers et au plan de renouvellement pluriannuel ; destinataire des alertes critiques de niveau 2 et 3.

4\. \*\*Chefs d'équipe / Agents terrain :\*\* Consultation des fiches véhicules, saisie du kilométrage, validation des check-lists de sécurité, signalement d'anomalie/panne, et pointage dépôt optionnel.


\*\*Profil personnel self-service (V0.4.0) :\*\* page **Profil** (`ProfilPage`, entrée en pied de barre latérale avec le nom connecté, sous Administration) ouverte à tous les rôles : consultation/édition de ses propres coordonnées (nom affiché, prénom, nom, téléphone, service/unité, site, fonction, signature/notes — 7 champs optionnels ajoutés au modèle `User`, migration SQLite idempotente et `ADD COLUMN IF NOT EXISTS` PostgreSQL) et changement de mot de passe local (vérification ancien mot de passe + hachage Argon2id côté Rust). Identité résolue côté Rust (`resolve_self`), whitelist `apply_profile_personal` ignorant email/username/rôle/statut/mot de passe ; en Entra SSO, profil synthétique en lecture seule.


\---



\## 3. PÉRIMÈTRE FONCTIONNEL DÉTAILLÉ (3 BLOCS DE DÉVELOPPEMENT)



\### BLOC 1 — Authentification, Socle \& Administration

\* Écran d'accueil permettant de choisir et configurer l'un des \*\*3 volets d'authentification\*\* (Local chiffré AES-256-GCM, PostgreSQL TLS Schannel, Microsoft Entra ID / Lists).

\* Assistant de premier lancement (création du compte Administrateur initial en mode Local/PostgreSQL ou enregistrement des paramètres Tenant/Client ID/Site SharePoint en mode Entra ID).

\* Gestion des utilisateurs et attribution des 4 rôles RBAC (Admin, Gestionnaire, Direction, Agent terrain) avec protection contre l'auto-désactivation.

\* Outil de \*\*Migration intégrée\*\* (`Local → PostgreSQL` et `Local → Microsoft Lists`) permettant de démarrer hors-ligne puis de basculer les données sans perte.

\* Fiche d'identité de l'organisation (collectivité/entreprise, coordonnées DSI, paramètres de conformité RGPD/CNIL).



\---



\### BLOC 2 — Cœur Métier : Gestion de Parc, Télémétrie \& Interopérabilité



\#### 2.1 Référentiel des véhicules et engins

Fiche complète par véhicule/remorque (identifiants UUID compatibles SQLite, PostgreSQL et Microsoft Lists) :

\* \*\*Identification :\*\* Immatriculation, numéro de parc interne, marque, modèle, VIN, photo du véhicule, identifiant boîtier OBD (optionnel).

\* \*\*Catégorie et affectation :\*\* Poids Lourd (PL / benne), Véhicule Utilitaire Léger (VUL), Véhicule Léger (VL), Remorque immatriculée, Engin spécial ; usage « Véhicule de service partagé » (avec adresse e-mail de la ressource Outlook associée) ou « Véhicule attitré / métier » (collecte, voirie, espaces verts, portage de repas, transport).

\* \*\*Données administratives :\*\* Date de 1re mise en circulation, date et mode d'acquisition (achat, leasing/LLD, contrat d'entretien inclus), valeur d'achat/loyer, service affectataire, pièces jointes numériques (carte grise, attestation d'assurance, contrat).

\* \*\*Données techniques :\*\* Énergie (diesel, essence, électrique, hybride, GNV), kilométrage actuel (ou heures moteur), capacité réservoir/batterie, périodicité de révision (en km et/ou mois).



\#### 2.2 Suivi des entretiens externalisés, sinistres et TCO

\* \*\*Annuaire des prestataires :\*\* Garages, concessionnaires, centres CT et organismes de contrôle (coordonnées, spécialités, contrats).

\* \*\*Carnet d'entretien numérique :\*\* Interventions préventives et curatives (dates de dépôt et de restitution réelle/estimée, kilométrage, nature des travaux, prestataire, montant devis, coût réel TTC, pièces jointes devis/OR/factures).

\* \*\*Suivi des sinistres \& anomalies :\*\* Déclaration d'incident/panne depuis le terrain, suivi d'immobilisation, coûts de remise en état et franchises.

\* \*\*Calcul automatique du TCO :\*\* Coût total de possession et coût de maintenance externe par véhicule, par service et par an (amortissement/loyer + carburant + entretien + assurance + sinistres).



\#### 2.3 Suivi des équipements de sécurité obligatoires

\* \*\*Check-list personnalisable par catégorie de véhicule :\*\* Gilet haute visibilité, triangle, constat amiable, ampoules/fusibles, trousse de premiers secours (date de péremption), extincteur (date de vérification annuelle), équipements spécifiques (hayon, grue, chronotachygraphe).

\* \*\*Traçabilité :\*\* Historique des contrôles périodiques (date, agent contrôleur, statut conforme/non conforme) alimentant directement le moteur d'alertes.



\#### 2.4 Interconnexion native avec Outlook \& gestion des conflits (VL de service)

\* \*\*Lecture des disponibilités :\*\* Synchronisation via Microsoft Graph API avec les agendas de ressources Outlook dédiés aux VL partagés et calcul du taux d'occupation annuel.

\* \*\*Blocage automatique garage / immobilisation :\*\* La planification d'un rendez-vous prestataire ou le passage en statut « Immobilisé / En panne » crée automatiquement un événement bloquant (« Occupé ») dans l'agenda Outlook du véhicule.

\* \*\*Arbitrage des conflits :\*\*

&#x20; \* \*Cas 1 (Entretien programmé) :\* Détection avant validation d'une réservation agent existante (affichage du nom et des horaires) ; choix de décaler ou de forcer avec notification e-mail automatique à l'agent pour reporter sa réservation.

&#x20; \* \*Cas 2 (Immobilisation d'urgence) :\* Priorité absolue, blocage immédiat sur la durée estimée et envoi d'une alerte e-mail prioritaire aux agents impactés (gestionnaire en copie).

&#x20; \* \*Cas 3 (Prolongation / retard garage) :\* Extension automatique du blocage Outlook lors de la mise à jour de la date de restitution et notification des nouveaux conflits.



\#### 2.5 Télémétrie boîtier OBD, suivi carburant \& conformité CNIL (Module OurFleet)

Installation sans atelier via boîtier sur la prise diagnostic (OBD-II) ou import/connecteur API télématique :

\* \*\*Position \& historique des trajets :\*\* Visualisation cartographique de la position des véhicules en service et historique horodaté des trajets (utile pour justifier d'une intervention de collecte/voirie ou répondre à un usager).

\* \*\*Conformité CNIL intégrée (Vie privée des agents) :\*\* Interrupteur individuel \*\*« Géolocalisation active / coupée »\*\* véhicule par véhicule, et plages horaires automatiques de coupure hors temps de service afin d'empêcher tout suivi en dehors des heures de travail.

\* \*\*Indicateurs d'exploitation :\*\* Relevé kilométrique automatique, suivi des pleins et de la consommation moyenne ($L/100\\text{ km}$ ou $kWh/100\\text{ km}$), détection des excès de vitesse et coût kilométrique réel par véhicule.



\#### 2.6 Pointage optionnel des équipes au dépôt (Badge / QR Code)

\* Module activable à la demande pour enregistrer les prises et fins de service des équipes au dépôt par scan de \*\*badge (RFID/NFC) ou QR code\*\* sur poste/tablette fixe.

\* \*\*Garantie de confidentialité :\*\* Enregistrement strictement limité à l'horodatage et à l'affectation dépôt/véhicule — \*\*aucune donnée de géolocalisation personnelle des agents n'est collectée ni stockée\*\*.



\#### 2.7 Aide à la décision, plan de renouvellement \& exports

\* \*\*Critères de vétusté paramétrables :\*\* Seuils d'âge (ex. > 10 ans), de kilométrage (ex. > 150 000 km) ou de ratio coût annuel d'entretien / valeur d'acquisition.

\* \*\*Projection pluriannuelle (3 à 5 ans) :\*\* Identification des véhicules à remplacer, estimation budgétaire, croisement avec les obligations de verdissement des flottes publiques (\*\*loi LOM\*\*) et les taux d'utilisation Outlook (détection des véhicules sous-utilisés).

\* \*\*Tableau de bord visuel \& Exports :\*\*

&#x20; \* Vue synthétique par code couleur : \*\*Vert\*\* (Conforme/Opérationnel), \*\*Orange\*\* (Échéance < 30 j ou < 1 500 km / RDV prévu), \*\*Rouge\*\* (Critique / Échéance dépassée / En panne / Alerte vol), \*\*Bleu/Gris\*\* (Immobilisé au garage).

&#x20; \* Exports prêts à présenter en \*\*Excel (`.xlsx`)\*\*, \*\*CSV\*\* (comptabilité) et \*\*PDF\*\* (fiches véhicules, bilans direction, justificatifs d'intervention).



\---



\### BLOC 3 — Moteur d'Alertes, Escalade Hiérarchique \& Sécurité Anti-Vol



\#### 3.1 Règles d'échéances réglementaires et techniques

Calcul automatique des prochaines échéances selon la catégorie du véhicule :

\* \*\*Contrôle Technique (CT) :\*\* Tous les 2 ans pour les VL (après 4 ans), annuel pour les VUL (visite complémentaire pollution), annuel pour les PL et remorques > 3,5 t (Mines / VGP).

\* \*\*Contrôles spécifiques :\*\* Hayons élévateurs, grues auxiliaires, chronotachygraphes, limiteurs de vitesse, extincteurs et trousses de secours.

\* \*\*Entretiens périodiques \& Assurances :\*\* Suivi par date anniversaire (rappel systématique \*\*30 jours avant l'échéance\*\*) et par seuil kilométrique.



\#### 3.2 Escalade hiérarchique graduée (Notifications natives + E-mail)

Diffusion dans le centre de notifications in-app, via toasts bureau in-app (J-7/Jour J/OBD, dédupliqués ; pas de permission Tauri `notification` — voir note §5.4) et par e-mail (via Microsoft Graph API ou SMTP configuré) :

1\. \*\*Niveau 1 — Anticipation (J-60 et J-30, ou 1 500 km avant échéance) :\*\* Notification et e-mail de rappel au \*\*Gestionnaire de flotte\*\* pour planifier le rendez-vous prestataire.

2\. \*\*Niveau 2 — Vigilance élevée (J-15 et J-7, ou 500 km avant échéance) :\*\* Alerte au \*\*Gestionnaire de flotte\*\* avec mise en copie automatique du \*\*Directeur des Services Techniques (DST)\*\* si aucun rendez-vous garage n'est saisi.

3\. \*\*Niveau 3 — Seuil critique atteint ou dépassé (Jour J puis rappel hebdomadaire) :\*\* Alerte rouge officielle au \*\*Gestionnaire de flotte\*\*, au \*\*DST\*\* et au \*\*Directeur Général des Services (DGS)\*\* précisant l'immatriculation, la nature du défaut et la recommandation d'immobilisation immédiate.



\#### 3.3 Alertes de sécurité \& anti-vol en temps réel (Télémétrie)

Déclenchement d'une alerte critique immédiate (bandeau rouge in-app + notification Windows + e-mail/alerte astreinte) en cas de :

\* \*\*Débranchement suspect du boîtier OBD\*\* (perte d'alimentation ou arrachement hors plage d'intervention garage).

\* \*\*Baisse brutale du niveau de carburant\*\* à l'arrêt (détection de siphonnage / vol de carburant).

\* \*\*Plein de carburant suspect\*\* (volume supérieur à la capacité du réservoir ou incohérence avec la géolocalisation du véhicule).

\* \*\*Mouvement du véhicule hors plage autorisée\*\* (si la géolocalisation est active et qu'une plage d'alerte nocturne/week-end est configurée).



\---



\## 4. FEUILLE DE ROUTE EN 3 BLOCS \& CONTRÔLES QUALITÉ



| Jalon | Périmètre technique | Livrables à valider avant passage au bloc suivant |

| :--- | :--- | :--- |

| \*\*Bloc 1\*\* | \*\*Authentification (3 modes), Socle Tauri v2, Trait `FleetDataStore` \& RBAC\*\* | Écran de démarrage avec choix Local AES-256 / PostgreSQL TLS / Entra ID + Lists, gestion des 4 profils utilisateurs, bilinguisme FR/EN, thèmes Clair/Sombre et migration de données. |

| \*\*Bloc 2\*\* | \*\*Cœur Métier : Parc, Entretiens, Outlook, Télémétrie CNIL, Pointage \& Exports\*\* | CRUD complet véhicules/prestataires/entretiens/équipements, calendrier Outlook avec gestion des conflits, carte/historique trajets avec coupe-circuit CNIL, pointage QR/badge dépôt, TCO, plan LOM et exports `.xlsx`/PDF. |

| \*\*Bloc 3\*\* | \*\*Moteur d'Alertes, Escalade J-60→Jour J \& Anti-vol OBD\*\* | Règles réglementaires automatiques, escalade e-mail Gestionnaire → DST → DGS, alertes débranchement OBD / siphonnage carburant et notifications bureau. **v1.0.0 ✅ Livré.** |



\### Contrôles qualité obligatoires à chaque étape Cline

1\. `npm run typecheck` : zéro erreur TypeScript.

2\. `npm run lint` : zéro erreur de lint.

3\. `cargo check --manifest-path src-tauri/Cargo.toml` : compilation Rust propre.

4\. `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings` : zéro avertissement Clippy.

5\. `cargo test --manifest-path src-tauri/Cargo.toml` : tests unitaires passants (chiffrement, RBAC, règles d'échéances, conflits Outlook).

6\. Aucun secret, jeton ou identifiant codé en dur dans le dépôt Git.

---

## 5. MODÈLE DE DOMAINE UNIFIÉ v0.2.0 — LISTES SHAREPOINT FLEET EXISTANTES

Le schéma réel des listes SharePoint FLEET est la référence métier. Nexus Fleet l'aligne en
**1:1** sur les 3 backends (`FleetDataStore::fleet_list` / `fleet_upsert` / `fleet_delete`,
`fleet_sync_status`, `unified_vehicles`) : SQLite AES-256-GCM (coffre `nexusfleet.nxdb`),
PostgreSQL TLS Schannel, et Microsoft Graph API (Microsoft Lists).

### 5.1 Listes métier (10) + référentielles (2) + tables techniques (2)

| Clé trait | Titre SharePoint | Modèle Rust / TS |
| :--- | :--- | :--- |
| `compteur` | `COMPTEUR VÉHICULES` | `CompteurVehicule` |
| `specs` | `SPÉCIFICATIONS VÉHICULE` | `SpecsVehicule` |
| `entretiens` | `ENTRETIENS VÉHICULES` | `EntretienVehicule` |
| `echeances` | `ÉCHÉANCES ET CONTRÔLES` | `EcheanceControle` |
| `relevesKm` | `RELEVÉS KM` | `ReleveKm` |
| `consommationsCarb` | `CONSOMMATIONS CARBURANT` | `ConsommationCarb` |
| `cartesCarb` | `CARTES CARBURANT` | `CarteCarb` |
| `sinistres` | `SINISTRES VÉHICULES` | `SinistreVehicule` |
| `equipementsSec` | `ÉQUIPEMENTS SÉCURITÉ VÉHICULES` | `EquipementSecVehicule` |
| `conflitsOutlook` | `CONFLITS OUTLOOK` | `ConflitOutlook` |
| `agents` | `AGENTS` (alias `COMPTEUR AGENTS`) | `Agent` |
| `fournisseurs` | `FOURNISSEURS` (alias `PRESTATAIRES`) | `Fournisseur` |
| (technique) | table `telemetrie_obd` | `TelemetryObdRecord` (OBD, coupe-circuit CNIL `cnil_suppressed`) |
| (technique) | table `pointage_depot` | `DepotCheckinRecord` (badge/QR, horodatage + dépôt/véhicule uniquement, zéro géolocalisation agent) |

### 5.2 Valeurs de colonnes `Choix` (enums fortement typés)

- `CompteurVehicule.service` (**V1.1.1**) : champ libre avec suggestions (`datalist`) reprenant les anciennes valeurs (Rando, Chantier insertion, OM, Bâtiment Noël, Bâtiment Hervé, Jeunesse - RPE2, Général, Jeunesse - Tupac, Jeunesse - Laurent) ; seul champ requis du schéma Compteur (`requiredFields: ["service"]`).
- `CompteurVehicule.budget` (**V1.1.1**) : champ libre avec suggestions (`datalist`) reprenant les anciennes valeurs (Budget général, Rando, Chantier insertion, OM, Voirie, RPE 2, Jeunesse) ; vaut « Budget général » par défaut lorsqu'il est vide à l'enregistrement.
- `SpecsVehicule.categorie` : Véhicule de moins de 3T5, Véhicule de plus de 3T5, Remorques & semi-remorques, Engins immatriculés ou non.
- `SpecsVehicule.energie` : Essence, Diesel, Électrique, Hybride, GNR, Aucune, Autre (V0.3.8 ; ancien libellé « Autre (GPL…) » relu via alias serde/TSV).
- `SpecsVehicule.genre` : VP, CTTE, Engin de chantier, Camion, Remorque, Tracteur, TRA.
- `SpecsVehicule.type_vehicule` : Voiture, 4x4, Minibus, Utilitaire, Tractopelle, Camion benne, BOM, Pelle à pneu, Porte engin, Remorque, Plateau, Compacteur/rouleau, Broyeur, Tracteur agricole, Tracteur fauchage, Chenillette/dameuse (V0.3.8 ; ancien libellé fautif « Comptacteur/rouleau » relu via alias serde/TSV).
- `SpecsVehicule.statut` : En circulation, Immobilisé, Hors Service/Panne, Vendu ; `mode_acquisition` : Achat comptant, Leasing, Contrat entretien, Occasion.
- Extensions `SpecsVehicule` : `obd_device_id`, `cnil_geo_enabled`, `service_hours_start`, `service_hours_end` (CNIL/OBD).
- `EntretienVehicule.type_intervention` : Préventif, Curatif.
- `EcheanceControle.type_controle` : CT, Mines, VGP, Hayon, Tachygraphe.
- `ReleveKm.source` : Manuelle, Réservation, Entretien, Carburant.
- `CarteCarb.types_carb` : Essence, Gasoil, GNR, GPL.
- `SinistreVehicule.statut_dossier` : Ouvert, En cours, Clos.
- `ConflitOutlook.origine` : Entretien programmé, Immobilisation / Panne, Prolongation garage ; `statut_conflit` : À traiter, Agent notifié, Résolu.
- `SpecsVehicule.reference` (**V0.3.7, obligatoire**) : colonne n°1 de la grille SharePoint `SPÉCIFICATIONS VÉHICULE`. L'ordre d'import presse-papier (mapping positionnel sans en-tête) est aligné sur la grille Lists : #1 Référence → #2 Titre → #3 Immat. → #4 Catégorie → #5 Marque → #6 Version → #7 Énergie → #8 Genre → #9 Type → #10 Mise en circulation → #11 Pneus → #12 VIN → #13 Code certif. → #14 Valeur HT → #15 Commentaire → #16 Statut → #17 Date acquisition → #18 Mode acquisition → #19 Agenda Outlook → #20 Périodicité km ; **V0.3.8 : périmètre positionnel limité à #20** — toute colonne au-delà (#21+, tabulation traînante SharePoint) est mappée par défaut sur « — Ignorer cette colonne — » (mapping manuel toujours possible, et mapping explicite par en-tête inchangé, #21 `periodRevMois` restant sélectionnable). Extensions OBD/CNIL ensuite. Rétrocompatibilité des payloads sans référence : `#[serde(default)]` (Rust), migration SQLite idempotente (`PRAGMA table_info` + `ALTER TABLE`), PostgreSQL `ADD COLUMN IF NOT EXISTS`, mapping Graph `Reference` → `reference`. Le sélecteur Véhicule de la modale Compteur affiche « Référence — Titre (Immat.) ».
- **Références auto-générées immuables (V1.1.1)** : champ `reference` présent en tête des 12 schémas FLEET, format `<PREFIXE><CODE><SEQUENCE>` (séquence = max existant + 1, repli 0 ; préfixe majuscules alphanumériques défaut `HTCPT` ; digits 2–5 défaut 4 ; codes SV specs, CV compteur, EV entretiens, FR fournisseurs, CR échéances, ES équipements de sécurité, CC cartes carburant, CO consommations, KM relevés km, SN sinistres, CF conflits Outlook, AG agents). Règles appliquées côté Rust à chaque écriture (`apply_reference_rules` dans `lib.rs`, moteur pur `references.rs`, miroir TS `src/lib/references.ts`) : génération si vide, unicité insensible à la casse, immuabilité en mise à jour (référence différente rejetée ; vide → précédente restaurée), alias synchronisés (`refId` compteur, `referenceAgent` agents ; lecture par `reference_of` avec replis sur les alias). Configuration organisation persistée dans `appSettings` (document `organization-config`) via `bloc3_list`/`bloc3_upsert`, écriture Admin/Gestionnaire (`require_write("appSettings")`) ; en mode Entra/Graph, repli mémoire de session Bloc 3 (aucune liste SharePoint). `appSettings` est multi-documents par `id` (`escalation-settings`, `organization-config`) sur les 3 stores.
- **Import CSV par fichier (V1.1.1, remplace l'import presse-papier)** : modale `CsvImportModal` + moteur `src/lib/csv.ts` — sélection/glisser-déposer, modèle téléchargeable par liste (BOM, `;`), détection du délimiteur (`;`, `,`, tabulation) sur la première ligne non vide (guillemets ouverts uniquement en début de cellule), mapping par nom si en-tête détecté sinon positionnel, aperçu avec conversions type et résolution des lookups, génération séquentielle des références vides et détection des doublons ; le backend revalide génération/unicité ligne par ligne (`fleet_import_cmd`). `PasteImport.tsx` supprimé ; `tsv.ts` conservé pour ses lookups/tests.
- **Suppression multiple (V1.1.1)** : cases à cocher (`BulkSelection.tsx`) sur toutes les listes FLEET et le tableau des utilisateurs Administration ; confirmation `BulkDeleteConfirmModal`. Backend `fleet_delete_batch_cmd` : RBAC vérifié une fois (`require_write` sur la liste), boucle séquentielle (échec partiel possible, pas d'atomicité multi-store).
- Tolérances d'import TSV (V0.3.7 + V0.3.8, moteur conservé pour `tsv.ts`/tests) : cellules quotées multi-lignes (RFC 4180) ; `<br>`/`<br/>`/`<br />` → saut de ligne dans les textes (ex. `commentaire`) ; alias de choix SharePoint `HS / Panne` → `Hors Service/Panne` ; dates `JJ/MM/AAAA`, `AAAA-MM-JJ` et ISO complet (`2006-09-21T22:00:00Z` → `2006-09-21` pour les champs `date` jour) ; détection d'en-tête stricte (repères `reference`/`immat`/…), jamais de confusion avec une ligne de données commençant par Référence/Titre/Immat. **V0.3.8** : toute cellule ne contenant que `;`, `-`, `—`, `null`, `undefined`, `N/A` ou des espaces est traitée comme **vide** (`isEmptyCell`, avant toute validation de date/nombre/booléen/choix/lookup) — plus jamais « date illisible « ; » » ; les anciens libellés `Autre (GPL…)` → `Autre` et `Comptacteur/rouleau` → `Compacteur/rouleau` sont normalisés à l'import et relus côté Rust via alias serde.


Toute valeur `Choix` inconnue est désérialisée en `Unknown` (serde `#[serde(other)]`) pour ne jamais bloquer la lecture d'une liste réelle.

### 5.3 Connecteur Microsoft Lists (`graph_lists_store.rs`)

Découverte dynamique par titre sur le site configuré (`GET /sites/{site-id}/lists`, comparaison normalisée insensible à la casse, alias `COMPTEUR AGENTS` / `PRESTATAIRES`), lecture des colonnes (`GET /lists/{list-id}/columns`) pour mapper `internalName` (ex. `Ref_x0020ID`, Lookup `…Id` → `LookupValue`), lecture/écriture `$expand=fields` avec pagination `@odata.nextLink`, concurrence `If-Match` / `ETag` sur PATCH, et cache mémoire des référentiels `AGENTS` / `FOURNISSEURS`. En mode Entra ID, la vue diagnostic affiche directement les compteurs réels SharePoint dès la connexion. **Bloc 3 (v1.0.0) :** l'historique d'alertes, le journal CNIL et les réglages d'escalade n'ont **pas** de liste SharePoint dédiée — accès via `bloc3_list` / `bloc3_upsert` du trait `FleetDataStore`, repli **mémoire de session** en mode Entra (le cache reste la source des cycles de la session, aucune écriture Graph pour ces clés) ; `FLEET_LISTS` (12 listes) inchangé.

### 5.6 Mises à jour automatiques signées (V1.1.0)

Auto-updater **Tauri v2** (`tauri-plugin-updater` + `@tauri-apps/plugin-updater`, signatures **Minisign**) pointant sur GitHub Releases (`https://github.com/miplo/NexusFleet/releases/latest/download/latest.json`, `bundle.createUpdaterArtifacts: true`, clé publique dans `tauri.conf.json` → `plugins.updater.pubkey`). Vérification **silencieuse au démarrage** (`check()` encapsulé dans un `try/catch` non bloquant : hors-ligne ou clé pas encore renseignée = aucun blocage), pastille **« Mise à jour vX.Y.Z disponible »** en barre supérieure et panneau **Administration → À propos & Mises à jour** (bouton « Vérifier les mises à jour »). Avant `downloadAndInstall()`, la commande IPC **`backup_vault_before_update(mode)`** copie atomiquement le coffre local `nexusfleet.nxdb` vers `nexusfleet.nxdb.pre-update.bak` en mode **Local** (store fermé au préalable, `-wal`/`-shm` exclus) et retourne un statut propre sans blocage en mode **PostgreSQL / Microsoft 365** ; un échec de sauvegarde abandonne l'installation. Progression temps réel (`Started`/`Progress`/`Finished`, `contentLength`/`chunkLength`), puis redémarrage propre (`tauri-plugin-process`). Release : `.github/workflows/release.yml` sur tags `v*` (`tauri-apps/tauri-action@v0`, `includeUpdaterJson: true`, `releaseDraft: false`, secrets `GITHUB_TOKEN` / `TAURI_SIGNING_PRIVATE_KEY` / `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`, publication de `latest.json` + `.sig`). **V1.1.0 :** alignement SemVer complet `1.1.0` (`package.json`, `src-tauri/Cargo.toml` + `Cargo.lock`, `src-tauri/tauri.conf.json`) et version affichée **dynamiquement** dans l'application (`getVersion()` depuis `@tauri-apps/api/app`, repli sur `package.json` hors Tauri — `src/lib/updater.ts` → `useAppVersion()`) : plus aucune version en dur dans la barre d'état basse ni dans l'écran À propos/Mises à jour.

### 5.4 Vue explorateur & diagnostic

Après connexion, la vue affiche l'état de synchronisation des 12 listes (nombre d'éléments **chargés** par liste depuis SQLite, PostgreSQL ou Microsoft Lists, avec message d'erreur par liste) et le parc unifié `COMPTEUR VÉHICULES` croisé avec `SPÉCIFICATIONS VÉHICULE` (`vehiculeSpecId` puis `refVehiculeCompteurId`). **V0.3.6 :** règle « 1 domaine = 1 page = 1 tableau = 1 modale » — page **Parc véhicules** = Spécifications seule (`+ AJOUT VÉHICULE`, modale specs), nouvelle page **Compteur véhicules** juste sous Parc (`+ AJOUT COMPTEUR`, modale compteur avec sélecteur Véhicule → Spécifications) ; l'ancienne fiche unifiée fusionnée est supprimée. Switch de langue segmenté **FR | EN** (pilule, `i18n.changeLanguage` + `localStorage`) sur l'écran de connexion et la barre supérieure, entre « Se déconnecter » et « Thème ». **V0.3.9 :** le sélecteur de thème est lui aussi segmenté en pilules **Clair | Sombre | Système** (`ThemeSwitch`, même barre supérieure) ; l'ensemble des tableaux (listes génériques `CrudTable`, Parc, Compteur, Administration, LOM, explorateur et aperçu d'import) propose le tri par chevrons et les filtres dynamiques décrits au §2.1. **V0.4.0 :** le bouton « Se déconnecter » quitte la barre supérieure pour le pied de la colonne latérale (bloc Profil/Déconnexion, §2.3) ; la cloche de notifications prend place juste avant « ? » et navigue vers `parc`/`echeances`/`conflits` au clic ; les badges Rôle/Mode actif passent en barre d’état basse (à droite, version à gauche). **V0.4.1 :** la page **Parc véhicules** ne répète plus les 4 cartes KPI ni les 3 graphiques de répartition (réservés au Tableau de bord) — elle démarre sur son en-tête de section, ses boutons (`+ AJOUT VÉHICULE`, `Importer (coller)`), sa barre de filtres et le tableau triable des **Spécifications véhicule** ; la colonne latérale `#62a6a7` reste fixe pendant le défilement du contenu central (shell `min-h-0`/`overflow-hidden`, seul le `<main>` central défile). **V0.4.2 :** le bouton « Se déconnecter » du pied de colonne latérale est remplacé par le bouton **« Quitter ✕ »** en haut à droite de la barre supérieure (juste après `?`, croix rouge `✕` en `text-red-500`) qui déconnecte la session et ramène à l'écran de connexion ; la colonne latérale devient repliable (`w-64` ↔ `w-16`, `transition-all duration-200`, état en `localStorage`), et la fiche **Organisation** migre dans la page Administration (onglet « Organisation & Identité »). **V0.4.3 :** toutes les modales floutées (`ModalDialog`, socle commun Administration/CRUD/import/aide/suppressions) conservent le focus pendant la saisie continue — aucun auto-focus répété sur le bouton ✕ à chaque frappe, auto-focus initial uniquement sur le premier champ du corps (voir §2.1). **Bloc 3 v1.0.0 :** la vue **Alertes & Escalade** (`nav.alertes`, rubrique Opérations) liste l'historique des alertes graduées avec filtres et tri par chevrons, lancement manuel du cycle, aperçu/simulation des e-mails et acquittement justifié ; le centre de notifications (cloche) intègre les alertes Bloc 3 (kind `alert`, navigation `alertes`), avec toast bureau dédupliqué pour J-7/Jour J/OBD, conditionné par l'interrupteur « Notifications bureau » des réglages d'escalade. Aucune permission Tauri `notification` : les notifications bureau sont des toasts in-app.

### 5.5 Bloc 3 (v1.0.0) — modèle de persistance & commandes

Alertes graduées, escalade hiérarchique, anti-vol OBD et journal CNIL sont persistés via `bloc3_list` / `bloc3_upsert` (`FleetDataStore`), avec les clés `alertHistory`, `cnilAuditLog`, `appSettings` (singleton) : SQLite dédié (`alert_history`, `cnil_audit_log`, `app_settings` + miroir `fleet_items`), PostgreSQL payload JSONB générique par `list_key`, et repli **mémoire de session** en mode Entra/Graph (cf. §5.3 — aucune liste SharePoint Bloc 3, `FLEET_LISTS` inchangé à 12 listes). Moteur pur et testé : `alerts_engine.rs` (paliers J-60/J-30/J-15/J-7/Jour J, exclusions `Vendu`, RDV garage supprimant l'escalade J-15, déduplication `dedup_key`), `notifier.rs` (résolution des destinataires Gestionnaire→DST→DGS, SMTP clair/STARTTLS/TLS implicite sur le même socket, Graph `Mail.Send`, dry-run + `mailto:`), `obd_security.rs` (jours fériés FR + Pâques, heures de service, détection débranchement/perte de signal/mouvement/chute carburant, verrouillage GPS CNIL et journal d'audit). Commandes IPC : `bloc3_list_alerts`, `bloc3_run_cycle`, `bloc3_acknowledge`, `bloc3_preview_emails`, `bloc3_get_settings`, `bloc3_save_settings`, `bloc3_test_email`, `bloc3_simulate_obd`, `bloc3_list_cnil`, `bloc3_gps_exception` ; écritures réservées Admin/Gestionnaire de flotte (`resolve_role` + `require_write` sur `alertHistory`), identité relue depuis la session. Le mot de passe SMTP ne vit que dans le Gestionnaire d'identifiants Windows (`keyring`).

