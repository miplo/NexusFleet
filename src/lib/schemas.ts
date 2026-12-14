import type {
  BudgetHtc, CategorieVehiculeHtc, EnergieHtc, GenreVehiculeHtc, HtcListKey,
  ModeAcquisitionHtc, OrigineConflitHtc, ServiceHtc, SourceReleveHtc,
  StatutConflitHtc, StatutDossierSinistreHtc, StatutVehiculeHtc,
  TypeControleHtc, TypeInterventionHtc, TypeVehiculeHtc, TypesCarbHtc,
} from "../types/fleet";

export type FieldKind = "text" | "date" | "datetime" | "number" | "money" | "bool" | "select" | "lookup" | "textarea";
export interface FieldDef {
  key: string;
  label: string;
  kind: FieldKind;
  options?: string[];
  lookupList?: HtcListKey | "specsByImmat" | "compteurByRef";
  required?: boolean;
  aliases: string[];
}
export interface ListDef {
  key: HtcListKey;
  title: string;
  fields: FieldDef[];
  requiredFields: string[];
}

export const SERVICES: ServiceHtc[] = ["Rando", "Chantier insertion", "OM", "Bâtiment Noël", "Bâtiment Hervé", "Jeunesse - RPE2", "Général", "Jeunesse - Tupac", "Jeunesse - Laurent"];
export const BUDGETS: BudgetHtc[] = ["Budget général", "Rando", "Chantier insertion", "OM", "Voirie", "RPE 2", "Jeunesse"];
export const CATEGORIES: CategorieVehiculeHtc[] = ["Véhicule de moins de 3T5", "Véhicule de plus de 3T5", "Remorques & semi-remorques", "Engins immatriculés ou non"];
export const ENERGIES: EnergieHtc[] = ["Essence", "Diesel", "Électrique", "Hybride", "Autre (GPL…)"];
export const GENRES: GenreVehiculeHtc[] = ["VP", "CTTE", "Engin de chantier", "Camion", "Remorque", "Tracteur", "TRA"];
export const TYPES_VEHICULE: TypeVehiculeHtc[] = ["4x4", "Minibus", "Utilitaire", "Tractopelle", "Camion benne", "BOM", "Pelle à pneu", "Porte engin", "Remorque", "Plateau", "Comptacteur/rouleau", "Broyeur", "Tracteur agricole", "Tracteur fauchage", "Chenillette/dameuse"];
export const STATUTS_VEHICULE: StatutVehiculeHtc[] = ["En circulation", "Immobilisé", "Hors Service/Panne", "Vendu"];
export const MODES_ACQUISITION: ModeAcquisitionHtc[] = ["Achat comptant", "Leasing", "Contrat entretien", "Occasion"];
export const TYPES_INTERVENTION: TypeInterventionHtc[] = ["Préventif", "Curatif"];
export const TYPES_CONTROLE: TypeControleHtc[] = ["CT", "Mines", "VGP", "Hayon", "Tachygraphe"];
export const SOURCES_RELEVE: SourceReleveHtc[] = ["Manuelle", "Réservation", "Entretien", "Carburant"];
export const TYPES_CARB: TypesCarbHtc[] = ["Essence", "Gasoil", "GNR", "GPL"];
export const STATUTS_DOSSIER: StatutDossierSinistreHtc[] = ["Ouvert", "En cours", "Clos"];
export const ORIGINES_CONFLIT: OrigineConflitHtc[] = ["Entretien programmé", "Immobilisation / Panne", "Prolongation garage"];
export const STATUTS_CONFLIT: StatutConflitHtc[] = ["À traiter", "Agent notifié", "Résolu"];

const F = (key: string, label: string, kind: FieldKind, aliases: string[], extra?: Partial<FieldDef>): FieldDef =>
  ({ key, label, kind, aliases, ...extra });

