// Node.js script to write valid locale JSON files

const fs = require('fs');

// English locale - all keys including quality, pagination, referentials
const enLocales = {
  app: { name: "Nexus Fleet", tagline: "Sovereign vehicle fleet management" },
  theme: { light: "Light", dark: "Dark", system: "System", label: "Theme" },
  lang: { label: "Language", fr: "FranÃ§ais", en: "English" },
  modes: {
    local: { title: "Local vault encrypted AES-256", desc: "Offline mode, embedded SQLite persisted in encrypted vault nexusfleet.nxdb. No server required." },
    postgres: { title: "PostgreSQL server over TLS", desc: "Direct connection via native Windows TLS (Schannel). Password stored in Credential Manager, never on disk." },
    entra: { title: "Microsoft Entra ID / Lists", desc: "SSO OAuth 2.0 + PKCE, tokens in Credential Manager, verified via Microsoft Graph (User.Read, Sites.Selected)." }
  },
  common: {
    username: "Username", password: "Password", displayName: "Display name", connect: "Sign in", test: "Test connection", cancel: "Create", create: "Create", logout: "Sign out", loading: "Loading", openWorkspace: "Open business workspace", empty: "Nothing here", save: "Save", edit: "Edit", delete: "Delete", new: "New", confirmDelete: "Confirm deletion?", search: "Searchâ€¦", close: "Close", yes: "Yes", no: "No", none: "â€” None â€”", records: "records", readOnly: "Read-only", refresh: "Refresh", print: "Print", add: "Add / Create", writable: "Write access", actions: "Actions", confirmDeleteTitle: "Confirm deletion", confirmDeleteBody: "You are about to permanently delete \"{{label}}\". This deletion is final and irreversible.", confirmDeleteBtn: "Confirm deletion", saved: "Saved âœ“", deleted: "Deleted âœ“", requiredMissing: "Missing required field: {{field}}", referenceLocked: "Auto-generated reference, locked and immutable"
  },
  add: { compteur: "+ ADD COUNTER", specs: "+ ADD VEHICLE", entretiens: "+ ADD MAINTENANCE", echeances: "+ ADD CONTROL", relevesKm: "+ ADD KM READING", consommationsCarb: "+ ADD CONSUMPTION", cartesCarb: "+ ADD FUEL CARD", sinistres: "+ ADD CLAIM", equipementsSec: "+ ADD SAFETY EQUIPMENT", conflitsOutlook: "+ ADD OUTLOOK CONFLICT", agents: "+ ADD AGENT", fournisseurs: "+ ADD PRESTATAIRE" },
  help: { open: "Help â€” README", title: "Help â€” README", copy: "Copy README", copied: "Copied âœ“" },
  auth: { quit: "Quit" },
  updater: {
    check: "Check for updates", checking: "Checkingâ€¦", available: "Update v{{version}} available", availableBadge: "Update available", title: "Update available", installedVersion: "Installed version: v{{version}}", newVersion: "New version: v{{version}}", releaseNotes: "Release notes", noNotes: "No release notes published on GitHub Releases.", upToDate: "Nexus Fleet is up to date (v{{version}}).", checkingFailed: "Check failed (offline or public key not configured yet).", install: "Download and install", installing: "Downloadingâ€¦", restarting: "Restartingâ€¦", cancel: "Later", laterHint: "The badge stays visible in the top bar until the update is installed.", backupDone: "Pre-update backup: {{path}}", backupSkipped: "Remote mode (PostgreSQL / Microsoft 365): no local backup required.", backupFailed: "Pre-update backup failed: {{error}}", downloadFailed: "Download/install failed: {{error}}", progress: "{{downloaded}} / {{total}} ({{percent}}%)", progressUnknown: "{{downloaded}} downloaded", aboutTitle: "About & Updates", aboutHint: "Signed update check via GitHub Releases (Minisign). In Local encrypted mode, the vault is backed up automatically (.pre-update.bak snapshot) before installation.", releaseLink: "View the release on GitHub"
  },
  sidebar: { collapse: "Collapse menu", expand: "Expand menu" },
  local: { loginTitle: "Local account", firstAdminTitle: "Create the first Administrator", firstAdminHint: "No account exists in the local vault yet. Create the Administrator (IT) account." },
  postgres: { title: "PostgreSQL profile", host: "Host", port: "Port", database: "Database", ssl: "SSL", savePassword: "Save password in Windows Credential Manager" },
  entra: { title: "Entra ID configuration", tenant: "Tenant ID", client: "Client ID (Public Client / Desktop)", redirect: "Redirect URI", site: "Target SharePoint site URL", start: "Start Microsoft sign-in", code: "Authorization code", exchange: "Exchange code" },
  admin: {
    title: "User administration (RBAC)", pageTitle: "User administration", pageHint: "Full account management: create, edit, reset password and permanently delete accounts.", newUser: "+ New user", createUser: "Create user", displayName: "Display name", usernameEmail: "Username / Email", email: "Email (optional)", role: "Status", active: "Active", disabled: "Disabled", deactivate: "Deactivate", activate: "Activate", password: "Password", filterPlaceholder: "Search (name, username, role, status)â€¦", allRoles: "All roles", allStatuses: "All statuses", you: "You", requiredFields: "Display name and username / email are required.", selfDeactivate: "You cannot deactivate yourself.", selfDemote: "You cannot remove your own Administrator role.", selfDelete: "You cannot delete your own account.", selfProtectionHint: "Your own Administrator role and active status are protected: you cannot demote, deactivate or delete yourself.", lastAdminProtected: "Last active administrator protection: it cannot be demoted, deactivated or deleted.", deleteUserBody: "You are about to permanently delete the \"{{label}}\" account. Account deletion is final and irreversible.", resetPasswordTitle: "Reset password", resetPasswordHint: "The administrator sets a new password (Argon2id hashing on the Rust side).", newPassword: "New password", confirmPassword: "Confirm password", resetPassword: "Reset", passwordRequired: "The new password is required.", passwordMismatch: "Passwords do not match.", passwordResetDone: "Password reset âœ“", adminRequired: "Administrators only.", tabsLabel: "Administration sections", tabUsers: "Users & Rights (RBAC)", tabOrganisation: "Organization & Identity", tabAbout: "About & Updates"
  },
  roles: { Admin: "Administrator", FleetManager: "Fleet manager", Direction: "Management", FieldAgent: "Field agent" },
  status: { modeActive: "Active mode", offline: "Offline", connected: "Connected", ready: "Ready" },
  errors: { generic: "An error occurred.", invalidCredentials: "Invalid credentials." },
  session: { welcome: "Welcome", role: "Role" },
  nav: {
    navFleet: "Fleet management", navOps: "Operations", navTech: "Technical & sustainable", navManage: "Management", dashboard: "Dashboard", parc: "Vehicle fleet", compteur: "Vehicle counters", entretiens: "Maintenance", echeances: "Deadlines & equipment", carburant: "Fuel & readings", conflits: "Outlook conflicts", alertes: "Alerts & Escalation", telemetrie: "OBD telemetry", lom: "LOM renewal", referentiels: "Agents & Prestataires", administration: "Administration", profil: "Profile", administrationNote: "Explorer & diagnostics for the 12 connected FLEET lists."
  },
  dashboard: {
    eyebrow: "REAL-TIME FLEET", vehiclesInPerimeter: "vehicles in scope", green: "Compliant", greenHint: "No action required", orange: "Upcoming alerts", orangeHint: "Deadline â‰¤ 30 d or mileage close", red: "Critical", redHint: "Overdue deadline or km exceeded", blue: "Incomplete", blueHint: "Missing data", urgentDeadlines: "Urgent deadlines (30 d)", conflictsToHandle: "Conflicts to handle", viewConflicts: "View conflicts", overdueDays: "{{n}} d overdue", inDays: "In {{n}} d", tcoByService: "TCO by service (â‚¬)", budgetByService: "Vehicles by service", listsLoaded: "Lists loaded", deadlines: "deadlines", kpiTotal: "Total vehicles", kpiAvgKm: "Average km / vehicle", kpiAvailability: "Overall availability (%)", kpiConsumption: "Average consumption (L/100 km)", chartStatus: "Breakdown by status", chartCategory: "Breakdown by category", chartSiteKm: "Cumulative mileage by site"
  },
  fleet: {
    reference: "Reference", allServices: "All services", allBudgets: "All budgets", category: "Category", availability: "Availability", state: "State", budget: "Budget", date: "Date", vehicle: "Vehicle", km: "Current km", tabSheet: "Vehicle sheet", tabCnil: "Rights & CNIL", energy: "Energy", type: "Type", firstRegistered: "First registered", acquisition: "Acquisition", valueHt: "Net value (excl. VAT)", outlookAgenda: "Outlook calendar", revision: "Revision", months: "months", comment: "Comment", specsTitle: "Vehicle specifications", specsHint: "Technical and administrative vehicle record (title/ID, category, brand, version, energy, genre, type, plate, first registration, tyre dimensions, VIN, registration certificate code, ex-VAT value, status, acquisition date and mode, Outlook calendar, km/month revision intervals, comment, CNIL/OBD). No Vehicle specification fields.", compteurTitle: "Vehicle counter", compteurHint: "Counter assignment (ref. ID, vehicle from Vehicle specifications, attachment site, parking, insurance, photo, availability, service, budget). No Vehicle specifications fields."
  },
  csvImport: {
    hint: "Choose a CSV file (;;, , or tab auto-detected): first row is treated as a header when it matches the expected columns (name-based mapping, reordering tolerated), otherwise columns are positional in the order shown. Empty reference = auto-generated sequentially, supplied reference = kept when unique. Dates DD/MM/YYYY or YYYY-MM-DD, numbers \"1 234.56\" accepted, sentinels (;, -, N/A, nullâ€¦ ) treated as empty. Vehicles resolved by reference (HTCPTSVâ€¦) or plate, counters by reference."
  },
  quality: {
    title: "Quality", hint: "Quality control", name: "Quality", missing: "Missing quality data", field: { parking: "Parking quality" }, cardHint: "Quality status", open: "Open", fill: "Fill", complete: "Complete", nav: "Quality"
  },
  pagination: {
    pageSize: "Page size", range: "Showing {{start}}-{{end}} of {{total}}", page: "Page {{page}}/{{totalPages}}", first: "First", previous: "Previous", next: "Next", last: "Last"
  },
  referentials: {
    tab: "Referentials", hint: "Manage referential data", sitesRattachement: "Sites de rattachement", parkings: "Parkings", services: "Services", budgets: "Budgets", typesCarburant: "Types de carburant", entryHint: "SÃ©lectionner un Ã©lÃ©ment dans la liste"
  }
};

