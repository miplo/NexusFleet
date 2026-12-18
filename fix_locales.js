// Node.js script to write valid locale JSON files

const fs = require('fs');

// English locale - all keys including quality, pagination, referentials
const enLocales = {
  app: { name: "Nexus Fleet", tagline: "Sovereign vehicle fleet management" },
  theme: { light: "Light", dark: "Dark", system: "System", label: "Theme" },
  lang: { label: "Language", fr: "Français", en: "English" },
  modes: {
    local: { title: "Local vault encrypted AES-256", desc: "Offline mode, embedded SQLite persisted in encrypted vault nexusfleet.nxdb. No server required." },
    postgres: { title: "PostgreSQL server over TLS", desc: "Direct connection via native Windows TLS (Schannel). Password stored in Credential Manager, never on disk." },
    entra: { title: "Microsoft Entra ID / Lists", desc: "SSO OAuth 2.0 + PKCE, tokens in Credential Manager, verified via Microsoft Graph (User.Read, Sites.Selected)." }
  },
  common: {
    username: "Username", password: "Password", displayName: "Display name", connect: "Sign in", test: "Test connection", cancel: "Create", create: "Create", logout: "Sign out", loading: "Loading", openWorkspace: "Open business workspace", empty: "Nothing here", save: "Save", edit: "Edit", delete: "Delete", new: "New", confirmDelete: "Confirm deletion?", search: "Search…", close: "Close", yes: "Yes", no: "No", none: "— None —", records: "records", readOnly: "Read-only", refresh: "Refresh", print: "Print", add: "Add / Create", writable: "Write access", actions: "Actions", confirmDeleteTitle: "Confirm deletion", confirmDeleteBody: "You are about to permanently delete \"{{label}}\". This deletion is final and irreversible.", confirmDeleteBtn: "Confirm deletion", saved: "Saved ✓", deleted: "Deleted ✓", requiredMissing: "Missing required field: {{field}}", referenceLocked: "Auto-generated reference, locked and immutable"
  },
  add: { compteur: "+ ADD COUNTER", specs: "+ ADD VEHICLE", entretiens: "+ ADD MAINTENANCE", echeances: "+ ADD CONTROL", relevesKm: "+ ADD KM READING", consommationsCarb: "+ ADD CONSUMPTION", cartesCarb: "+ ADD FUEL CARD", sinistres: "+ ADD CLAIM", equipementsSec: "+ ADD SAFETY EQUIPMENT", conflitsOutlook: "+ ADD OUTLOOK CONFLICT", agents: "+ ADD AGENT", fournisseurs: "+ ADD PRESTATAIRE" },
  help: { open: "Help — README", title: "Help — README", copy: "Copy README", copied: "Copied ✓" },
  auth: { quit: "Quit" },
  updater: {
    check: "Check for updates", checking: "Checking…", available: "Update v{{version}} available", availableBadge: "Update available", title: "Update available", installedVersion: "Installed version: v{{version}}", newVersion: "New version: v{{version}}", releaseNotes: "Release notes", noNotes: "No release notes published on GitHub Releases.", upToDate: "Nexus Fleet is up to date (v{{version}}).", checkingFailed: "Check failed (offline or public key not configured yet).", install: "Download and install", installing: "Downloading…", restarting: "Restarting…", cancel: "Later", laterHint: "The badge stays visible in the top bar until the update is installed.", backupDone: "Pre-update backup: {{path}}", backupSkipped: "Remote mode (PostgreSQL / Microsoft 365): no local backup required.", backupFailed: "Pre-update backup failed: {{error}}", downloadFailed: "Download/install failed: {{error}}", progress: "{{downloaded}} / {{total}} ({{percent}}%)", progressUnknown: "{{downloaded}} downloaded", aboutTitle: "About & Updates", aboutHint: "Signed update check via GitHub Releases (Minisign). In Local encrypted mode, the vault is backed up automatically (.pre-update.bak snapshot) before installation.", releaseLink: "View the release on GitHub"
  },
  sidebar: { collapse: "Collapse menu", expand: "Expand menu" },
  local: { loginTitle: "Local account", firstAdminTitle: "Create the first Administrator", firstAdminHint: "No account exists in the local vault yet. Create the Administrator (IT) account." },
  postgres: { title: "PostgreSQL profile", host: "Host", port: "Port", database: "Database", ssl: "SSL", savePassword: "Save password in Windows Credential Manager" },
  entra: { title: "Entra ID configuration", tenant: "Tenant ID", client: "Client ID (Public Client / Desktop)", redirect: "Redirect URI", site: "Target SharePoint site URL", start: "Start Microsoft sign-in", code: "Authorization code", exchange: "Exchange code" },
  admin: {
    title: "User administration (RBAC)", pageTitle: "User administration", pageHint: "Full account management: create, edit, reset password and permanently delete accounts.", newUser: "+ New user", createUser: "Create user", displayName: "Display name", usernameEmail: "Username / Email", email: "Email (optional)", role: "Status", active: "Active", disabled: "Disabled", deactivate: "Deactivate", activate: "Activate", password: "Password", filterPlaceholder: "Search (name, username, role, status)…", allRoles: "All roles", allStatuses: "All statuses", you: "You", requiredFields: "Display name and username / email are required.", selfDeactivate: "You cannot deactivate yourself.", selfDemote: "You cannot remove your own Administrator role.", selfDelete: "You cannot delete your own account.", selfProtectionHint: "Your own Administrator role and active status are protected: you cannot demote, deactivate or delete yourself.", lastAdminProtected: "Last active administrator protection: it cannot be demoted, deactivated or deleted.", deleteUserBody: "You are about to permanently delete the \"{{label}}\" account. Account deletion is final and irreversible.", resetPasswordTitle: "Reset password", resetPasswordHint: "The administrator sets a new password (Argon2id hashing on the Rust side).", newPassword: "New password", confirmPassword: "Confirm password", resetPassword: "Reset", passwordRequired: "The new password is required.", passwordMismatch: "Passwords do not match.", passwordResetDone: "Password reset ✓", adminRequired: "Administrators only.", tabsLabel: "Administration sections", tabUsers: "Users & Rights (RBAC)", tabOrganisation: "Organization & Identity", tabAbout: "About & Updates"
  },
  roles: { Admin: "Administrator", FleetManager: "Fleet manager", Direction: "Management", FieldAgent: "Field agent" },
  status: { modeActive: "Active mode", offline: "Offline", connected: "Connected", ready: "Ready" },
  errors: { generic: "An error occurred.", invalidCredentials: "Invalid credentials." },
  session: { welcome: "Welcome", role: "Role" },
  nav: {
    navFleet: "Fleet management", navOps: "Operations", navTech: "Technical & sustainable", navManage: "Management", dashboard: "Dashboard", parc: "Vehicle fleet", compteur: "Vehicle counters", entretiens: "Maintenance", echeances: "Deadlines & equipment", carburant: "Fuel & readings", conflits: "Outlook conflicts", alertes: "Alerts & Escalation", telemetrie: "OBD telemetry", lom: "LOM renewal", referentiels: "Agents & Prestataires", administration: "Administration", profil: "Profile", administrationNote: "Explorer & diagnostics for the 12 connected FLEET lists."
  },
  dashboard: {
    eyebrow: "REAL-TIME FLEET", vehiclesInPerimeter: "vehicles in scope", green: "Compliant", greenHint: "No action required", orange: "Upcoming alerts", orangeHint: "Deadline ≤ 30 d or mileage close", red: "Critical", redHint: "Overdue deadline or km exceeded", blue: "Incomplete", blueHint: "Missing data", urgentDeadlines: "Urgent deadlines (30 d)", conflictsToHandle: "Conflicts to handle", viewConflicts: "View conflicts", overdueDays: "{{n}} d overdue", inDays: "In {{n}} d", tcoByService: "TCO by service (€)", budgetByService: "Vehicles by service", listsLoaded: "Lists loaded", deadlines: "deadlines", kpiTotal: "Total vehicles", kpiAvgKm: "Average km / vehicle", kpiAvailability: "Overall availability (%)", kpiConsumption: "Average consumption (L/100 km)", chartStatus: "Breakdown by status", chartCategory: "Breakdown by category", chartSiteKm: "Cumulative mileage by site"
  },
  fleet: {
    reference: "Reference", allServices: "All services", allBudgets: "All budgets", category: "Category", availability: "Availability", state: "State", budget: "Budget", date: "Date", vehicle: "Vehicle", km: "Current km", tabSheet: "Vehicle sheet", tabCnil: "Rights & CNIL", energy: "Energy", type: "Type", firstRegistered: "First registered", acquisition: "Acquisition", valueHt: "Net value (excl. VAT)", outlookAgenda: "Outlook calendar", revision: "Revision", months: "months", comment: "Comment", specsTitle: "Vehicle specifications", specsHint: "Technical and administrative vehicle record (title/ID, category, brand, version, energy, genre, type, plate, first registration, tyre dimensions, VIN, registration certificate code, ex-VAT value, status, acquisition date and mode, Outlook calendar, km/month revision intervals, comment, CNIL/OBD). No Vehicle specification fields.", compteurTitle: "Vehicle counter", compteurHint: "Counter assignment (ref. ID, vehicle from Vehicle specifications, attachment site, parking, insurance, photo, availability, service, budget). No Vehicle specifications fields."
  },
  csvImport: {
    hint: "Choose a CSV file (;;, , or tab auto-detected): first row is treated as a header when it matches the expected columns (name-based mapping, reordering tolerated), otherwise columns are positional in the order shown. Empty reference = auto-generated sequentially, supplied reference = kept when unique. Dates DD/MM/YYYY or YYYY-MM-DD, numbers \"1 234.56\" accepted, sentinels (;, -, N/A, null… ) treated as empty. Vehicles resolved by reference (HTCPTSV…) or plate, counters by reference."
  },
  quality: {
    title: "Quality", hint: "Quality control", name: "Quality", missing: "Missing quality data", field: { parking: "Parking quality" }, cardHint: "Quality status", open: "Open", fill: "Fill", complete: "Complete", nav: "Quality"
  },
  pagination: {
    pageSize: "Page size", range: "Showing {{start}}-{{end}} of {{total}}", page: "Page {{page}}/{{totalPages}}", first: "First", previous: "Previous", next: "Next", last: "Last"
  },
  referentials: {
    tab: "Referentials", hint: "Manage referential data", sitesRattachement: "Sites de rattachement", parkings: "Parkings", services: "Services", budgets: "Budgets", typesCarburant: "Types de carburant", entryHint: "Sélectionner un élément dans la liste"
  }
};

