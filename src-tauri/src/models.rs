use serde::{Deserialize, Serialize};
use std::fmt;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Role {
    Admin,
    FleetManager,
    Direction,
    FieldAgent,
}

impl Role {
    pub fn as_str(&self) -> &'static str {
        match self {
            Role::Admin => "Admin",
            Role::FleetManager => "FleetManager",
            Role::Direction => "Direction",
            Role::FieldAgent => "FieldAgent",
        }
    }
    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "Admin" => Some(Role::Admin),
            "FleetManager" => Some(Role::FleetManager),
            "Direction" => Some(Role::Direction),
            "FieldAgent" => Some(Role::FieldAgent),
            _ => None,
        }
    }
    /// RBAC: who may administer users.
    pub fn can_administer(&self) -> bool {
        matches!(self, Role::Admin)
    }
    /// RBAC: who may write fleet data.
    #[allow(dead_code)]
    pub fn can_write(&self) -> bool {
        matches!(self, Role::Admin | Role::FleetManager)
    }
    #[allow(dead_code)]
    pub fn can_read_dashboard(&self) -> bool {
        true
    }
}

impl fmt::Display for Role {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.as_str())
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct User {
    pub id: String,
    pub username: String,
    pub display_name: String,
    pub email: Option<String>,
    pub role: Role,
    pub is_active: bool,
    pub password_hash: Option<String>,
    pub created_at: String,
    pub provider_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthSession {
    pub user_id: String,
    pub username: String,
    pub role: Role,
    pub mode: String,
    pub issued_at: String,
    pub expires_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnectionProfile {
    pub id: String,
    pub name: String,
    pub kind: String, // postgres | entra
    pub host: Option<String>,
    pub port: Option<u16>,
    pub database: Option<String>,
    pub username: Option<String>,
    pub ssl_mode: Option<String>,
    pub tenant_id: Option<String>,
    pub client_id: Option<String>,
    pub site_url: Option<String>,
}

#[derive(Debug)]
pub enum AppError {
    Message(String),
}
impl fmt::Display for AppError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            AppError::Message(m) => f.write_str(m),
        }
    }
}
impl std::error::Error for AppError {}
impl From<String> for AppError {
    fn from(s: String) -> Self {
        AppError::Message(s)
    }
}
impl From<&str> for AppError {
    fn from(s: &str) -> Self {
        AppError::Message(s.to_owned())
    }
}
impl serde::Serialize for AppError {
    fn serialize<S: serde::Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        s.serialize_str(&self.to_string())
    }
}
pub type AppResult<T> = Result<T, AppError>;