// French locale
const frLocales = {
  app: { name: "Gestion de flotte de véhicules", tagline: "Gestion de flotte de véhicules" },
  theme: { light: "LumiÃ¨re", dark: "Sombre", system: "SystÃ¨me", label: "ThÃ¨me" },
  lang: { label: "Langue", fr: "FranÃ§ais", en: "Anglais" },
  modes: {
    local: { title: "Vault local chiffrÃ© AES-256", desc: "Mode hors-ligne, SQLite embarquÃ© persisted dans vault chiffrÃ© nexusfleet.nxdb. Pas de serveur requis." },
    postgres: { title: "Serveur PostgreSQL sur TLS", desc: "Connexion directe via TLS natif Windows (Schannel). Mot de passe stockÃ© dans Credential Manager, jamais sur disque." },
    entra: { title: "Microsoft Entra ID / Listes", desc: "SSO OAuth 2.0 + PKCE, tokens dans Credential Manager, vÃ©rifiÃ© via Microsoft Graph (User.Read, Sites.Selected)." }
  },
  common: {
    username: "Utilisateur", password: "Mot de passe", displayName: "Nom d'affichage", connect: "Connexion", test: "Tester la connexion", cancel: "Annuler", create: "CrÃ©er", logout: "DÃ©connexion", loading: "Chargementâ€¦", openWorkspace: "Ouvrir l'espace de travail", empty: "Rien ici", save: "Enregistrer", edit: "Modifier", delete: "Supprimer", new: "Nouveau", confirmDelete: "Confirmer la suppression?", search: "Rechercheâ€¦", close: "Fermer", yes: "Oui", no: "Non", none: "â€” Aucun â€”", records: "enregistrements", readOnly: "En lecture seule", refresh: "RafraÃ®chir", print: "Imprimer", add: "Ajouter / CrÃ©er", writable: "Droit d'Ã©criture", actions: "Actions", confirmDeleteTitle: "Confirmer la suppression", confirmDeleteBody: "Vous allez supprimer dÃ©finitivement \"{{label}}\". Cette suppression est irrÃ©versible.", confirmDeleteBtn: "Confirmer la suppression", saved: "EnregistrÃ© âœ“", deleted: "SupprimÃ© âœ“", requiredMissing: "Champ requis manquant: {{field}}", referenceLocked: "RÃ©fÃ©rence auto-gÃ©nÃ©rÃ©e, verrouillÃ©e et immuable"
  },
  add: { compteur: "+ AJOUTER LE COMPTEUR", specs: "+ AJOUTER VÃ‰HICULE", entretiens: "+ AJOUTER MAINTENANCE", echeances: "+ AJOUTER CONTROLE", relevesKm: "+ LIRE LE KM", consommationsCarb: "+ CONSOMMATION CARBURANT", cartesCarb: "+ CARTE CARBURANT", sinistres: "+ DOSSIER DE SINISTRE", equipementsSec: "+ Ã‰QUIPEMENTS DE SÃ‰CURITÃ‰", conflitsOutlook: "+ CONFLIT OUTLOOK", agents: "+ AJOUTER AGENT", fournisseurs: "+ PRESTATAIRE" },
  help: { open: "Aide â€” README", title: "Aide â€” README", copy: "Copier le README", copied: "CopiÃ© âœ“" },
  auth: { quit: "Quitter" },
  updater: {
    check: "VÃ©rifier les mises Ã  jour", checking: "VÃ©rification en coursâ€¦", available: "Mise Ã  jour v{{version}} disponible", availableBadge: "Mise Ã  jour disponible", title: "Mise Ã  jour disponible", installedVersion: "Version installÃ©e : v{{version}}", newVersion: "Nouvelle version : v{{version}}", releaseNotes: "Notes de mise Ã  jour", noNotes: "Notes de mise Ã  jour non publiÃ©es sur GitHub Releases.", upToDate: "Nexus Fleet est Ã  jour (v{{version}}).", checkingFailed: "Ã‰chec de la vÃ©rification (mode hors-ligne ou clÃ© publique non configurÃ©e).", install: "TÃ©lÃ©charger et installer", installing: "TÃ©lÃ©chargement en coursâ€¦", restarting: "RedÃ©marrage en coursâ€¦", cancel: "Plus tard", laterHint: "La vignette reste visible en haut de l'Ã©cran jusqu'Ã  ce que la mise Ã  jour soit installÃ©e.", backupDone: "Sauvegarde prÃ©-mise Ã  jour : {{path}}", backupSkipped: "Mode distant (PostgreSQL / Microsoft 365) : aucune sauvegarde locale requise.", backupFailed: "Ã‰chec de la sauvegarde prÃ©-mise Ã  jour : {{error}}", downloadFailed: "Ã‰chec du tÃ©lÃ©chargement/installation : {{error}}", progress: "{{downloaded}} / {{total}} ({{percent}}%)", progressUnknown: "{{downloaded}} tÃ©lÃ©chargÃ©s", aboutTitle: "Ã€ propos & Mises Ã  jour", aboutHint: "VÃ©rification de mise Ã  jour signÃ©e via GitHub Releases (Minisign). En mode local chiffrÃ©, la vault est sauvegardÃ©e automatiquement (.pre-update.bak) avant installation.", releaseLink: "Voir la publication sur GitHub"
  },
  sidebar: { collapse: "RÃ©duire le menu", expand: "DÃ©velopper le menu" },
  local: { loginTitle: "Compte local", firstAdminTitle: "CrÃ©er le premier Administrateur", firstAdminHint: "Aucun compte n'existe dans la vault locale pour le moment. CrÃ©er le compte Administrateur (IT)." },
  postgres: { title: "Profil PostgreSQL", host: "HÃ´te", port: "Port", database: "Base de donnÃ©es", ssl: "SSL", savePassword: "Enregistrer le mot de passe dans Windows Credential Manager" },
  entra: { title: "Configuration Entra ID", tenant: "ID Tenant", client: "ID Client (Client Public / Bureau)", redirect: "URI de redirection", site: "URL du site SharePoint cible", start: "DÃ©marrer la connexion Microsoft", code: "Code d'autorisation", exchange: "Ã‰change de code" },
  admin: {
    title: "Administration des utilisateurs (RBAC)", pageTitle: "Administration des utilisateurs", pageHint: "Gestion complÃ¨te des comptes : crÃ©ation, Ã©dition, rÃ©initialisation du mot de passe et suppression dÃ©finitive.", newUser: "+ Nouvel utilisateur", createUser: "CrÃ©er un utilisateur", displayName: "Nom d'affichage", usernameEmail: "Utilisateur / Email", email: "Email (optionnel)", role: "RÃ´le", status: "Statut", active: "Actif", disabled: "DÃ©sactivÃ©", deactivate: "DÃ©sactiver", activate: "Activer", password: "Mot de passe", filterPlaceholder: "Rechercher (nom, utilisateur, rÃ´le, statut)â€¦", allRoles: "Tous les rÃ´les", allStatuses: "Tous les statuts", you: "Vous", requiredFields: "Le nom d'affichage et l'utilisateur / email sont requis.", selfDeactivate: "Vous ne pouvez pas vous dÃ©sactiver vous-mÃªme.", selfDemote: "Vous ne pouvez pas retirer votre propre rÃ´le d'Administrateur.", selfDelete: "Vous ne pouvez pas supprimer votre propre compte.", selfProtectionHint: "Votre propre rÃ´le d'Administrateur et votre statut actif sont protÃ©gÃ©s: vous ne pouvez pas le dÃ©moter, le dÃ©sactiver ou le supprimer vous-mÃªme.", lastAdminProtected: "Protection de l'administrateur actif dernier: il ne peut pas Ãªtre dÃ©motÃ©, dÃ©sactivÃ© ou supprimÃ©.", deleteUserBody: "Vous allez supprimer dÃ©finitivement le compte \"{{label}}\". La suppression de compte est dÃ©finitive et irrÃ©versible.", resetPasswordTitle: "RÃ©initialiser le mot de passe", resetPasswordHint: "L administrateur dÃ©finit un nouveau mot de passe (hashing Argon2id du cÃ´tÃ© Rust).", newPassword: "Nouveau mot de passe", confirmPassword: "Confirmer le mot de passe", resetPassword: "RÃ©initialiser", passwordRequired: "Le nouveau mot de passe est requis.", passwordMismatch: "Les mots de passe ne correspondent pas.", passwordResetDone: "Mot de passe rÃ©initialisÃ© âœ“", adminRequired: "Uniquement pour les administrateurs.", tabsLabel: "Sections d'administration", tabUsers: "Utilisateurs & Droits (RBAC)", tabOrganisation: "Organisation & IdentitÃ©", tabAbout: "Ã€ propos & Mises Ã  jour"
  },
  roles: { Admin: "Administrateur", FleetManager: "Gestionnaire de flotte", Direction: "Direction", FieldAgent: "Agent de terrain" },
  status: { modeActive: "Mode actif", offline: "Hors-ligne", connected: "ConnectÃ©", ready: "PrÃªt" },
  errors: { generic: "Une erreur s'est produite.", invalidCredentials: "Identifiants invalides." },
  session: { welcome: "Bienvenue", role: "RÃ´le" },
  nav: {
    navFleet: "Gestion de flotte", navOps: "OpÃ©rations", navTech: "Technique & durable", navManage: "Gestion", dashboard: "Tableau de bord", parc: "Parc de vÃ©hicules", compteur: "Compteurs de vÃ©hicules", entretiens: "Maintenance", echeances: "Ã‰chÃ©ances & Ã©quipement", carburant: "Carburant & relevÃ©s", conflits: "Conflits Outlook", alertes: "Alertes & Ã‰calation", telemetrie: "TÃ©lÃ©mÃ©trie OBD", lom: "Renouvellement LOM", referentiels: "Agents & Prestataires", administration: "Administration", profil: "Profil", administrationNote: "Explorer & diagnostics pour les 12 listes FLEET connectÃ©es."
  },
  dashboard: {
    eyebrow: "FLOTTE EN TEMPS RÃ‰EL", vehiclesInPerimeter: "vÃ©hicules en pÃ©rimÃ¨tre", green: "Conforme", greenHint: "Aucune action requise", orange: "Alertes Ã  venir", orangeHint: "Ã‰chÃ©ance â‰¤ 30 j ou kilomÃ©trage proche", red: "Critique", redHint: "Ã‰chÃ©ance dÃ©passÃ©e ou km dÃ©passÃ©", blue: "Incomplet", blueHint: "DonnÃ©es manquantes", urgentDeadlines: "Ã‰chÃ©ances urgentes (30 j)", conflictsToHandle: "Conflicts Ã  gÃ©rer", viewConflicts: "Voir les conflits", overdueDays: "{{n}} j en retard", inDays: "Dans {{n}} j", tcoByService: "TRC par service (â‚¬)", budgetByService: "VÃ©hicules par service", listsLoaded: "Listes chargÃ©es", deadlines: "Ã©chÃ©ances", kpiTotal: "VÃ©hicules totaux", kpiAvgKm: "Moyenne km / vÃ©hicule", kpiAvailability: "DisponibilitÃ© globale (%)", kpiConsumption: "Consommation moyenne (L/100 km)", chartStatus: "RÃ©partition par statut", chartCategory: "RÃ©partition par catÃ©gorie", chartSiteKm: "Mileage cumulÃ©e par site"
  },
  fleet: {
    reference: "RÃ©fÃ©rence", allServices: "Tous les services", allBudgets: "Tous les budgets", category: "CatÃ©gorie", availability: "DisponibilitÃ©", state: "Ã‰tat", budget: "Budget", date: "Date", vehicle: "VÃ©hicule", km: "Km actuel", tabSheet: "Fiche vÃ©hicule", tabCnil: "Droits & CNIL", energy: "Ã‰nergie", type: "Type", firstRegistered: "PremiÃ¨re inscription", acquisition: "Acquisition", valueHt: "Valeur nette (HT)", outlookAgenda: "Agenda Outlook", revision: "RÃ©vision", months: "mois", comment: "Commentaire", specsTitle: "SpÃ©cifications vÃ©hicule", specsHint: "Enregistrement technique et administratif du vÃ©hicule (titre/ID, catÃ©gorie, marque, version, Ã©nergie, genre, type, plaque, premiÃ¨re inscription, dimensions pneumatiques, VIN, code certificat d'immatriculation, valeur HT, statut, date d'acquisition et mode, agenda Outlook, km/rÃ©vision mensuelle, commentaire, CNIL/OBD). Aucun champ de spÃ©cifications de vÃ©hicule."
  },
  csvImport: {
    hint: "Choisir un fichier CSV (;;, , ou dÃ©tection automatique tabulation): la premiÃ¨re ligne est traitÃ©e comme en-tÃªte lorsqu'elle correspond aux colonnes attendues (mapping basÃ© sur le nom, rÃ©ordonnement tolÃ©rÃ©), sinon les colonnes sont positionnelles dans l'ordre affichÃ©. RÃ©fÃ©rence vide = gÃ©nÃ©rÃ©e sÃ©quentiellement, rÃ©fÃ©rence fournie = conservÃ©e si unique. Dates DD/MM/YYYY ou YYYY-MM-DD, nombres \"1 234.56\" acceptÃ©s, sentinelles (;, -, N/A, nullâ€¦ ) traitÃ©s comme vides. VÃ©hicules rÃ©solus par rÃ©fÃ©rence (HTCPTSVâ€¦) ou plaque, contreurs par rÃ©fÃ©rence."
  },
  quality: {
    title: "QualitÃ©", hint: "ContrÃ´le qualitÃ©", name: "QualitÃ©", missing: "DonnÃ©es de qualitÃ© manquantes", field: { parking: "QualitÃ© stationnement" }, cardHint: "Statut qualitÃ©", open: "Ouvert", fill: "Remplir", complete: "TerminÃ©", nav: "QualitÃ©"
  },
  pagination: {
    pageSize: "Taille de page", range: "Affichage de {{start}}-{{end}} sur {{total}}", page: "Page {{page}}/{{totalPages}}", first: "Premier", previous: "PrÃ©cÃ©dent", next: "Suivant", last: "Dernier"
  },
  referentials: {
    tab: "RÃ©fÃ©rentiels", hint: "GÃ©rer les donnÃ©es de rÃ©fÃ©rentiel", sitesRattachement: "Sites de rattachement", parkings: "Parkings", services: "Services", budgets: "Budgets", typesCarburant: "Types de carburant", entryHint: "SÃ©lectionner un Ã©lÃ©ment dans la liste"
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

