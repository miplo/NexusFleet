export type Service = "Rando" | "Chantier insertion" | "OM" | "Bâtiment Noël" | "Bâtiment Hervé" | "Jeunesse - RPE2" | "Général" | "Jeunesse - Tupac" | "Jeunesse - Laurent";
export type Budget = "Budget général" | "Rando" | "Chantier insertion" | "OM" | "Voirie" | "RPE 2" | "Jeunesse";
export type CategorieVehicule = "Véhicule de moins de 3T5" | "Véhicule de plus de 3T5" | "Remorques & semi-remorques" | "Engins immatriculés ou non";
export type Energie = "Essence" | "Diesel" | "Électrique" | "Hybride" | "GNR" | "Aucune" | "Autre";
export type GenreVehicule = "VP" | "CTTE" | "Engin de chantier" | "Camion" | "Remorque" | "Tracteur" | "TRA";
export type TypeVehicule = "Voiture" | "4x4" | "Minibus" | "Utilitaire" | "Tractopelle" | "Camion benne" | "BOM" | "Pelle à pneu" | "Porte engin" | "Remorque" | "Plateau" | "Compacteur/rouleau" | "Broyeur" | "Tracteur agricole" | "Tracteur fauchage" | "Chenillette/dameuse";
export type StatutVehicule = "En circulation" | "Immobilisé" | "Hors Service/Panne" | "Vendu";
export type ModeAcquisition = "Achat comptant" | "Leasing" | "Contrat entretien" | "Occasion";
export type TypeIntervention = "Préventif" | "Curatif";
export type TypeControle = "CT" | "Mines" | "VGP" | "Hayon" | "Tachygraphe";
export type SourceReleve = "Manuelle" | "Réservation" | "Entretien" | "Carburant";
export type TypesCarb = string[];
export interface AppReferentials {
  sitesRattachement: string[];
  parkings: string[];
  services: string[];
  budgets: string[];
  typesCarburant: string[];
  typesControle: string[];
  statutsDossier: string[];
  typesCarteCarburant: string[];
  statutsAgent: string[];
  categoriesUtilisationAgent: string[];
}
export type StatutDossierSinistre = "Ouvert" | "En cours" | "Clos";
export type OrigineConflit = "Entretien programmé" | "Immobilisation / Panne" | "Prolongation garage";
export type StatutConflit = "À traiter" | "Agent notifié" | "Résolu";
export interface CompteurVehicule { id: string; etag?: string | null; reference?: string | null; refId?: string | null; vehiculeSpecId?: string | null; siteRattachement?: string | null; parking?: string | null; assurance?: string | null; photoUrl?: string | null; disponible?: boolean | null; service: Service; budget: Budget }
export interface SpecsVehicule { reference: string; id: string; etag?: string | null; titre?: string | null; categorie: CategorieVehicule; refVehiculeCompteurId?: string | null; marque?: string | null; version?: string | null; energie: Energie; genre: GenreVehicule; typeVehicule: TypeVehicule; immat?: string | null; miseEnCirc?: string | null; dimensionsPneus?: string | null; numSerie?: string | null; codeCertifImmat?: string | null; valeurHt?: number | null; statut: StatutVehicule; commentaire?: string | null; dateAcquisition?: string | null; modeAcquisition: ModeAcquisition; agendaOutlook?: string | null; periodRevKm?: number | null; periodRevMois?: number | null; obdDeviceId?: string | null; cnilGeoEnabled?: boolean | null; serviceHoursStart?: string | null; serviceHoursEnd?: string | null }
export interface EntretienVehicule { id: string; etag?: string | null; reference?: string | null; titre?: string | null; vehiculeSpecId?: string | null; dateInterv?: string | null; prestataireId?: string | null; factureJointe?: boolean | null; immobilisationReelle?: number | null; intervCouverteGarantie?: boolean | null; description?: string | null; dateRestit?: string | null; montantDevisHt?: number | null; coutReelTtc?: number | null; typeIntervention: TypeIntervention }
export interface EcheanceControle { id: string; etag?: string | null; reference?: string | null; titre?: string | null; vehiculeSpecId?: string | null; typeControle: TypeControle; dateCont?: string | null; dateEnt?: string | null; datePoll?: string | null; prestataireId?: string | null; airbag?: boolean | null }
export interface ReleveKm { id: string; etag?: string | null; reference?: string | null; titre?: string | null; vehiculeSpecId?: string | null; date?: string | null; kilometrage?: number | null; agentId?: string | null; source: SourceReleve }
export interface ConsommationCarb { id: string; etag?: string | null; reference?: string | null; titre?: string | null; vehiculeCompteurId?: string | null; typeCarteCarb?: string | null; refCarteCarb?: string | null; date?: string | null; litres?: number | null; montant?: number | null; kilometrage?: number | null }
export interface CarteCarb { id: string; etag?: string | null; reference?: string | null; titre?: string | null; nomFourn?: string | null; refCarte?: string | null; dateValidite?: string | null; commentaires?: string | null; code?: string | null; typesCarb: TypesCarb }
export interface SinistreVehicule { id: string; etag?: string | null; reference?: string | null; vehiculeCompteurId?: string | null; conducteurAgentId?: string | null; date?: string | null; description?: string | null; cout?: number | null; statutDossier: StatutDossierSinistre }
export interface EquipementSecVehicule { id: string; etag?: string | null; reference?: string | null; titre?: string | null; vehiculeSpecId?: string | null; dateControle?: string | null; controleurAgentId?: string | null; giletHv?: boolean | null; triangle?: boolean | null; constatAmiable?: boolean | null; ampoulesFusibles?: boolean | null; datePerempTrousse?: string | null; dateVerifExtinc?: string | null; conforme?: boolean | null; observations?: string | null }
export interface ConflitOutlook { id: string; etag?: string | null; reference?: string | null; titre?: string | null; vehiculeSpecId?: string | null; agentConcerneId?: string | null; debutConflit?: string | null; finConflit?: string | null; origine: OrigineConflit; statutConflit: StatutConflit; commentaire?: string | null }
export interface Agent { id: string; etag?: string | null; reference?: string | null; titre?: string | null; referenceAgent?: string | null; agentNom?: string | null; agentEmail?: string | null; categorieUtil?: string | null; statut?: string | null; sitePrincipal?: string | null; dateArrivee?: string | null; dateDepart?: string | null; charteInfoSignee?: boolean | null; dateSignatCharte?: string | null; sensibCybersecu?: boolean | null; dateDernSensib?: string | null; observSi?: string | null; emailsSupp?: string | null; profil?: string | null; initiales?: string | null; pole?: string | null }
export interface Fournisseur { id: string; etag?: string | null; reference?: string | null; titre?: string | null; nomFournis?: string | null; typeFournis?: string | null; contactPrinc?: string | null; tel?: string | null; adresse?: string | null; siteWeb?: string | null; numContratMarche?: string | null; dateDebContrat?: string | null; dateFinContrat?: string | null; actif?: boolean | null; commentaire?: string | null }
export interface TelemetryObdRecord { id: string; etag?: string | null; vehiculeSpecId?: string | null; obdDeviceId?: string | null; recordedAt?: string | null; latitude?: number | null; longitude?: number | null; speedKmh?: number | null; fuelLevelPct?: number | null; fuelUsedLitres?: number | null; odometerKm?: number | null; eventType?: string | null; cnilSuppressed?: boolean | null }
export interface DepotCheckinRecord { id: string; etag?: string | null; vehiculeSpecId?: string | null; agentId?: string | null; depot?: string | null; checkedAt?: string | null; method?: string | null; direction?: string | null }
export interface ListSyncStatus { listKey: string; title: string; count: number; loaded: boolean; message?: string | null }
export interface UnifiedVehicle { compteur: CompteurVehicule | null; specs: SpecsVehicule | null }
export type FleetListKey = "compteur" | "specs" | "entretiens" | "echeances" | "relevesKm" | "consommationsCarb" | "cartesCarb" | "sinistres" | "equipementsSec" | "conflitsOutlook" | "agents" | "fournisseurs";
/** Bloc 3 v1.0.0 — alerte réglementaire graduée ou anti-vol OBD (miroir camelCase du Rust `AlertRecord`). */
export interface AlertRecord {
  id: string;
  dedupKey: string;
  vehiculeSpecId: string;
  vehicleLabel: string;
  immat?: string | null;
  service?: string | null;
  /** "reglementaire" | "anti_vol_obd" */
  kind: string;
  /** "J-60" | "J-30" | "J-15" | "J-7" | "JourJ" */
  level: string;
  checkType: string;
  dueDate?: string | null;
  daysLeft?: number | null;
  kmLeft?: number | null;
  currentKm?: number | null;
  recipients: string[];
  status: string;
  generatedAt: string;
  acknowledgedAt?: string | null;
  acknowledgedBy?: string | null;
  justification?: string | null;
  message: string;
}
/** Bloc 3 v1.0.0 — entrée du journal d'audit CNIL (miroir Rust `CnilAuditEntry`). */
export interface CnilAuditEntry {
  id: string;
  at: string;
  vehiculeSpecId: string;
  vehicleLabel: string;
  actor: string;
  reason: string;
  confidential: boolean;
}
/** Bloc 3 v1.0.0 — réglages d'escalade e-mail (miroir Rust `EscalationSettings`, mot de passe jamais renvoyé). */
export interface EscalationSettings {
  emailGestionnaire: string;
  emailDst: string;
  emailDgs: string;
  emailAstreinte: string;
  smtpHost: string;
  smtpPort: number;
  smtpTls: string;
  smtpUsername: string;
  smtpFrom: string;
  mailProvider: string;
  dryRun: boolean;
  notificationsEnabled: boolean;
}
export const emptyEscalationSettings = (): EscalationSettings => ({
  emailGestionnaire: "", emailDst: "", emailDgs: "", emailAstreinte: "",
  smtpHost: "", smtpPort: 587, smtpTls: "starttls", smtpUsername: "", smtpFrom: "",
  mailProvider: "dryrun", dryRun: true, notificationsEnabled: true,
});
/** Bloc 3 v1.0.0 — aperçu d'e-mail d'escalade (miroir Rust `EmailPreview`). */
export interface EmailPreview {
  to: string[];
  cc: string[];
  subject: string;
  textBody: string;
  htmlBody: string;
  mailtoUrl: string;
  provider: string;
  dryRun: boolean;
}
export interface CycleResult {
  generated: number;
  sent: number;
  dryRun: boolean;
  notifications: { id: string; title: string; body: string; level: string; kind: string; critical: boolean }[];
  alerts: AlertRecord[];
  cnilEntries: number;
}
