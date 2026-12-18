import type {
  AppReferentials, Budget, CategorieVehicule, Energie, GenreVehicule, FleetListKey,
  ModeAcquisition, OrigineConflit, Service, SourceReleve,
  StatutConflit, StatutDossierSinistre, StatutVehicule,
  TypeControle, TypeIntervention, TypeVehicule,
} from "../types/fleet";

export type FieldKind = "text" | "date" | "datetime" | "number" | "money" | "bool" | "select" | "lookup" | "textarea" | "datalist" | "multi" | "reference";
export interface FieldDef {
  key: string;
  label: string;
  kind: FieldKind;
  /** V1.1.1 : champ référence auto-généré, immuable (affiché verrouillé 🔒). */
  isReference?: boolean;
  options?: string[];
  lookupList?: FleetListKey | "specsByImmat" | "compteurByRef";
  required?: boolean;
  aliases: string[];
  /** V1.0.1 — sujet d'aide contextuelle « ? » (helpTopics.<helpKey>) affiché à côté du libellé dans les formulaires. */
  helpKey?: string;
}
export interface ListDef {
  key: FleetListKey;
  title: string;
  fields: FieldDef[];
  requiredFields: string[];
}

export const SERVICES: Service[] = ["Rando", "Chantier insertion", "OM", "Bâtiment Noël", "Bâtiment Hervé", "Jeunesse - RPE2", "Général", "Jeunesse - Tupac", "Jeunesse - Laurent"];
export const BUDGETS: Budget[] = ["Budget général", "Rando", "Chantier insertion", "OM", "Voirie", "RPE 2", "Jeunesse"];
export const CATEGORIES: CategorieVehicule[] = ["Véhicule de moins de 3T5", "Véhicule de plus de 3T5", "Remorques & semi-remorques", "Engins immatriculés ou non"];
export const ENERGIES: Energie[] = ["Essence", "Diesel", "Électrique", "Hybride", "GNR", "Aucune", "Autre"];
export const GENRES: GenreVehicule[] = ["VP", "CTTE", "Engin de chantier", "Camion", "Remorque", "Tracteur", "TRA"];
export const TYPES_VEHICULE: TypeVehicule[] = ["Voiture", "4x4", "Minibus", "Utilitaire", "Tractopelle", "Camion benne", "BOM", "Pelle à pneu", "Porte engin", "Remorque", "Plateau", "Compacteur/rouleau", "Broyeur", "Tracteur agricole", "Tracteur fauchage", "Chenillette/dameuse"];
export const STATUTS_VEHICULE: StatutVehicule[] = ["En circulation", "Immobilisé", "Hors Service/Panne", "Vendu"];
export const MODES_ACQUISITION: ModeAcquisition[] = ["Achat comptant", "Leasing", "Contrat entretien", "Occasion"];
export const TYPES_INTERVENTION: TypeIntervention[] = ["Préventif", "Curatif"];
export const TYPES_CONTROLE: TypeControle[] = ["CT", "Mines", "VGP", "Hayon", "Tachygraphe"];
export const SOURCES_RELEVE: SourceReleve[] = ["Manuelle", "Réservation", "Entretien", "Carburant"];
export const TYPES_CARB: string[] = ["Essence", "Gasoil", "GNR", "GPL"];
export const STATUTS_DOSSIER: StatutDossierSinistre[] = ["Ouvert", "En cours", "Clos"];
export const ORIGINES_CONFLIT: OrigineConflit[] = ["Entretien programmé", "Immobilisation / Panne", "Prolongation garage"];
export const STATUTS_CONFLIT: StatutConflit[] = ["À traiter", "Agent notifié", "Résolu"];
export const STATUTS_AGENT: string[] = ["Actif", "Absent", "Parti"];
export const CATEGORIES_UTILISATION_AGENT: string[] = ["Agent", "Élu", "Stagiaire", "Prestataire", "Saisonnier", "Autre"];

const F = (key: string, label: string, kind: FieldKind, aliases: string[], extra?: Partial<FieldDef>): FieldDef =>
  ({ key, label, kind, aliases, ...extra });

