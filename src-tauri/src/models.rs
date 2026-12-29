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
        // Tolère les formes brutes (camelCase sérialisé, clés i18n, libellés FR).
        let n = s.trim().to_lowercase();
        match n.as_str() {
            "admin" | "roles.admin" | "administrateur" => Some(Role::Admin),
            "fleetmanager" | "fleet_manager" | "roles.fleet_manager" | "roles.fleetmanager" | "gestionnaire de flotte" | "gestionnaire" => Some(Role::FleetManager),
            "direction" | "roles.direction" => Some(Role::Direction),
            "fieldagent" | "field_agent" | "roles.field_agent" | "roles.fieldagent" | "agent terrain" => Some(Role::FieldAgent),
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
    /// Jamais transmis à l'interface.
    #[serde(skip_serializing, default)]
    pub password_hash: Option<String>,
    pub created_at: String,
    pub provider_id: Option<String>,
    // V0.4.0 : champs de profil personnel (page « Profil »), éditables par l'utilisateur connecté lui-même.
    #[serde(default)]
    pub first_name: Option<String>,
    #[serde(default)]
    pub last_name: Option<String>,
    #[serde(default)]
    pub phone: Option<String>,
    #[serde(default)]
    pub service_unit: Option<String>,
    #[serde(default)]
    pub site: Option<String>,
    #[serde(default)]
    pub job_title: Option<String>,
    #[serde(default)]
    pub signature_notes: Option<String>,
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

// ===== v0.2.0 : listes SharePoint FLEET (modèle de domaine unifié) =====
macro_rules! choice_enum {
    // Variante : (Variant, "valeur sérialisée" [, "alias legacy accepté en lecture"]).
    // V0.3.8 : les alias serde permettent de relire les anciennes valeurs stockées
    // (ex. « Autre (GPL…) », « Comptacteur/rouleau ») sans casser les payloads existants.
    ($name:ident, $(($var:ident, $val:expr $(, $alias:expr)?)),+ $(,)?) => {
        #[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
        pub enum $name { $(#[serde(rename=$val)] $(#[serde(alias=$alias)])? $var,)+ #[serde(other)] #[default] Unknown }
        impl $name {
            pub fn as_str(&self) -> &'static str { match self { $(Self::$var => $val,)+ Self::Unknown => "" } }
            #[allow(dead_code)]
            pub fn from_choice(s: &str) -> Self {
                let t = s.trim();
                $( if t == $val { return Self::$var; } $( if t == $alias { return Self::$var; } )? )+
                Self::Unknown
            }
            #[allow(dead_code)]
            pub fn all() -> &'static [&'static str] { &[$($val),+] }
        }
        impl fmt::Display for $name { fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result { f.write_str(self.as_str()) } }
    };
}
choice_enum!(Service, (Rando,"Rando"),(ChantierInsertion,"Chantier insertion"),(Om,"OM"),(BatimentNoel,"Bâtiment Noël"),(BatimentHerve,"Bâtiment Hervé"),(JeunesseRpe2,"Jeunesse - RPE2"),(General,"Général"),(JeunesseTupac,"Jeunesse - Tupac"),(JeunesseLaurent,"Jeunesse - Laurent"));
choice_enum!(Budget, (General,"Budget général"),(Rando,"Rando"),(ChantierInsertion,"Chantier insertion"),(Om,"OM"),(Voirie,"Voirie"),(Rpe2,"RPE 2"),(Jeunesse,"Jeunesse"));
choice_enum!(CategorieVehicule, (Moins3T5,"Véhicule de moins de 3T5"),(Plus3T5,"Véhicule de plus de 3T5"),(Remorques,"Remorques & semi-remorques"),(Engins,"Engins immatriculés ou non"));
choice_enum!(Energie, (Essence,"Essence"),(Diesel,"Diesel"),(Electrique,"Électrique"),(Hybride,"Hybride"),(Gnr,"GNR"),(Aucune,"Aucune"),(Autre,"Autre","Autre (GPL…)"));
choice_enum!(GenreVehicule, (Vp,"VP"),(Ctte,"CTTE"),(EnginChantier,"Engin de chantier"),(Camion,"Camion"),(Remorque,"Remorque"),(Tracteur,"Tracteur"),(Tra,"TRA"));
choice_enum!(TypeVehicule, (Voiture,"Voiture"),(QuatreQuatre,"4x4"),(Minibus,"Minibus"),(Utilitaire,"Utilitaire"),(Tractopelle,"Tractopelle"),(CamionBenne,"Camion benne"),(Bom,"BOM"),(PelleAPneu,"Pelle à pneu"),(PorteEngin,"Porte engin"),(Remorque,"Remorque"),(Plateau,"Plateau"),(Compacteur,"Compacteur/rouleau","Comptacteur/rouleau"),(Broyeur,"Broyeur"),(TracteurAgricole,"Tracteur agricole"),(TracteurFauchage,"Tracteur fauchage"),(Chenillette,"Chenillette/dameuse"));
choice_enum!(StatutVehicule, (EnCirculation,"En circulation"),(Immobilise,"Immobilisé"),(HorsService,"Hors Service/Panne"),(Vendu,"Vendu"));
choice_enum!(ModeAcquisition, (AchatComptant,"Achat comptant"),(Leasing,"Leasing"),(ContratEntretien,"Contrat entretien"),(Occasion,"Occasion"));
choice_enum!(TypeIntervention, (Preventif,"Préventif"),(Curatif,"Curatif"));
choice_enum!(TypeControle, (Ct,"CT"),(Mines,"Mines"),(Vgp,"VGP"),(Hayon,"Hayon"),(Tachygraphe,"Tachygraphe"));
choice_enum!(SourceReleve, (Manuelle,"Manuelle"),(Reservation,"Réservation"),(Entretien,"Entretien"),(Carburant,"Carburant"));
#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq, Eq)]
#[serde(transparent)]
pub struct TypesCarb(#[serde(deserialize_with = "deserialize_types_carb")] pub Vec<String>);

#[allow(clippy::manual_pattern_char_comparison)]
pub fn parse_multi_value(raw: &str) -> Vec<String> {
    let t = raw.trim();
    if t.is_empty() { return Vec::new(); }
    let inner = if t.starts_with('[') && t.ends_with(']') { &t[1..t.len() - 1] } else { t };
    inner
        .split(|c| c == ',' || c == '|' || c == ';')
        .map(|v| v.trim().trim_matches('"').trim().trim_matches('\'').trim())
        .filter(|v| !v.is_empty())
        .fold(Vec::new(), |mut out, v| {
            if !out.iter().any(|e: &String| e.eq_ignore_ascii_case(v)) { out.push(v.to_owned()); }
            out
        })
}

pub fn json_values(value: &serde_json::Value) -> Vec<String> {
    match value {
        serde_json::Value::String(s) => parse_multi_value(s),
        serde_json::Value::Array(a) => a.iter().flat_map(json_values).collect(),
        serde_json::Value::Number(n) => vec![n.to_string()],
        _ => Vec::new(),
    }
}

fn deserialize_types_carb<'de, D>(deserializer: D) -> Result<Vec<String>, D::Error>
where D: serde::Deserializer<'de> {
    #[derive(Deserialize)]
    #[serde(untagged)]
    enum Raw { List(Vec<serde_json::Value>), Text(String), Null(()) }
    let raw = Raw::deserialize(deserializer)?;
    let values = match raw {
        Raw::List(items) => items.iter().flat_map(json_values).collect::<Vec<_>>(),
        Raw::Text(s) => parse_multi_value(&s),
        Raw::Null(()) => Vec::new(),
    };
    Ok(values.into_iter().fold(Vec::new(), |mut out: Vec<String>, v| {
        if !out.iter().any(|e| e.eq_ignore_ascii_case(&v)) { out.push(v); }
        out
    }))
}
choice_enum!(StatutDossierSinistre, (Ouvert,"Ouvert"),(EnCours,"En cours"),(Clos,"Clos"));
choice_enum!(OrigineConflit, (EntretienProgramme,"Entretien programmé"),(ImmobilisationPanne,"Immobilisation / Panne"),(ProlongationGarage,"Prolongation garage"));
choice_enum!(StatutConflit, (ATraiter,"À traiter"),(AgentNotifie,"Agent notifié"),(Resolu,"Résolu"));

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct CompteurVehicule {
    pub id: String, pub ref_id: Option<String>, pub vehicule_spec_id: Option<String>,
    pub site_rattachement: Option<String>, pub parking: Option<String>, pub assurance: Option<String>,
    pub photo_url: Option<String>, pub disponible: Option<bool>, pub service: Service, pub budget: Budget,
    pub etag: Option<String>,
}
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct SpecsVehicule {
    #[serde(default)]
    pub reference: String,
    pub id: String, pub titre: Option<String>, pub categorie: CategorieVehicule,
    pub ref_vehicule_compteur_id: Option<String>, pub marque: Option<String>, pub version: Option<String>,
    pub energie: Energie, pub genre: GenreVehicule, pub type_vehicule: TypeVehicule,
    pub immat: Option<String>, pub mise_en_circ: Option<String>, pub dimensions_pneus: Option<String>,
    pub num_serie: Option<String>, pub code_certif_immat: Option<String>, pub valeur_ht: Option<f64>,
    pub statut: StatutVehicule, pub commentaire: Option<String>, pub date_acquisition: Option<String>,
    pub mode_acquisition: ModeAcquisition, pub agenda_outlook: Option<String>,
    pub period_rev_km: Option<f64>, pub period_rev_mois: Option<f64>,
    pub obd_device_id: Option<String>, pub cnil_geo_enabled: Option<bool>,
    pub service_hours_start: Option<String>, pub service_hours_end: Option<String>, pub etag: Option<String>,
}

macro_rules! fleet_struct { ($name:ident, $( $f:ident : $t:ty ),+ $(,)?) => {
    #[derive(Debug, Clone, Serialize, Deserialize, Default)]
    #[serde(rename_all = "camelCase", default)]
    pub struct $name { pub id: String, $( pub $f: $t, )+ pub etag: Option<String> }
}; }
fleet_struct!(EntretienVehicule, titre: Option<String>, vehicule_spec_id: Option<String>, date_interv: Option<String>, prestataire_id: Option<String>, facture_jointe: Option<bool>, immobilisation_reelle: Option<f64>, interv_couverte_garantie: Option<bool>, description: Option<String>, date_restit: Option<String>, montant_devis_ht: Option<f64>, cout_reel_ttc: Option<f64>, type_intervention: TypeIntervention);
fleet_struct!(EcheanceControle, titre: Option<String>, vehicule_spec_id: Option<String>, type_controle: TypeControle, date_cont: Option<String>, date_ent: Option<String>, date_poll: Option<String>, prestataire_id: Option<String>, airbag: Option<bool>);
fleet_struct!(ReleveKm, titre: Option<String>, vehicule_spec_id: Option<String>, date: Option<String>, kilometrage: Option<f64>, agent_id: Option<String>, source: SourceReleve);
fleet_struct!(ConsommationCarb, titre: Option<String>, vehicule_compteur_id: Option<String>, type_carte_carb: Option<String>, ref_carte_carb: Option<String>, date: Option<String>, litres: Option<f64>, montant: Option<f64>, kilometrage: Option<f64>);
fleet_struct!(CarteCarb, titre: Option<String>, nom_fourn: Option<String>, ref_carte: Option<String>, date_validite: Option<String>, commentaires: Option<String>, code: Option<String>, types_carb: TypesCarb);
fleet_struct!(SinistreVehicule, vehicule_compteur_id: Option<String>, conducteur_agent_id: Option<String>, date: Option<String>, description: Option<String>, cout: Option<f64>, statut_dossier: StatutDossierSinistre);
fleet_struct!(EquipementSecVehicule, titre: Option<String>, vehicule_spec_id: Option<String>, date_controle: Option<String>, controleur_agent_id: Option<String>, gilet_hv: Option<bool>, triangle: Option<bool>, constat_amiable: Option<bool>, ampoules_fusibles: Option<bool>, date_peremp_trousse: Option<String>, date_verif_extinc: Option<String>, conforme: Option<bool>, observations: Option<String>);
fleet_struct!(ConflitOutlook, titre: Option<String>, vehicule_spec_id: Option<String>, agent_concerne_id: Option<String>, debut_conflit: Option<String>, fin_conflit: Option<String>, origine: OrigineConflit, statut_conflit: StatutConflit, commentaire: Option<String>);
fleet_struct!(Agent, titre: Option<String>, reference_agent: Option<String>, agent_nom: Option<String>, agent_email: Option<String>, categorie_util: Option<String>, statut: Option<String>, site_principal: Option<String>, date_arrivee: Option<String>, date_depart: Option<String>, charte_info_signee: Option<bool>, date_signat_charte: Option<String>, sensib_cybersecu: Option<bool>, date_dern_sensib: Option<String>, observ_si: Option<String>, emails_supp: Option<String>, profil: Option<String>, initiales: Option<String>, pole: Option<String>);
fleet_struct!(Fournisseur, titre: Option<String>, nom_fournis: Option<String>, type_fournis: Option<String>, contact_princ: Option<String>, tel: Option<String>, adresse: Option<String>, site_web: Option<String>, num_contrat_marche: Option<String>, date_deb_contrat: Option<String>, date_fin_contrat: Option<String>, actif: Option<bool>, commentaire: Option<String>);
fleet_struct!(TelemetryObdRecord, vehicule_spec_id: Option<String>, obd_device_id: Option<String>, recorded_at: Option<String>, latitude: Option<f64>, longitude: Option<f64>, speed_kmh: Option<f64>, fuel_level_pct: Option<f64>, fuel_used_litres: Option<f64>, odometer_km: Option<f64>, event_type: Option<String>, cnil_suppressed: Option<bool>);
fleet_struct!(DepotCheckinRecord, vehicule_spec_id: Option<String>, agent_id: Option<String>, depot: Option<String>, checked_at: Option<String>, method: Option<String>, direction: Option<String>);

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct ListSyncStatus { pub list_key: String, pub title: String, pub count: usize, pub loaded: bool, pub message: Option<String> }
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct UnifiedVehicle { pub compteur: Option<CompteurVehicule>, pub specs: Option<SpecsVehicule> }
pub const FLEET_LISTS: &[(&str, &str)] = &[("compteur","COMPTEUR VÉHICULES"),("specs","SPÉCIFICATIONS VÉHICULE"),("entretiens","ENTRETIENS VÉHICULES"),("echeances","ÉCHÉANCES ET CONTRÔLES"),("relevesKm","RELEVÉS KM"),("consommationsCarb","CONSOMMATIONS CARBURANT"),("cartesCarb","CARTES CARBURANT"),("sinistres","SINISTRES VÉHICULES"),("equipementsSec","ÉQUIPEMENTS SÉCURITÉ VÉHICULES"),("conflitsOutlook","CONFLITS OUTLOOK"),("agents","AGENTS"),("fournisseurs","FOURNISSEURS")];
pub const FLEET_LIST_ALIASES: &[(&str, &str, &str)] = &[("agents","AGENTS","COMPTEUR AGENTS"),("fournisseurs","FOURNISSEURS","PRESTATAIRES")];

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
    fn fleet_serialization() {
        let v = serde_json::to_value(SpecsVehicule { id: "1".into(), titre: Some("Clio".into()), statut: StatutVehicule::EnCirculation, energie: Energie::Diesel, ..Default::default() }).unwrap();
        assert_eq!(v["id"], "1"); assert_eq!(v["statut"], "En circulation"); assert_eq!(v["energie"], "Diesel"); assert!(v["cnilGeoEnabled"].is_null());
        let unknown: SpecsVehicule = serde_json::from_value(serde_json::json!({"id":"2","statut":"Valeur inconnue"})).unwrap();
        assert_eq!(unknown.statut, StatutVehicule::Unknown);
        assert_eq!(Service::from_choice("Jeunesse - Tupac"), Service::JeunesseTupac);
        // V0.3.8 : « Voiture » + correction « Compacteur/rouleau » (alias legacy relu).
        assert_eq!(TypeVehicule::Voiture.as_str(), "Voiture");
        assert_eq!(TypeVehicule::from_choice("Voiture"), TypeVehicule::Voiture);
        assert_eq!(TypeVehicule::Compacteur.as_str(), "Compacteur/rouleau");
        assert_eq!(TypeVehicule::from_choice("Comptacteur/rouleau"), TypeVehicule::Compacteur);
        // V0.3.8 : « GNR » / « Aucune » / « Autre » (alias legacy « Autre (GPL…) » relu).
        assert_eq!(Energie::from_choice("GNR"), Energie::Gnr);
        assert_eq!(Energie::from_choice("Aucune"), Energie::Aucune);
        assert_eq!(Energie::from_choice("Autre"), Energie::Autre);
        assert_eq!(Energie::from_choice("Autre (GPL…)"), Energie::Autre);
        let legacy_energie: SpecsVehicule = serde_json::from_value(serde_json::json!({"id":"3","energie":"Autre (GPL…)","typeVehicule":"Comptacteur/rouleau"})).unwrap();
        assert_eq!(legacy_energie.energie, Energie::Autre);
        assert_eq!(legacy_energie.type_vehicule, TypeVehicule::Compacteur);
        assert_eq!(FLEET_LISTS.len(), 12);
    }
    #[test]
    fn specs_reference_roundtrip_and_legacy_default() {
        // V0.3.7 : référence obligatoire exposée en JSON (camelCase) et relue.
        let v = serde_json::to_value(SpecsVehicule { reference: "REF-001".into(), id: "1".into(), ..Default::default() }).unwrap();
        assert_eq!(v["reference"], "REF-001");
        let back: SpecsVehicule = serde_json::from_value(v).unwrap();
        assert_eq!(back.reference, "REF-001");
        // Payload antérieur à la V0.3.7 (sans `reference`) : désérialisation tolérante.
        let legacy: SpecsVehicule = serde_json::from_value(serde_json::json!({"id":"9","titre":"Camion"})).unwrap();
        assert_eq!(legacy.reference, "");
        assert_eq!(legacy.titre.as_deref(), Some("Camion"));
    }
    #[test]
    fn role_roundtrip() {
        for r in [Role::Admin, Role::FleetManager, Role::Direction, Role::FieldAgent] {
            assert_eq!(Role::from_str(r.as_str()), Some(r));
        }
        assert_eq!(Role::from_str("Nope"), None);
    }
    #[test]
    fn types_carb_tolerant_multi_values() {
        let multi: CarteCarb = serde_json::from_value(serde_json::json!({"id":"1","typesCarb":["Diesel","Essence"]})).unwrap();
        assert_eq!(multi.types_carb.0, vec!["Diesel", "Essence"]);
        let legacy: CarteCarb = serde_json::from_value(serde_json::json!({"id":"2","typesCarb":"Diesel"})).unwrap();
        assert_eq!(legacy.types_carb.0, vec!["Diesel"]);
        let csv = parse_multi_value("[\"Diesel\",\"Essence\"]");
        assert_eq!(csv, vec!["Diesel", "Essence"]);
        let out = serde_json::to_value(&multi).unwrap();
        assert_eq!(out["typesCarb"], serde_json::json!(["Diesel", "Essence"]));
    }
}