export const LIST_DEFS: ListDef[] = [
  {
    key: "compteur", title: "COMPTEUR VÉHICULES HTC",
    fields: [
      F("refId", "Réf. ID", "text", ["Ref ID", "Ref_x0020ID", "Référence", "reference", "id"]),
      F("vehiculeSpecId", "Véhicule (SPECS)", "lookup", ["VehiculeSpecId", "Véhicule", "Immatriculation"], { lookupList: "specsByImmat" }),
      F("siteRattachement", "Site de rattachement", "text", ["SiteRattachement", "Site"]),
      F("parking", "Parking", "text", ["Parking"]),
      F("assurance", "Assurance", "text", ["Assurance"]),
      F("photoUrl", "Photo (URL)", "text", ["PhotoUrl", "Photo"]),
      F("disponible", "Disponible", "bool", ["Disponible"]),
      F("service", "Service", "select", ["Service"], { options: SERVICES }),
      F("budget", "Budget", "select", ["Budget"], { options: BUDGETS }),
    ],
    requiredFields: ["service", "budget"],
  },
  {
    key: "specs", title: "SPECS VÉHICULES HTC",
    fields: [
      F("titre", "Titre", "text", ["Title", "Titre", "Immatriculation"], { required: true }),
      F("immat", "Immatriculation", "text", ["Immat", "Immatriculation"], { required: true }),
      F("categorie", "Catégorie", "select", ["Categorie", "Catégorie"], { options: CATEGORIES }),
      F("refVehiculeCompteurId", "Réf. Compteur", "text", ["RefVehiculeCompteurId", "Réf. Compteur"]),
      F("marque", "Marque", "text", ["Marque"]),
      F("version", "Version", "text", ["Version"]),
      F("energie", "Énergie", "select", ["Energie", "Énergie"], { options: ENERGIES }),
      F("genre", "Genre", "select", ["Genre"], { options: GENRES }),
      F("typeVehicule", "Type de véhicule", "select", ["TypeVehicule", "Type de véhicule", "Type véhicule"], { options: TYPES_VEHICULE }),
      F("miseEnCirc", "Mise en circulation", "date", ["MiseEnCirc", "Mise en circulation", "Date de mise en circulation"]),
      F("dimensionsPneus", "Dimensions pneus", "text", ["DimensionsPneus", "Dimensions pneus"]),
      F("numSerie", "N° de série (VIN)", "text", ["NumSerie", "N° de série", "VIN"]),
      F("codeCertifImmat", "Code certif. immat.", "text", ["CodeCertifImmat", "Code certif"]),
      F("valeurHt", "Valeur HT (€)", "money", ["ValeurHT", "Valeur HT", "Valeur (€)"]),
      F("statut", "Statut", "select", ["Statut"], { options: STATUTS_VEHICULE }),
      F("commentaire", "Commentaire", "textarea", ["Commentaire"]),
      F("dateAcquisition", "Date d'acquisition", "date", ["DateAcquisition", "Date d'acquisition"]),
      F("modeAcquisition", "Mode d'acquisition", "select", ["ModeAcquisition", "Mode d'acquisition"], { options: MODES_ACQUISITION }),
      F("agendaOutlook", "Agenda Outlook (ressource)", "text", ["AgendaOutlook", "Agenda Outlook", "E-mail ressource"]),
      F("periodRevKm", "Périodicité révision (km)", "number", ["PeriodRevKm", "Périodicité révision km", "Révision km"]),
      F("periodRevMois", "Périodicité révision (mois)", "number", ["PeriodRevMois", "Périodicité révision mois", "Révision mois"]),
      F("obdDeviceId", "Boîtier OBD (id)", "text", ["ObdDeviceId", "OBD", "Boîtier OBD"]),
      F("cnilGeoEnabled", "Géolocalisation CNIL active", "bool", ["CnilGeoEnabled", "Géolocalisation", "CNIL"]),
      F("serviceHoursStart", "Plage service début", "text", ["ServiceHoursStart", "Heure début service"]),
      F("serviceHoursEnd", "Plage service fin", "text", ["ServiceHoursEnd", "Heure fin service"]),
    ],
    requiredFields: ["immat"],
  },
  {
    key: "entretiens", title: "ENTRETIENS VÉHICULES HTC",
    fields: [
      F("titre", "Titre", "text", ["Title", "Titre"]),
      F("vehiculeSpecId", "Véhicule", "lookup", ["VehiculeSpecId", "Véhicule", "Immatriculation"], { lookupList: "specsByImmat" }),
      F("dateInterv", "Date intervention", "date", ["DateInterv", "Date intervention", "Date"]),
      F("prestataireId", "Prestataire", "lookup", ["PrestataireId", "Prestataire", "Fournisseur"], { lookupList: "fournisseurs" }),
      F("factureJointe", "Facture jointe", "bool", ["FactureJointe", "Facture jointe"]),
      F("immobilisationReelle", "Immobilisation réelle (j)", "number", ["ImmobilisationReelle", "Immobilisation (jours)", "Jours d'immobilisation"]),
      F("intervCouverteGarantie", "Couverte garantie", "bool", ["IntervCouverteGarantie", "Garantie"]),
      F("description", "Description", "textarea", ["Description", "Travaux"]),
      F("dateRestit", "Date restitution", "date", ["DateRestit", "Date restitution"]),
      F("montantDevisHt", "Devis HT (€)", "money", ["MontantDevisHT", "Devis HT", "Montant devis"]),
      F("coutReelTtc", "Coût réel TTC (€)", "money", ["CoutReelTTC", "Coût réel TTC", "Coût TTC"]),
      F("typeIntervention", "Type d'intervention", "select", ["TypeIntervention", "Type d'intervention", "Type"], { options: TYPES_INTERVENTION }),
    ],
    requiredFields: ["vehiculeSpecId", "dateInterv"],
  },
  {
    key: "echeances", title: "ÉCHÉANCES ET CONTRÔLES HTC",
    fields: [
      F("titre", "Titre", "text", ["Title", "Titre"]),
      F("vehiculeSpecId", "Véhicule", "lookup", ["VehiculeSpecId", "Véhicule", "Immatriculation"], { lookupList: "specsByImmat" }),
      F("typeControle", "Type de contrôle", "select", ["TypeControle", "Type de contrôle", "Contrôle"], { options: TYPES_CONTROLE }),
      F("dateCont", "Date contrôle (CT/Mines…)", "date", ["DateCont", "Date contrôle", "Échéance"]),
      F("dateEnt", "Date entretien lié", "date", ["DateEnt", "Date entretien"]),
      F("datePoll", "Date pollution", "date", ["DatePoll", "Date pollution", "Antipollution"]),
      F("prestataireId", "Prestataire", "lookup", ["PrestataireId", "Prestataire", "Fournisseur"], { lookupList: "fournisseurs" }),
      F("airbag", "Rappel airbag Takata", "bool", ["Airbag", "Rappel airbag", "Takata"]),
    ],
    requiredFields: ["vehiculeSpecId", "typeControle"],
  },
  {
    key: "relevesKm", title: "RELEVÉS KM HTC",
    fields: [
      F("titre", "Titre", "text", ["Title", "Titre"]),
      F("vehiculeSpecId", "Véhicule", "lookup", ["VehiculeSpecId", "Véhicule", "Immatriculation"], { lookupList: "specsByImmat" }),
      F("date", "Date", "date", ["Date"]),
      F("kilometrage", "Kilométrage", "number", ["Kilometrage", "Kilométrage", "Km"]),
      F("agentId", "Agent", "lookup", ["AgentId", "Agent"], { lookupList: "agents" }),
      F("source", "Source", "select", ["Source"], { options: SOURCES_RELEVE }),
    ],
    requiredFields: ["vehiculeSpecId", "kilometrage"],
  },
  {
    key: "consommationsCarb", title: "CONSOMMATIONS CARB. HTC",
    fields: [
      F("titre", "Titre", "text", ["Title", "Titre"]),
      F("vehiculeCompteurId", "Véhicule (Compteur)", "lookup", ["VehiculeCompteurId", "Véhicule", "Immatriculation"], { lookupList: "compteurByRef" }),
      F("typeCarteCarb", "Type carte carburant", "text", ["TypeCarteCarb", "Type carte", "Carte carburant"]),
      F("refCarteCarb", "Réf. carte", "text", ["RefCarteCarb", "Réf. carte carburant", "N° carte"]),
      F("date", "Date", "date", ["Date"]),
      F("litres", "Litres", "number", ["Litres", "Volume (L)"]),
      F("montant", "Montant (€)", "money", ["Montant", "Montant (€)", "Prix"]),
      F("kilometrage", "Kilométrage", "number", ["Kilometrage", "Kilométrage", "Km"]),
    ],
    requiredFields: ["date", "litres"],
  },
  {
    key: "cartesCarb", title: "CARTES CARB. HTC",
    fields: [
      F("titre", "Titre", "text", ["Title", "Titre"]),
      F("nomFourn", "Fournisseur", "text", ["NomFourn", "Fournisseur"]),
      F("refCarte", "Réf. carte", "text", ["RefCarte", "Réf. carte", "N° carte"]),
      F("dateValidite", "Date de validité", "date", ["DateValidite", "Date de validité", "Validité"]),
      F("commentaires", "Commentaires", "textarea", ["Commentaires", "Commentaire"]),
      F("code", "Code", "text", ["Code"]),
      F("typesCarb", "Type de carburant", "select", ["TypesCarb", "Type de carburant", "Carburant"], { options: TYPES_CARB }),
    ],
    requiredFields: ["refCarte"],
  },
  {
    key: "sinistres", title: "SINISTRES VÉHICULES HTC",
    fields: [
      F("vehiculeCompteurId", "Véhicule (Compteur)", "lookup", ["VehiculeCompteurId", "Véhicule", "Immatriculation"], { lookupList: "compteurByRef" }),
      F("conducteurAgentId", "Conducteur / agent", "lookup", ["ConducteurAgentId", "Conducteur", "Agent"], { lookupList: "agents" }),
      F("date", "Date", "date", ["Date"]),
      F("description", "Description", "textarea", ["Description"]),
      F("cout", "Coût (€)", "money", ["Cout", "Coût", "Coût (€)"]),
      F("statutDossier", "Statut du dossier", "select", ["StatutDossier", "Statut du dossier", "Statut"], { options: STATUTS_DOSSIER }),
    ],
    requiredFields: ["vehiculeCompteurId", "description"],
  },
  {
    key: "equipementsSec", title: "ÉQUIPEMENTS SÉC. VÉHICULES HTC",
    fields: [
      F("titre", "Titre", "text", ["Title", "Titre"]),
      F("vehiculeSpecId", "Véhicule", "lookup", ["VehiculeSpecId", "Véhicule", "Immatriculation"], { lookupList: "specsByImmat" }),
      F("dateControle", "Date du contrôle", "date", ["DateControle", "Date du contrôle", "Date contrôle"]),
      F("controleurAgentId", "Contrôleur", "lookup", ["ControleurAgentId", "Contrôleur", "Agent"], { lookupList: "agents" }),
      F("giletHv", "Gilet HV présent", "bool", ["GiletHV", "Gilet HV", "Gilet"]),
      F("triangle", "Triangle présent", "bool", ["Triangle"]),
      F("constatAmiable", "Constat amiable présent", "bool", ["ConstatAmiable", "Constat amiable", "Constat"]),
      F("ampoulesFusibles", "Ampoules / fusibles OK", "bool", ["AmpoulesFusibles", "Ampoules/fusibles"]),
      F("datePerempTrousse", "Péremption trousse de secours", "date", ["DatePerempTrousse", "Trousse (péremption)", "Date péremption trousse"]),
      F("dateVerifExtinc", "Vérification extincteur", "date", ["DateVerifExtinc", "Extincteur (vérification)", "Date vérif. extincteur"]),
      F("conforme", "Conforme globalement", "bool", ["Conforme", "Conformité globale"]),
      F("observations", "Observations", "textarea", ["Observations"]),
    ],
    requiredFields: ["vehiculeSpecId", "dateControle"],
  },
  {
    key: "conflitsOutlook", title: "CONFLITS OUTLOOK HTC",
    fields: [
      F("titre", "Titre", "text", ["Title", "Titre"]),
      F("vehiculeSpecId", "Véhicule", "lookup", ["VehiculeSpecId", "Véhicule", "Immatriculation"], { lookupList: "specsByImmat" }),
      F("agentConcerneId", "Agent concerné", "lookup", ["AgentConcerneId", "Agent concerné", "Agent"], { lookupList: "agents" }),
      F("debutConflit", "Début du conflit", "datetime", ["DebutConflit", "Début", "Date début"]),
      F("finConflit", "Fin du conflit", "datetime", ["FinConflit", "Fin", "Date fin"]),
      F("origine", "Origine", "select", ["Origine"], { options: ORIGINES_CONFLIT }),
      F("statutConflit", "Statut du conflit", "select", ["StatutConflit", "Statut du conflit", "Statut"], { options: STATUTS_CONFLIT }),
      F("commentaire", "Commentaire", "textarea", ["Commentaire"]),
    ],
    requiredFields: ["vehiculeSpecId", "origine"],
  },

  {
    key: "agents", title: "AGENTS HTC",
    fields: [
      F("titre", "Titre", "text", ["Title", "Titre"]),
      F("referenceAgent", "Réf. agent", "text", ["ReferenceAgent", "Réf. agent", "Matricule"]),
      F("agentNom", "Nom de l'agent", "text", ["AgentNom", "Nom", "Nom de l'agent"]),
      F("agentEmail", "E-mail agent", "text", ["AgentEmail", "E-mail", "Email"]),
      F("categorieUtil", "Catégorie d'utilisation", "text", ["CategorieUtil", "Catégorie utilisation"]),
      F("statut", "Statut", "text", ["Statut"]),
      F("sitePrincipal", "Site principal", "text", ["SitePrincipal", "Site principal", "Site"]),
      F("dateArrivee", "Date d'arrivée", "date", ["DateArrivee", "Date d'arrivée"]),
      F("dateDepart", "Date de départ", "date", ["DateDepart", "Date de départ"]),
      F("charteInfoSignee", "Charte info signée", "bool", ["CharteInfoSignee", "Charte info signée", "Charte signée"]),
      F("dateSignatCharte", "Date signature charte", "date", ["DateSignatCharte", "Date signature charte"]),
      F("sensibCybersecu", "Sensibilisé cybersécurité", "bool", ["SensibCybersecu", "Sensibilisé cybersécurité"]),
      F("dateDernSensib", "Dernière sensibilisation", "date", ["DateDernSensib", "Dernière sensibilisation"]),
      F("observSi", "Observations SI", "textarea", ["ObservSI", "Observations SI"]),
      F("emailsSupp", "E-mails supplémentaires", "text", ["EmailsSupp", "E-mails supp."]),
      F("profil", "Profil", "text", ["Profil"]),
      F("initiales", "Initiales", "text", ["Initiales"]),
      F("pole", "Pôle", "text", ["Pole", "Pôle"]),
    ],
    requiredFields: ["agentNom"],
  },
  {
    key: "fournisseurs", title: "FOURNISSEURS HTC",
    fields: [
      F("titre", "Titre", "text", ["Title", "Titre"]),
      F("nomFournis", "Nom du fournisseur", "text", ["NomFournis", "Nom du fournisseur", "Fournisseur", "Nom"]),
      F("typeFournis", "Type de fournisseur", "text", ["TypeFournis", "Type de fournisseur", "Type"]),
      F("contactPrinc", "Contact principal", "text", ["ContactPrinc", "Contact principal", "Contact"]),
      F("tel", "Téléphone", "text", ["Tel", "Téléphone", "Tél."]),
      F("adresse", "Adresse", "textarea", ["Adresse"]),
      F("siteWeb", "Site web", "text", ["SiteWeb", "Site web", "URL"]),
      F("numContratMarche", "N° contrat / marché", "text", ["NumContratMarche", "N° contrat", "Numéro de contrat"]),
      F("dateDebContrat", "Début de contrat", "date", ["DateDebContrat", "Début de contrat", "Date début contrat"]),
      F("dateFinContrat", "Fin de contrat", "date", ["DateFinContrat", "Fin de contrat", "Date fin contrat"]),
      F("actif", "Actif", "bool", ["Actif"]),
      F("commentaire", "Commentaire", "textarea", ["Commentaire"]),
    ],
    requiredFields: ["nomFournis"],
  },
];

export const listDef = (key: HtcListKey): ListDef => LIST_DEFS.find((l) => l.key === key) ?? LIST_DEFS[0];
export const fieldDef = (key: HtcListKey, fieldKey: string): FieldDef | undefined =>
  listDef(key).fields.find((f) => f.key === fieldKey);