function normalizeValues(values: string[]): string[] {
  const out: string[] = [];
  for (const raw of values) {
    const v = String(raw ?? "").trim();
    if (!v || out.some((e) => e.toLowerCase() === v.toLowerCase())) continue;
    out.push(v);
  }
  return out;
}

export function parseMultiValue(value: unknown): string[] {
  if (Array.isArray(value)) return normalizeValues(value.flatMap((v) => parseMultiValue(v)));
  if (value == null) return [];
  let s = String(value).trim();
  if (!s) return [];
  if (s.startsWith("[") && s.endsWith("]")) s = s.slice(1, -1);
  return normalizeValues(s.split(/[|;,]/).map((v) => v.trim().replace(/^["']|["']$/g, "").trim()).filter(Boolean));
}

function optionsFor(key: string, refs: AppReferentials): string[] | null {
  if (key === "siteRattachement") return refs.sitesRattachement;
  if (key === "parking") return refs.parkings;
  if (key === "service") return refs.services;
  if (key === "budget") return refs.budgets;
  if (key === "typeControle") return refs.typesControle;
  if (key === "statutDossier") return refs.statutsDossier;
  if (key === "typeCarteCarburant") return refs.typesCarteCarburant;
  if (key === "statutsAgent") return refs.statutsAgent;
  if (key === "categoriesUtilisationAgent") return refs.categoriesUtilisationAgent;
  if (key === "typesCarb") return refs.typesCarburant;
  if (key === "sitePrincipal") return refs.sitesRattachement;
  return null;
}

export const DEFAULT_APP_REFERENTIALS: AppReferentials = {
  sitesRattachement: [],
  parkings: [],
  services: [...SERVICES],
  budgets: [...BUDGETS],
  typesCarburant: [...TYPES_CARB],
  typesControle: [...TYPES_CONTROLE],
  statutsDossier: [...STATUTS_DOSSIER],
  typesCarteCarburant: [...TYPES_CARB],
  statutsAgent: [],
  categoriesUtilisationAgent: [],
};

export function vehicleOptionLabel(row: Record<string, unknown>): string {
  const name = String(row.titre ?? "").trim() || [row.marque, row.version].map((v) => String(v ?? "").trim()).filter(Boolean).join(" ");
  const immat = String(row.immat ?? "").trim();
  const ref = String(row.reference ?? row.refId ?? "").trim();
  const label = name && immat ? `${name} (${immat})` : name || immat;
  return [label, ref].filter(Boolean).join(" — ") || String(row.id ?? "—");
}

export const LIST_DEFS: ListDef[] = [
  {
    key: "compteur", title: "COMPTEUR VÉHICULES",
    fields: [
      F("reference", "Référence", "reference", ["Référence", "reference", "Ref"], { isReference: true }),
      F("vehiculeSpecId", "Véhicule (Spécifications véhicule)", "lookup", ["VehiculeSpecId", "Véhicule", "Immatriculation"], { lookupList: "specsByImmat", helpKey: "specsVsCompteur" }),
      F("siteRattachement", "Site de rattachement", "text", ["SiteRattachement", "Site"]),
      F("parking", "Parking", "text", ["Parking"]),
      F("assurance", "Assurance", "text", ["Assurance"]),
      F("photoUrl", "Photo (URL)", "text", ["PhotoUrl", "Photo"]),
      F("disponible", "Disponible", "bool", ["Disponible"]),
      F("service", "Service", "datalist", ["Service"], { options: SERVICES }),
      F("budget", "Budget", "datalist", ["Budget"], { options: BUDGETS }),
    ],
    requiredFields: ["service"],
  },
  {
    key: "specs", title: "SPÉCIFICATIONS VÉHICULE",
    fields: [
      F("reference", "Référence", "reference", ["Référence", "reference", "Ref"], { required: true, isReference: true }),
      F("titre", "Titre", "text", ["Title", "Titre"], { required: true }),
      F("immat", "Immatriculation", "text", ["Immat", "Immatriculation"], { required: true }),
      F("categorie", "Catégorie", "select", ["Categorie", "Catégorie"], { options: CATEGORIES }),
      F("marque", "Marque", "text", ["Marque"]),
      F("version", "Version", "text", ["Version"]),
      F("energie", "Énergie", "select", ["Energie", "Énergie"], { options: ENERGIES, helpKey: "energy" }),
      F("genre", "Genre", "select", ["Genre"], { options: GENRES, helpKey: "genre" }),
      F("typeVehicule", "Type de véhicule", "select", ["TypeVehicule", "Type de véhicule", "Type véhicule"], { options: TYPES_VEHICULE, helpKey: "vehicleType" }),
      F("miseEnCirc", "Mise en circulation", "date", ["MiseEnCirc", "Mise en circulation", "Date de mise en circulation"]),
      F("dimensionsPneus", "Dimensions pneus", "text", ["DimensionsPneus", "Dimensions pneus"]),
      F("numSerie", "N° de série (VIN)", "text", ["NumSerie", "N° de série", "VIN"], { helpKey: "vin" }),
      F("codeCertifImmat", "Code certif. immat.", "text", ["CodeCertifImmat", "Code certif"], { helpKey: "certificationCode" }),
      F("valeurHt", "Valeur HT (€)", "money", ["ValeurHT", "Valeur HT", "Valeur (€)"], { helpKey: "valueHt" }),
      F("commentaire", "Commentaire", "textarea", ["Commentaire"]),
      F("statut", "Statut", "select", ["Statut"], { options: STATUTS_VEHICULE, helpKey: "vehicleStatus" }),
      F("dateAcquisition", "Date d'acquisition", "date", ["DateAcquisition", "Date d'acquisition"]),
      F("modeAcquisition", "Mode d'acquisition", "select", ["ModeAcquisition", "Mode d'acquisition"], { options: MODES_ACQUISITION, helpKey: "acquisitionMode" }),
      F("agendaOutlook", "Agenda Outlook (ressource)", "text", ["AgendaOutlook", "Agenda Outlook", "E-mail ressource"], { helpKey: "outlookAgenda" }),
      F("periodRevKm", "Périodicité révision (km)", "number", ["PeriodRevKm", "Périodicité révision km", "Révision km"], { helpKey: "revisionPeriodicity" }),
      F("periodRevMois", "Périodicité révision (mois)", "number", ["PeriodRevMois", "Périodicité révision mois", "Révision mois"], { helpKey: "revisionPeriodicity" }),
      F("obdDeviceId", "Boîtier OBD (id)", "text", ["ObdDeviceId", "OBD", "Boîtier OBD"], { helpKey: "obdTelemetry" }),
      F("cnilGeoEnabled", "Géolocalisation CNIL active", "bool", ["CnilGeoEnabled", "Géolocalisation", "CNIL"], { helpKey: "cnilOptOut" }),
      F("serviceHoursStart", "Plage service début", "text", ["ServiceHoursStart", "Heure début service"]),
      F("serviceHoursEnd", "Plage service fin", "text", ["ServiceHoursEnd", "Heure fin service"]),
    ],
    requiredFields: ["reference", "immat"],
  },
  {
    key: "entretiens", title: "ENTRETIENS VÉHICULES",
    fields: [
      F("reference", "Référence", "reference", ["Référence", "reference", "Ref"], { isReference: true }),
      F("titre", "Titre", "text", ["Title", "Titre"]),
      F("vehiculeSpecId", "Véhicule", "lookup", ["VehiculeSpecId", "Véhicule", "Immatriculation"], { lookupList: "specsByImmat" }),
      F("dateInterv", "Date intervention", "date", ["DateInterv", "Date intervention", "Date"]),
      F("prestataireId", "Prestataire", "lookup", ["PrestataireId", "Prestataire", "Fournisseur"], { lookupList: "fournisseurs", helpKey: "supplier" }),
      F("factureJointe", "Facture jointe", "bool", ["FactureJointe", "Facture jointe"]),
      F("immobilisationReelle", "Immobilisation réelle (j)", "number", ["ImmobilisationReelle", "Immobilisation (jours)", "Jours d'immobilisation"], { helpKey: "downtime" }),
      F("intervCouverteGarantie", "Couverte garantie", "bool", ["IntervCouverteGarantie", "Garantie"], { helpKey: "warranty" }),
      F("description", "Description", "textarea", ["Description", "Travaux"]),
      F("dateRestit", "Date restitution", "date", ["DateRestit", "Date restitution"]),
      F("montantDevisHt", "Devis HT (€)", "money", ["MontantDevisHT", "Devis HT", "Montant devis"], { helpKey: "quoteVsActual" }),
      F("coutReelTtc", "Coût réel TTC (€)", "money", ["CoutReelTTC", "Coût réel TTC", "Coût TTC"], { helpKey: "quoteVsActual" }),
      F("typeIntervention", "Type d'intervention", "select", ["TypeIntervention", "Type d'intervention", "Type"], { options: TYPES_INTERVENTION }),
    ],
    requiredFields: ["vehiculeSpecId", "dateInterv"],
  },
  {
    key: "echeances", title: "ÉCHÉANCES ET CONTRÔLES",
    fields: [
      F("reference", "Référence", "reference", ["Référence", "reference", "Ref"], { isReference: true }),
      F("titre", "Titre", "text", ["Title", "Titre"]),
      F("vehiculeSpecId", "Véhicule", "lookup", ["VehiculeSpecId", "Véhicule", "Immatriculation"], { lookupList: "specsByImmat" }),
      F("typeControle", "Type de contrôle", "select", ["TypeControle", "Type de contrôle", "Contrôle"], { options: TYPES_CONTROLE, helpKey: "controlTypes" }),
      F("dateCont", "Date contrôle (CT/Mines…)", "date", ["DateCont", "Date contrôle", "Échéance"]),
      F("dateEnt", "Date entretien lié", "date", ["DateEnt", "Date entretien"]),
      F("datePoll", "Date pollution", "date", ["DatePoll", "Date pollution", "Antipollution"], { helpKey: "controlTypes" }),
      F("prestataireId", "Prestataire", "lookup", ["PrestataireId", "Prestataire", "Fournisseur"], { lookupList: "fournisseurs", helpKey: "supplier" }),
      F("airbag", "Rappel airbag Takata", "bool", ["Airbag", "Rappel airbag", "Takata"], { helpKey: "controlTypes" }),
    ],
    requiredFields: ["vehiculeSpecId", "typeControle"],
  },
  {
    key: "relevesKm", title: "RELEVÉS KM",
    fields: [
      F("reference", "Référence", "reference", ["Référence", "reference", "Ref"], { isReference: true }),
      F("titre", "Titre", "text", ["Title", "Titre"]),
      F("vehiculeSpecId", "Véhicule", "lookup", ["VehiculeSpecId", "Véhicule", "Immatriculation"], { lookupList: "specsByImmat" }),
      F("date", "Date", "date", ["Date"]),
      F("kilometrage", "Kilométrage", "number", ["Kilometrage", "Kilométrage", "Km"], { helpKey: "kmReading" }),
      F("agentId", "Agent", "lookup", ["AgentId", "Agent"], { lookupList: "agents" }),
      F("source", "Source", "select", ["Source"], { options: SOURCES_RELEVE }),
    ],
    requiredFields: ["vehiculeSpecId", "kilometrage"],
  },
  {
    key: "consommationsCarb", title: "CONSOMMATIONS CARBURANT",
    fields: [
      F("reference", "Référence", "reference", ["Référence", "reference", "Ref"], { isReference: true }),
      F("titre", "Titre", "text", ["Title", "Titre"]),
      F("vehiculeCompteurId", "Véhicule (Compteur)", "lookup", ["VehiculeCompteurId", "Véhicule", "Immatriculation"], { lookupList: "compteurByRef" }),
      F("typeCarteCarb", "Type carte carburant", "text", ["TypeCarteCarb", "Type carte", "Carte carburant"]),
      F("refCarteCarb", "Réf. carte", "text", ["RefCarteCarb", "Réf. carte carburant", "N° carte"]),
      F("date", "Date", "date", ["Date"]),
      F("litres", "Litres", "number", ["Litres", "Volume (L)"], { helpKey: "consumption" }),
      F("montant", "Montant (€)", "money", ["Montant", "Montant (€)", "Prix"]),
      F("kilometrage", "Kilométrage", "number", ["Kilometrage", "Kilométrage", "Km"], { helpKey: "kmReading" }),
    ],
    requiredFields: ["date", "litres"],
  },
  {
    key: "cartesCarb", title: "CARTES CARBURANT",
    fields: [
      F("reference", "Référence", "reference", ["Référence", "reference", "Ref"], { isReference: true }),
      F("titre", "Titre", "text", ["Title", "Titre"]),
      F("nomFourn", "Fournisseur", "text", ["NomFourn", "Fournisseur"], { helpKey: "supplier" }),
      F("refCarte", "Réf. carte", "text", ["RefCarte", "Réf. carte", "N° carte"]),
      F("dateValidite", "Date de validité", "date", ["DateValidite", "Date de validité", "Validité"]),
      F("commentaires", "Commentaires", "textarea", ["Commentaires", "Commentaire"]),
      F("code", "Code", "text", ["Code"]),
      F("typesCarb", "Types de carburant (multi)", "multi", ["TypesCarb", "Type de carburant", "Carburant", "Carburants"], { options: TYPES_CARB }),
    ],
    requiredFields: ["refCarte"],
  },
  {
    key: "sinistres", title: "SINISTRES VÉHICULES",
    fields: [
      F("reference", "Référence", "reference", ["Référence", "reference", "Ref"], { isReference: true }),
      F("vehiculeCompteurId", "Véhicule (Compteur)", "lookup", ["VehiculeCompteurId", "Véhicule", "Immatriculation"], { lookupList: "compteurByRef" }),
      F("conducteurAgentId", "Conducteur / agent", "lookup", ["ConducteurAgentId", "Conducteur", "Agent"], { lookupList: "agents" }),
      F("date", "Date", "date", ["Date"]),
      F("description", "Description", "textarea", ["Description"], { helpKey: "claim" }),
      F("cout", "Coût (€)", "money", ["Cout", "Coût", "Coût (€)"]),
      F("statutDossier", "Statut du dossier", "select", ["StatutDossier", "Statut du dossier", "Statut"], { options: STATUTS_DOSSIER, helpKey: "claim" }),
    ],
    requiredFields: ["vehiculeCompteurId", "description"],
  },
  {
    key: "equipementsSec", title: "ÉQUIPEMENTS SÉCURITÉ VÉHICULES",
    fields: [
      F("reference", "Référence", "reference", ["Référence", "reference", "Ref"], { isReference: true }),
      F("titre", "Titre", "text", ["Title", "Titre"]),
      F("vehiculeSpecId", "Véhicule", "lookup", ["VehiculeSpecId", "Véhicule", "Immatriculation"], { lookupList: "specsByImmat" }),
      F("dateControle", "Date du contrôle", "date", ["DateControle", "Date du contrôle", "Date contrôle"]),
      F("controleurAgentId", "Contrôleur", "lookup", ["ControleurAgentId", "Contrôleur", "Agent"], { lookupList: "agents" }),
      F("giletHv", "Gilet HV présent", "bool", ["GiletHV", "Gilet HV", "Gilet"], { helpKey: "safetyEquipment" }),
      F("triangle", "Triangle présent", "bool", ["Triangle"], { helpKey: "safetyEquipment" }),
      F("constatAmiable", "Constat amiable présent", "bool", ["ConstatAmiable", "Constat amiable", "Constat"], { helpKey: "safetyEquipment" }),
      F("ampoulesFusibles", "Ampoules / fusibles OK", "bool", ["AmpoulesFusibles", "Ampoules/fusibles"], { helpKey: "safetyEquipment" }),
      F("datePerempTrousse", "Péremption trousse de secours", "date", ["DatePerempTrousse", "Trousse (péremption)", "Date péremption trousse"], { helpKey: "safetyEquipment" }),
      F("dateVerifExtinc", "Vérification extincteur", "date", ["DateVerifExtinc", "Extincteur (vérification)", "Date vérif. extincteur"], { helpKey: "safetyEquipment" }),
      F("conforme", "Conforme globalement", "bool", ["Conforme", "Conformité globale"], { helpKey: "safetyEquipment" }),
      F("observations", "Observations", "textarea", ["Observations"]),
    ],
    requiredFields: ["vehiculeSpecId", "dateControle"],
  },
  {
    key: "conflitsOutlook", title: "CONFLITS OUTLOOK",
    fields: [
      F("reference", "Référence", "reference", ["Référence", "reference", "Ref"], { isReference: true }),
      F("titre", "Titre", "text", ["Title", "Titre"]),
      F("vehiculeSpecId", "Véhicule", "lookup", ["VehiculeSpecId", "Véhicule", "Immatriculation"], { lookupList: "specsByImmat" }),
      F("agentConcerneId", "Agent concerné", "lookup", ["AgentConcerneId", "Agent concerné", "Agent"], { lookupList: "agents" }),
      F("debutConflit", "Début du conflit", "datetime", ["DebutConflit", "Début", "Date début"]),
      F("finConflit", "Fin du conflit", "datetime", ["FinConflit", "Fin", "Date fin"]),
      F("origine", "Origine", "select", ["Origine"], { options: ORIGINES_CONFLIT, helpKey: "outlookConflicts" }),
      F("statutConflit", "Statut du conflit", "select", ["StatutConflit", "Statut du conflit", "Statut"], { options: STATUTS_CONFLIT, helpKey: "outlookConflicts" }),
      F("commentaire", "Commentaire", "textarea", ["Commentaire"]),
    ],
    requiredFields: ["vehiculeSpecId", "origine"],
  },

  {
    key: "agents", title: "AGENTS",
    fields: [
      F("reference", "Référence", "reference", ["Référence", "reference", "Ref"], { isReference: true }),
      F("titre", "Titre", "text", ["Title", "Titre"]),
      F("referenceAgent", "Réf. agent", "text", ["ReferenceAgent", "Réf. agent", "Matricule"]),
      F("agentNom", "Nom de l'agent", "text", ["AgentNom", "Nom", "Nom de l'agent"]),
      F("agentEmail", "E-mail agent", "text", ["AgentEmail", "E-mail", "Email"]),
      F("categorieUtil", "Catégorie d'utilisation", "select", ["CategorieUtil", "Catégorie utilisation"], { options: CATEGORIES_UTILISATION_AGENT }),
      F("statut", "Statut", "select", ["Statut"], { options: STATUTS_AGENT }),
      F("sitePrincipal", "Site principal", "select", ["SitePrincipal", "Site principal", "Site"], { options: [] }),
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
    key: "fournisseurs", title: "PRESTATAIRES",
    fields: [
      F("reference", "Référence", "reference", ["Référence", "reference", "Ref"], { isReference: true }),
      F("titre", "Titre", "text", ["Title", "Titre"]),
      F("nomFournis", "Nom du fournisseur", "text", ["NomFournis", "Nom du fournisseur", "Fournisseur", "Nom"], { helpKey: "supplier" }),
      F("typeFournis", "Type de fournisseur", "text", ["TypeFournis", "Type de fournisseur", "Type"], { helpKey: "supplier" }),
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

function applyReferentials(def: ListDef, refs: AppReferentials): ListDef {
  return {
    ...def,
    fields: def.fields.map((f) => {
      const options = optionsFor(f.key, refs);
      if (options === null) return f;
      return { ...f, kind: f.key === "typesCarb" ? "multi" : f.key === "typeControle" || f.key === "statutDossier" || f.key === "typeCarteCarburant" ? "datalist" : f.kind, options };
    }),
  };
}

export const listDef = (key: FleetListKey, refs?: AppReferentials): ListDef => {
  const def = LIST_DEFS.find((l) => l.key === key) ?? LIST_DEFS[0];
  return refs ? applyReferentials(def, refs) : def;
};
export const fieldDef = (key: FleetListKey, fieldKey: string, refs?: AppReferentials): FieldDef | undefined =>
  listDef(key, refs).fields.find((f) => f.key === fieldKey);