// ===== v0.2.0 : listes SharePoint HTC (modèle de domaine unifié) =====
macro_rules! choice_enum {
    ($name:ident, $(($var:ident, $val:expr)),+ $(,)?) => {
        #[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
        pub enum $name { $(#[serde(rename=$val)] $var,)+ #[serde(other)] #[default] Unknown }
        impl $name {
            pub fn as_str(&self) -> &'static str { match self { $(Self::$var => $val,)+ Self::Unknown => "" } }
            #[allow(dead_code)]
            pub fn from_choice(s: &str) -> Self { match s.trim() { $($val => Self::$var,)+ _ => Self::Unknown } }
            #[allow(dead_code)]
            pub fn all() -> &'static [&'static str] { &[$($val),+] }
        }
        impl fmt::Display for $name { fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result { f.write_str(self.as_str()) } }
    };
}
choice_enum!(ServiceHtc, (Rando,"Rando"),(ChantierInsertion,"Chantier insertion"),(Om,"OM"),(BatimentNoel,"Bâtiment Noël"),(BatimentHerve,"Bâtiment Hervé"),(JeunesseRpe2,"Jeunesse - RPE2"),(General,"Général"),(JeunesseTupac,"Jeunesse - Tupac"),(JeunesseLaurent,"Jeunesse - Laurent"));
choice_enum!(BudgetHtc, (General,"Budget général"),(Rando,"Rando"),(ChantierInsertion,"Chantier insertion"),(Om,"OM"),(Voirie,"Voirie"),(Rpe2,"RPE 2"),(Jeunesse,"Jeunesse"));
choice_enum!(CategorieVehiculeHtc, (Moins3T5,"Véhicule de moins de 3T5"),(Plus3T5,"Véhicule de plus de 3T5"),(Remorques,"Remorques & semi-remorques"),(Engins,"Engins immatriculés ou non"));
choice_enum!(EnergieHtc, (Essence,"Essence"),(Diesel,"Diesel"),(Electrique,"Électrique"),(Hybride,"Hybride"),(Autre,"Autre (GPL…)"));
choice_enum!(GenreVehiculeHtc, (Vp,"VP"),(Ctte,"CTTE"),(EnginChantier,"Engin de chantier"),(Camion,"Camion"),(Remorque,"Remorque"),(Tracteur,"Tracteur"),(Tra,"TRA"));
choice_enum!(TypeVehiculeHtc, (QuatreQuatre,"4x4"),(Minibus,"Minibus"),(Utilitaire,"Utilitaire"),(Tractopelle,"Tractopelle"),(CamionBenne,"Camion benne"),(Bom,"BOM"),(PelleAPneu,"Pelle à pneu"),(PorteEngin,"Porte engin"),(Remorque,"Remorque"),(Plateau,"Plateau"),(Compacteur,"Comptacteur/rouleau"),(Broyeur,"Broyeur"),(TracteurAgricole,"Tracteur agricole"),(TracteurFauchage,"Tracteur fauchage"),(Chenillette,"Chenillette/dameuse"));
choice_enum!(StatutVehiculeHtc, (EnCirculation,"En circulation"),(Immobilise,"Immobilisé"),(HorsService,"Hors Service/Panne"),(Vendu,"Vendu"));
choice_enum!(ModeAcquisitionHtc, (AchatComptant,"Achat comptant"),(Leasing,"Leasing"),(ContratEntretien,"Contrat entretien"),(Occasion,"Occasion"));
choice_enum!(TypeInterventionHtc, (Preventif,"Préventif"),(Curatif,"Curatif"));
choice_enum!(TypeControleHtc, (Ct,"CT"),(Mines,"Mines"),(Vgp,"VGP"),(Hayon,"Hayon"),(Tachygraphe,"Tachygraphe"));
choice_enum!(SourceReleveHtc, (Manuelle,"Manuelle"),(Reservation,"Réservation"),(Entretien,"Entretien"),(Carburant,"Carburant"));
choice_enum!(TypesCarbHtc, (Essence,"Essence"),(Gasoil,"Gasoil"),(Gnr,"GNR"),(Gpl,"GPL"));
choice_enum!(StatutDossierSinistreHtc, (Ouvert,"Ouvert"),(EnCours,"En cours"),(Clos,"Clos"));
choice_enum!(OrigineConflitHtc, (EntretienProgramme,"Entretien programmé"),(ImmobilisationPanne,"Immobilisation / Panne"),(ProlongationGarage,"Prolongation garage"));
choice_enum!(StatutConflitHtc, (ATraiter,"À traiter"),(AgentNotifie,"Agent notifié"),(Resolu,"Résolu"));

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct CompteurVehiculeHtc {
    pub id: String, pub ref_id: Option<String>, pub vehicule_spec_id: Option<String>,
    pub site_rattachement: Option<String>, pub parking: Option<String>, pub assurance: Option<String>,
    pub photo_url: Option<String>, pub disponible: Option<bool>, pub service: ServiceHtc, pub budget: BudgetHtc,
    pub etag: Option<String>,
}
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct SpecsVehiculeHtc {
    pub id: String, pub titre: Option<String>, pub categorie: CategorieVehiculeHtc,
    pub ref_vehicule_compteur_id: Option<String>, pub marque: Option<String>, pub version: Option<String>,
    pub energie: EnergieHtc, pub genre: GenreVehiculeHtc, pub type_vehicule: TypeVehiculeHtc,
    pub immat: Option<String>, pub mise_en_circ: Option<String>, pub dimensions_pneus: Option<String>,
    pub num_serie: Option<String>, pub code_certif_immat: Option<String>, pub valeur_ht: Option<f64>,
    pub statut: StatutVehiculeHtc, pub commentaire: Option<String>, pub date_acquisition: Option<String>,
    pub mode_acquisition: ModeAcquisitionHtc, pub agenda_outlook: Option<String>,
    pub period_rev_km: Option<f64>, pub period_rev_mois: Option<f64>,
    pub obd_device_id: Option<String>, pub cnil_geo_enabled: Option<bool>,
    pub service_hours_start: Option<String>, pub service_hours_end: Option<String>, pub etag: Option<String>,
}

macro_rules! htc_struct { ($name:ident, $( $f:ident : $t:ty ),+ $(,)?) => {
    #[derive(Debug, Clone, Serialize, Deserialize, Default)]
    #[serde(rename_all = "camelCase", default)]
    pub struct $name { pub id: String, $( pub $f: $t, )+ pub etag: Option<String> }
}; }
htc_struct!(EntretienVehiculeHtc, titre: Option<String>, vehicule_spec_id: Option<String>, date_interv: Option<String>, prestataire_id: Option<String>, facture_jointe: Option<bool>, immobilisation_reelle: Option<f64>, interv_couverte_garantie: Option<bool>, description: Option<String>, date_restit: Option<String>, montant_devis_ht: Option<f64>, cout_reel_ttc: Option<f64>, type_intervention: TypeInterventionHtc);
htc_struct!(EcheanceControleHtc, titre: Option<String>, vehicule_spec_id: Option<String>, type_controle: TypeControleHtc, date_cont: Option<String>, date_ent: Option<String>, date_poll: Option<String>, prestataire_id: Option<String>, airbag: Option<bool>);
htc_struct!(ReleveKmHtc, titre: Option<String>, vehicule_spec_id: Option<String>, date: Option<String>, kilometrage: Option<f64>, agent_id: Option<String>, source: SourceReleveHtc);
htc_struct!(ConsommationCarbHtc, titre: Option<String>, vehicule_compteur_id: Option<String>, type_carte_carb: Option<String>, ref_carte_carb: Option<String>, date: Option<String>, litres: Option<f64>, montant: Option<f64>, kilometrage: Option<f64>);
htc_struct!(CarteCarbHtc, titre: Option<String>, nom_fourn: Option<String>, ref_carte: Option<String>, date_validite: Option<String>, commentaires: Option<String>, code: Option<String>, types_carb: TypesCarbHtc);
htc_struct!(SinistreVehiculeHtc, vehicule_compteur_id: Option<String>, conducteur_agent_id: Option<String>, date: Option<String>, description: Option<String>, cout: Option<f64>, statut_dossier: StatutDossierSinistreHtc);
htc_struct!(EquipementSecVehiculeHtc, titre: Option<String>, vehicule_spec_id: Option<String>, date_controle: Option<String>, controleur_agent_id: Option<String>, gilet_hv: Option<bool>, triangle: Option<bool>, constat_amiable: Option<bool>, ampoules_fusibles: Option<bool>, date_peremp_trousse: Option<String>, date_verif_extinc: Option<String>, conforme: Option<bool>, observations: Option<String>);
htc_struct!(ConflitOutlookHtc, titre: Option<String>, vehicule_spec_id: Option<String>, agent_concerne_id: Option<String>, debut_conflit: Option<String>, fin_conflit: Option<String>, origine: OrigineConflitHtc, statut_conflit: StatutConflitHtc, commentaire: Option<String>);
htc_struct!(AgentHtc, titre: Option<String>, reference_agent: Option<String>, agent_nom: Option<String>, agent_email: Option<String>, categorie_util: Option<String>, statut: Option<String>, site_principal: Option<String>, date_arrivee: Option<String>, date_depart: Option<String>, charte_info_signee: Option<bool>, date_signat_charte: Option<String>, sensib_cybersecu: Option<bool>, date_dern_sensib: Option<String>, observ_si: Option<String>, emails_supp: Option<String>, profil: Option<String>, initiales: Option<String>, pole: Option<String>);
htc_struct!(FournisseurHtc, titre: Option<String>, nom_fournis: Option<String>, type_fournis: Option<String>, contact_princ: Option<String>, tel: Option<String>, adresse: Option<String>, site_web: Option<String>, num_contrat_marche: Option<String>, date_deb_contrat: Option<String>, date_fin_contrat: Option<String>, actif: Option<bool>, commentaire: Option<String>);
htc_struct!(TelemetryObdRecord, vehicule_spec_id: Option<String>, obd_device_id: Option<String>, recorded_at: Option<String>, latitude: Option<f64>, longitude: Option<f64>, speed_kmh: Option<f64>, fuel_level_pct: Option<f64>, fuel_used_litres: Option<f64>, odometer_km: Option<f64>, event_type: Option<String>, cnil_suppressed: Option<bool>);
htc_struct!(DepotCheckinRecord, vehicule_spec_id: Option<String>, agent_id: Option<String>, depot: Option<String>, checked_at: Option<String>, method: Option<String>, direction: Option<String>);

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct ListSyncStatus { pub list_key: String, pub title: String, pub count: usize, pub loaded: bool, pub message: Option<String> }
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct UnifiedVehicle { pub compteur: Option<CompteurVehiculeHtc>, pub specs: Option<SpecsVehiculeHtc> }
pub const HTC_LISTS: &[(&str, &str)] = &[("compteur","COMPTEUR VÉHICULES HTC"),("specs","SPECS VÉHICULES HTC"),("entretiens","ENTRETIENS VÉHICULES HTC"),("echeances","ÉCHÉANCES ET CONTRÔLES HTC"),("relevesKm","RELEVÉS KM HTC"),("consommationsCarb","CONSOMMATIONS CARB. HTC"),("cartesCarb","CARTES CARB. HTC"),("sinistres","SINISTRES VÉHICULES HTC"),("equipementsSec","ÉQUIPEMENTS SÉC. VÉHICULES HTC"),("conflitsOutlook","CONFLITS OUTLOOK HTC"),("agents","AGENTS HTC"),("fournisseurs","FOURNISSEURS HTC")];
pub const HTC_LIST_ALIASES: &[(&str, &str, &str)] = &[("agents","AGENTS HTC","COMPTEUR AGENTS"),("fournisseurs","FOURNISSEURS HTC","PRESTATAIRES HTC")];

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rbac_admin_only() {
        assert!(Role::Admin.can_administer());
        assert!(!Role::FleetManager.can_administer());
        assert!(!Role::Direction.can_administer());
        assert!(!Role::FieldAgent.can_administer());
    }
    #[test]
    fn rbac_write() {
        assert!(Role::Admin.can_write() && Role::FleetManager.can_write());
        assert!(!Role::Direction.can_write() && !Role::FieldAgent.can_write());
    }
    #[test]
    fn htc_serialization() {
        let v = serde_json::to_value(SpecsVehiculeHtc { id: "1".into(), titre: Some("Clio".into()), statut: StatutVehiculeHtc::EnCirculation, energie: EnergieHtc::Diesel, ..Default::default() }).unwrap();
        assert_eq!(v["id"], "1"); assert_eq!(v["statut"], "En circulation"); assert_eq!(v["energie"], "Diesel"); assert!(v["cnilGeoEnabled"].is_null());
        let unknown: SpecsVehiculeHtc = serde_json::from_value(serde_json::json!({"id":"2","statut":"Valeur inconnue"})).unwrap();
        assert_eq!(unknown.statut, StatutVehiculeHtc::Unknown);
        assert_eq!(ServiceHtc::from_choice("Jeunesse - Tupac"), ServiceHtc::JeunesseTupac);
        assert_eq!(TypeVehiculeHtc::Compacteur.as_str(), "Comptacteur/rouleau");
        assert_eq!(HTC_LISTS.len(), 12);
    }
    #[test]
    fn role_roundtrip() {
        for r in [Role::Admin, Role::FleetManager, Role::Direction, Role::FieldAgent] {
            assert_eq!(Role::from_str(r.as_str()), Some(r));
        }
        assert_eq!(Role::from_str("Nope"), None);
    }
}