// French locale
const frLocales = {
  app: { name: "Gestion de flotte souveraine", tagline: "Gestion de flotte de véhicules souverain" },
  theme: { light: "Lumière", dark: "Sombre", system: "Système", label: "Thème" },
  lang: { label: "Langue", fr: "Français", en: "Anglais" },
  modes: {
    local: { title: "Vault local chiffré AES-256", desc: "Mode hors-ligne, SQLite embarqué persisted dans vault chiffré nexusfleet.nxdb. Pas de serveur requis." },
    postgres: { title: "Serveur PostgreSQL sur TLS", desc: "Connexion directe via TLS natif Windows (Schannel). Mot de passe stocké dans Credential Manager, jamais sur disque." },
    entra: { title: "Microsoft Entra ID / Listes", desc: "SSO OAuth 2.0 + PKCE, tokens dans Credential Manager, vérifié via Microsoft Graph (User.Read, Sites.Selected)." }
  },
  common: {
    username: "Utilisateur", password: "Mot de passe", displayName: "Nom d'affichage", connect: "Connexion", test: "Tester la connexion", cancel: "Annuler", create: "Créer", logout: "Déconnexion", loading: "Chargement…", openWorkspace: "Ouvrir l'espace de travail", empty: "Rien ici", save: "Enregistrer", edit: "Modifier", delete: "Supprimer", new: "Nouveau", confirmDelete: "Confirmer la suppression?", search: "Recherche…", close: "Fermer", yes: "Oui", no: "Non", none: "— Aucun —", records: "enregistrements", readOnly: "En lecture seule", refresh: "Rafraîchir", print: "Imprimer", add: "Ajouter / Créer", writable: "Droit d'écriture", actions: "Actions", confirmDeleteTitle: "Confirmer la suppression", confirmDeleteBody: "Vous allez supprimer définitivement \"{{label}}\". Cette suppression est irréversible.", confirmDeleteBtn: "Confirmer la suppression", saved: "Enregistré ✓", deleted: "Supprimé ✓", requiredMissing: "Champ requis manquant: {{field}}", referenceLocked: "Référence auto-générée, verrouillée et immuable"
  },
  add: { compteur: "+ AJOUTER LE COMPTEUR", specs: "+ AJOUTER VÉHICULE", entretiens: "+ AJOUTER MAINTENANCE", echeances: "+ AJOUTER CONTROLE", relevesKm: "+ LIRE LE KM", consommationsCarb: "+ CONSOMMATION CARBURANT", cartesCarb: "+ CARTE CARBURANT", sinistres: "+ DOSSIER DE SINISTRE", equipementsSec: "+ ÉQUIPEMENTS DE SÉCURITÉ", conflitsOutlook: "+ CONFLIT OUTLOOK", agents: "+ AJOUTER AGENT", fournisseurs: "+ PRESTATAIRE" },
  help: { open: "Aide — README", title: "Aide — README", copy: "Copier le README", copied: "Copié ✓" },
  auth: { quit: "Quitter" },
  updater: {
    check: "Vérifier les mises à jour", checking: "Vérification en cours…", available: "Mise à jour v{{version}} disponible", availableBadge: "Mise à jour disponible", title: "Mise à jour disponible", installedVersion: "Version installée : v{{version}}", newVersion: "Nouvelle version : v{{version}}", releaseNotes: "Notes de mise à jour", noNotes: "Notes de mise à jour non publiées sur GitHub Releases.", upToDate: "Nexus Fleet est à jour (v{{version}}).", checkingFailed: "Échec de la vérification (mode hors-ligne ou clé publique non configurée).", install: "Télécharger et installer", installing: "Téléchargement en cours…", restarting: "Redémarrage en cours…", cancel: "Plus tard", laterHint: "La vignette reste visible en haut de l'écran jusqu'à ce que la mise à jour soit installée.", backupDone: "Sauvegarde pré-mise à jour : {{path}}", backupSkipped: "Mode distant (PostgreSQL / Microsoft 365) : aucune sauvegarde locale requise.", backupFailed: "Échec de la sauvegarde pré-mise à jour : {{error}}", downloadFailed: "Échec du téléchargement/installation : {{error}}", progress: "{{downloaded}} / {{total}} ({{percent}}%)", progressUnknown: "{{downloaded}} téléchargés", aboutTitle: "À propos & Mises à jour", aboutHint: "Vérification de mise à jour signée via GitHub Releases (Minisign). En mode local chiffré, la vault est sauvegardée automatiquement (.pre-update.bak) avant installation.", releaseLink: "Voir la publication sur GitHub"
  },
  sidebar: { collapse: "Réduire le menu", expand: "Développer le menu" },
  local: { loginTitle: "Compte local", firstAdminTitle: "Créer le premier Administrateur", firstAdminHint: "Aucun compte n'existe dans la vault locale pour le moment. Créer le compte Administrateur (IT)." },
  postgres: { title: "Profil PostgreSQL", host: "Hôte", port: "Port", database: "Base de données", ssl: "SSL", savePassword: "Enregistrer le mot de passe dans Windows Credential Manager" },
  entra: { title: "Configuration Entra ID", tenant: "ID Tenant", client: "ID Client (Client Public / Bureau)", redirect: "URI de redirection", site: "URL du site SharePoint cible", start: "Démarrer la connexion Microsoft", code: "Code d'autorisation", exchange: "Échange de code" },
  admin: {
    title: "Administration des utilisateurs (RBAC)", pageTitle: "Administration des utilisateurs", pageHint: "Gestion complète des comptes : création, édition, réinitialisation du mot de passe et suppression définitive.", newUser: "+ Nouvel utilisateur", createUser: "Créer un utilisateur", displayName: "Nom d'affichage", usernameEmail: "Utilisateur / Email", email: "Email (optionnel)", role: "Rôle", status: "Statut", active: "Actif", disabled: "Désactivé", deactivate: "Désactiver", activate: "Activer", password: "Mot de passe", filterPlaceholder: "Rechercher (nom, utilisateur, rôle, statut)…", allRoles: "Tous les rôles", allStatuses: "Tous les statuts", you: "Vous", requiredFields: "Le nom d'affichage et l'utilisateur / email sont requis.", selfDeactivate: "Vous ne pouvez pas vous désactiver vous-même.", selfDemote: "Vous ne pouvez pas retirer votre propre rôle d'Administrateur.", selfDelete: "Vous ne pouvez pas supprimer votre propre compte.", selfProtectionHint: "Votre propre rôle d'Administrateur et votre statut actif sont protégés: vous ne pouvez pas le démoter, le désactiver ou le supprimer vous-même.", lastAdminProtected: "Protection de l'administrateur actif dernier: il ne peut pas être démoté, désactivé ou supprimé.", deleteUserBody: "Vous allez supprimer définitivement le compte \"{{label}}\". La suppression de compte est définitive et irréversible.", resetPasswordTitle: "Réinitialiser le mot de passe", resetPasswordHint: "L administrateur définit un nouveau mot de passe (hashing Argon2id du côté Rust).", newPassword: "Nouveau mot de passe", confirmPassword: "Confirmer le mot de passe", resetPassword: "Réinitialiser", passwordRequired: "Le nouveau mot de passe est requis.", passwordMismatch: "Les mots de passe ne correspondent pas.", passwordResetDone: "Mot de passe réinitialisé ✓", adminRequired: "Uniquement pour les administrateurs.", tabsLabel: "Sections d'administration", tabUsers: "Utilisateurs & Droits (RBAC)", tabOrganisation: "Organisation & Identité", tabAbout: "À propos & Mises à jour"
  },
  roles: { Admin: "Administrateur", FleetManager: "Gestionnaire de flotte", Direction: "Direction", FieldAgent: "Agent de terrain" },
  status: { modeActive: "Mode actif", offline: "Hors-ligne", connected: "Connecté", ready: "Prêt" },
  errors: { generic: "Une erreur s'est produite.", invalidCredentials: "Identifiants invalides." },
  session: { welcome: "Bienvenue", role: "Rôle" },
  nav: {
    navFleet: "Gestion de flotte", navOps: "Opérations", navTech: "Technique & durable", navManage: "Gestion", dashboard: "Tableau de bord", parc: "Parc de véhicules", compteur: "Compteurs de véhicules", entretiens: "Maintenance", echeances: "Échéances & équipement", carburant: "Carburant & relevés", conflits: "Conflits Outlook", alertes: "Alertes & Écalation", telemetrie: "Télémétrie OBD", lom: "Renouvellement LOM", referentiels: "Agents & Prestataires", administration: "Administration", profil: "Profil", administrationNote: "Explorer & diagnostics pour les 12 listes FLEET connectées."
  },
  dashboard: {
    eyebrow: "FLOTTE EN TEMPS RÉEL", vehiclesInPerimeter: "véhicules en périmètre", green: "Conforme", greenHint: "Aucune action requise", orange: "Alertes à venir", orangeHint: "Échéance ≤ 30 j ou kilométrage proche", red: "Critique", redHint: "Échéance dépassée ou km dépassé", blue: "Incomplet", blueHint: "Données manquantes", urgentDeadlines: "Échéances urgentes (30 j)", conflictsToHandle: "Conflicts à gérer", viewConflicts: "Voir les conflits", overdueDays: "{{n}} j en retard", inDays: "Dans {{n}} j", tcoByService: "TRC par service (€)", budgetByService: "Véhicules par service", listsLoaded: "Listes chargées", deadlines: "échéances", kpiTotal: "Véhicules totaux", kpiAvgKm: "Moyenne km / véhicule", kpiAvailability: "Disponibilité globale (%)", kpiConsumption: "Consommation moyenne (L/100 km)", chartStatus: "Répartition par statut", chartCategory: "Répartition par catégorie", chartSiteKm: "Mileage cumulée par site"
  },
  fleet: {
    reference: "Référence", allServices: "Tous les services", allBudgets: "Tous les budgets", category: "Catégorie", availability: "Disponibilité", state: "État", budget: "Budget", date: "Date", vehicle: "Véhicule", km: "Km actuel", tabSheet: "Fiche véhicule", tabCnil: "Droits & CNIL", energy: "Énergie", type: "Type", firstRegistered: "Première inscription", acquisition: "Acquisition", valueHt: "Valeur nette (HT)", outlookAgenda: "Agenda Outlook", revision: "Révision", months: "mois", comment: "Commentaire", specsTitle: "Spécifications véhicule", specsHint: "Enregistrement technique et administratif du véhicule (titre/ID, catégorie, marque, version, énergie, genre, type, plaque, première inscription, dimensions pneumatiques, VIN, code certificat d'immatriculation, valeur HT, statut, date d'acquisition et mode, agenda Outlook, km/révision mensuelle, commentaire, CNIL/OBD). Aucun champ de spécifications de véhicule."
  },
  csvImport: {
    hint: "Choisir un fichier CSV (;;, , ou détection automatique tabulation): la première ligne est traitée comme en-tête lorsqu'elle correspond aux colonnes attendues (mapping basé sur le nom, réordonnement toléré), sinon les colonnes sont positionnelles dans l'ordre affiché. Référence vide = générée séquentiellement, référence fournie = conservée si unique. Dates DD/MM/YYYY ou YYYY-MM-DD, nombres \"1 234.56\" acceptés, sentinelles (;, -, N/A, null… ) traités comme vides. Véhicules résolus par référence (HTCPTSV…) ou plaque, contreurs par référence."
  },
  quality: {
    title: "Qualité", hint: "Contrôle qualité", name: "Qualité", missing: "Données de qualité manquantes", field: { parking: "Qualité stationnement" }, cardHint: "Statut qualité", open: "Ouvert", fill: "Remplir", complete: "Terminé", nav: "Qualité"
  },
  pagination: {
    pageSize: "Taille de page", range: "Affichage de {{start}}-{{end}} sur {{total}}", page: "Page {{page}}/{{totalPages}}", first: "Premier", previous: "Précédent", next: "Suivant", last: "Dernier"
  },
  referentials: {
    tab: "Référentiels", hint: "Gérer les données de référentiel", sitesRattachement: "Sites de rattachement", parkings: "Parkings", services: "Services", budgets: "Budgets", typesCarburant: "Types de carburant", entryHint: "Sélectionner un élément dans la liste"
  }
};

function writeValidJSON(obj, path) {
  const content = JSON.stringify(obj, null, 2) + "\n";
  fs.writeFileSync(path, content, "utf8");
  try {
    JSON.parse(fs.readFileSync(path, "utf8"));
    console.log("Valid JSON written to", path);
  } catch(e) {
    console.log("Invalid JSON at", path, ":", e.message);
  }
}

writeValidJSON(enLocales, "C:/Users/informatique/Dev/NexusFleet/src/locales/en.json");
writeValidJSON(frLocales, "C:/Users/informatique/Dev/NexusFleet/src/locales/fr.json");
