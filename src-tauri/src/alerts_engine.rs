//! Bloc 3 — Moteur d'alertes réglementaires graduées J-60 → Jour J.
//! Évalue le parc actif (hors `Vendu`) sur dates d'échéance et seuils km.
use crate::business::parse_fr_date;
use crate::models::{
    CompteurVehicule, EcheanceControle, EntretienVehicule, EquipementSecVehicule,
    ReleveKm, SpecsVehicule, TypeControle,
};
use chrono::{Datelike, NaiveDate};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;

pub const ALERT_KIND_REGULATORY: &str = "reglementaire";
pub const ALERT_KIND_OBD: &str = "anti_vol_obd";

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub enum AlertLevel {
    #[serde(rename = "J-60")] J60,
    #[serde(rename = "J-30")] J30,
    #[serde(rename = "J-15")] J15,
    #[serde(rename = "J-7")] J7,
    #[serde(rename = "JourJ")] JourJ,
}
impl AlertLevel {
    pub fn code(&self) -> &'static str {
        match self { Self::J60 => "J-60", Self::J30 => "J-30", Self::J15 => "J-15", Self::J7 => "J-7", Self::JourJ => "JourJ" }
    }
    pub fn label_key(&self) -> &'static str {
        match self { Self::J60 => "alerts.levelJ60", Self::J30 => "alerts.levelJ30", Self::J15 => "alerts.levelJ15", Self::J7 => "alerts.levelJ7", Self::JourJ => "alerts.levelJourJ" }
    }
    /// Destinataires : palier -> rôles d'escalade (routage Gestionnaire → DST → DGS).
    pub fn recipients(&self) -> Vec<&'static str> {
        match self {
            Self::J60 | Self::J30 => vec!["gestionnaire"],
            Self::J15 => vec!["dst", "gestionnaire"],
            Self::J7 | Self::JourJ => vec!["gestionnaire", "dst", "dgs"],
        }
    }
    pub fn is_escalated(&self) -> bool { matches!(self, Self::J15 | Self::J7 | Self::JourJ) }
    pub fn is_critical(&self) -> bool { matches!(self, Self::J7 | Self::JourJ) }
    pub fn from_code(s: &str) -> Option<Self> {
        match s.trim() {
            "J-60" => Some(Self::J60), "J-30" => Some(Self::J30), "J-15" => Some(Self::J15),
            "J-7" => Some(Self::J7), "JourJ" | "Jour J" | "Jour J / Dépassé" => Some(Self::JourJ), _ => None,
        }
    }
}

/// Paliers officiels : (jours, km restants). Jour J si <=0 jour ou km dépassé.
pub fn level_for(days_left: Option<i64>, km_left: Option<f64>) -> Option<AlertLevel> {
    let by_days = days_left.and_then(|d| if d > 60 { None } else { Some(level_for_days(d)) });
    let by_km = km_left.and_then(|k| {
        if k <= 0.0 { Some(AlertLevel::JourJ) } else if k <= 300.0 { Some(AlertLevel::J7) }
        else if k <= 750.0 { Some(AlertLevel::J15) } else if k <= 1500.0 { Some(AlertLevel::J30) }
        else if k <= 3000.0 { Some(AlertLevel::J60) } else { None }
    });
    match (by_days, by_km) {
        (Some(a), Some(b)) => Some(a.max(b)),
        (Some(a), None) => Some(a),
        (None, Some(b)) => Some(b),
        _ => None,
    }
}
fn level_for_days(d: i64) -> AlertLevel {
    if d <= 0 { AlertLevel::JourJ } else if d <= 7 { AlertLevel::J7 }
    else if d <= 15 { AlertLevel::J15 } else if d <= 30 { AlertLevel::J30 } else { AlertLevel::J60 }
}


#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct AlertRecord {
    pub id: String,
    pub dedup_key: String,
    pub vehicule_spec_id: String,
    pub vehicle_label: String,
    pub immat: Option<String>,
    pub service: Option<String>,
    pub kind: String,
    pub level: String,
    pub check_type: String,
    pub due_date: Option<String>,
    pub days_left: Option<i64>,
    pub km_left: Option<f64>,
    pub current_km: Option<f64>,
    pub recipients: Vec<String>,
    pub status: String,
    pub generated_at: String,
    pub acknowledged_at: Option<String>,
    pub acknowledged_by: Option<String>,
    pub justification: Option<String>,
    pub message: String,
}

pub fn last_km(spec_id: &str, releves: &[ReleveKm]) -> Option<f64> {
    let mut best: Option<(NaiveDate, f64)> = None;
    for r in releves {
        if r.vehicule_spec_id.as_deref() != Some(spec_id) { continue; }
        let Some(km) = r.kilometrage else { continue };
        let d = r.date.as_deref().and_then(parse_fr_date).unwrap_or_else(|| NaiveDate::from_ymd_opt(1970,1,1).unwrap());
        if best.map(|(bd, _)| d >= bd).unwrap_or(true) { best = Some((d, km)); }
    }
    best.map(|(_, km)| km)
}

fn fmt_date(d: NaiveDate) -> String { d.format("%d/%m/%Y").to_string() }

fn has_upcoming_rdv(spec_id: &str, due: NaiveDate, entretiens: &[EntretienVehicule], today: NaiveDate) -> bool {
    entretiens.iter().filter(|e| e.vehicule_spec_id.as_deref() == Some(spec_id)).any(|e| {
        let interv = e.date_interv.as_deref().and_then(parse_fr_date);
        let restit = e.date_restit.as_deref().and_then(parse_fr_date).or(interv);
        restit.map(|d| d >= today && d <= due).unwrap_or(false)
    })
}

/// Candidat d'alerte par véhicule : (palier, contrôle, échéance, jours restants, km restants).
type Candidate = (AlertLevel, String, Option<NaiveDate>, Option<i64>, Option<f64>);

/// Évalue tout le parc actif et produit une alerte par véhicule (palier le plus sévère).
#[allow(clippy::too_many_arguments)]
pub fn evaluate_fleet(
    specs: &[SpecsVehicule], compteurs: &[CompteurVehicule], echeances: &[EcheanceControle],
    releves: &[ReleveKm], entretiens: &[EntretienVehicule], equipements: &[EquipementSecVehicule],
    today: NaiveDate, generated_at: &str,
) -> Vec<AlertRecord> {
    let mut out: Vec<AlertRecord> = Vec::new();
    for spec in specs {
        if spec.statut.as_str() == "Vendu" || spec.id.trim().is_empty() { continue; }
        let label = spec_label(spec);
        let service = compteurs.iter()
            .find(|c| c.vehicule_spec_id.as_deref() == Some(spec.id.as_str()) || spec.ref_vehicule_compteur_id.as_deref() == Some(c.id.as_str()))
            .map(|c| c.service.as_str().to_string()).filter(|s| !s.is_empty());
        let km = last_km(&spec.id, releves);
        let mut cands: Vec<Candidate> = Vec::new();
        for e in echeances.iter().filter(|e| e.vehicule_spec_id.as_deref() == Some(spec.id.as_str())) {
            let ct_label = match e.type_controle { TypeControle::Unknown => "Contrôle".to_string(), t => t.as_str().to_string() };
            for (raw, name) in [(e.date_cont.as_deref(), ct_label.clone()), (e.date_ent.as_deref(), "Entretien".to_string()), (e.date_poll.as_deref(), "Antipollution".to_string())] {
                let Some(due) = raw.and_then(parse_fr_date) else { continue };
                let days = (due - today).num_days();
                if let Some(lvl) = level_for(Some(days), None) { cands.push((lvl, name, Some(due), Some(days), None)); }
            }
            if e.airbag == Some(true) { cands.push((AlertLevel::JourJ, "Rappel airbag".to_string(), None, Some(0), None)); }
        }
        if let (Some(period_km), Some(cur_km)) = (spec.period_rev_km, km) {
            let left = period_km - cur_km;
            if let Some(lvl) = level_for(None, Some(left)) { cands.push((lvl, "Révision (km)".to_string(), None, None, Some(left))); }
        }
        if let Some(months) = spec.period_rev_mois {
            if months > 0.0 {
                let base = spec.date_acquisition.as_deref().and_then(parse_fr_date)
                    .or_else(|| spec.mise_en_circ.as_deref().and_then(parse_fr_date));
                if let Some(b) = base {
                    if let Some(due) = add_months(b, months as u32) {
                        let days = (due - today).num_days();
                        if days > -366 {
                            if let Some(lvl) = level_for(Some(days), None) { cands.push((lvl, "Révision (date)".to_string(), Some(due), Some(days), None)); }
                        }
                    }
                }
            }
        }
        for eq in equipements.iter().filter(|x| x.vehicule_spec_id.as_deref() == Some(spec.id.as_str())) {
            for (raw, name) in [(eq.date_verif_extinc.as_deref(), "Extincteur"), (eq.date_peremp_trousse.as_deref(), "Trousse de secours")] {
                let Some(due) = raw.and_then(parse_fr_date) else { continue };
                let days = (due - today).num_days();
                if let Some(lvl) = level_for(Some(days), None) { cands.push((lvl, name.to_string(), Some(due), Some(days), None)); }
            }
        }
        if cands.is_empty() { continue; }
        cands.sort_by_key(|c| std::cmp::Reverse(c.0));
        let (level, check_type, due, days, km_left) = cands.into_iter().next().unwrap();
        let has_rdv = due.map(|d| has_upcoming_rdv(&spec.id, d, entretiens, today)).unwrap_or(false);
        let recipients: Vec<String> = level.recipients().iter().map(|s| s.to_string()).collect();
        out.push(AlertRecord {
            id: uuid::Uuid::new_v4().to_string(),
            dedup_key: format!("{}|{}|{}", spec.id, check_type, level.code()),
            vehicule_spec_id: spec.id.clone(),
            vehicle_label: label.clone(),
            immat: spec.immat.clone(),
            service,
            kind: ALERT_KIND_REGULATORY.to_string(),
            level: level.code().to_string(),
            check_type: check_type.clone(),
            due_date: due.map(fmt_date),
            days_left: days,
            km_left,
            current_km: km,
            recipients,
            status: if level.is_escalated() && !(level == AlertLevel::J15 && has_rdv) { "escalated".into() } else { "active".into() },
            generated_at: generated_at.to_string(),
            acknowledged_at: None, acknowledged_by: None, justification: None,
            message: build_message(&label, spec.immat.as_deref(), &check_type, level, due, days, km_left, level == AlertLevel::JourJ, has_rdv),
        });
    }
    out
}


pub fn spec_label(spec: &SpecsVehicule) -> String {
    let mut parts: Vec<String> = Vec::new();
    for v in [spec.reference.clone(), spec.titre.clone().unwrap_or_default(), spec.immat.clone().unwrap_or_default()] {
        let t = v.trim().to_string();
        if !t.is_empty() && !parts.contains(&t) { parts.push(t); }
    }
    if parts.is_empty() { spec.id.clone() } else { parts.join(" — ") }
}

pub fn add_months(d: NaiveDate, months: u32) -> Option<NaiveDate> {
    let total = (d.year() as i64) * 12 + (d.month() as i64) - 1 + months as i64;
    let year = (total / 12) as i32;
    let month = ((total % 12) + 1) as u32;
    let mut day = d.day();
    loop {
        if let Some(nd) = NaiveDate::from_ymd_opt(year, month, day) { return Some(nd); }
        if day == 1 { return None; }
        day -= 1;
    }
}

#[allow(clippy::too_many_arguments)]
fn build_message(label: &str, immat: Option<&str>, check: &str, level: AlertLevel, due: Option<NaiveDate>,
                 days: Option<i64>, km_left: Option<f64>, blocking: bool, has_rdv: bool) -> String {
    let imm = immat.map(|i| format!(" ({i})")).unwrap_or_default();
    let when = match (due, days) {
        (Some(d), Some(dd)) => format!("échéance le {} ({})", fmt_date(d), if dd < 0 { format!("en retard de {} j", -dd) } else if dd == 0 { "aujourd'hui".into() } else { format!("dans {dd} j") }),
        _ => String::new(),
    };
    let km_part = km_left.map(|k| if k < 0.0 { format!("kilométrage dépassé de {} km", (-k).round() as i64) } else { format!("plus que {} km avant seuil", k.round() as i64) }).unwrap_or_default();
    let detail = [when, km_part].into_iter().filter(|s| !s.is_empty()).collect::<Vec<_>>().join(" · ");
    if blocking {
        format!("⛔ Interdiction réglementaire de circulation — {label}{imm} : {check} {} — immobilisation immédiate recommandée.", detail)
    } else if level == AlertLevel::J15 && has_rdv {
        format!("⚠ {} — {label}{imm} : {check} {} — rendez-vous garage enregistré, suivi Gestionnaire.", level.code(), detail)
    } else if level == AlertLevel::J15 {
        format!("🔶 {} Escalade DST — {label}{imm} : {check} {} — aucun rendez-vous garage, prise en charge DST requise.", level.code(), detail)
    } else if level == AlertLevel::J7 {
        format!("🔴 {} Urgence critique — {label}{imm} : {check} {} — Gestionnaire, DST et DGS alertés, immobilisation préventive à envisager.", level.code(), detail)
    } else {
        format!("{} — {label}{imm} : {check} {}.", level.label_key(), detail)
    }
}

pub fn dedup_new(candidates: Vec<AlertRecord>, existing_keys: &HashSet<String>) -> Vec<AlertRecord> {
    let mut seen: HashSet<String> = existing_keys.clone();
    candidates.into_iter().filter(|a| seen.insert(a.dedup_key.clone())).collect()
}

pub fn level_rank(code: &str) -> i32 {
    AlertLevel::from_code(code).map(|l| l as i32).unwrap_or(-1)
}


#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{Energie, GenreVehicule, StatutVehicule, TypeVehicule, CategorieVehicule, ModeAcquisition, TypeIntervention};
    fn today() -> NaiveDate { NaiveDate::from_ymd_opt(2026,12,15).unwrap() }
    fn spec(id: &str, statut: StatutVehicule) -> SpecsVehicule {
        SpecsVehicule { id: id.into(), reference: format!("REF-{id}"), titre: Some("Clio".into()), immat: Some("AA-123-AA".into()),
            statut, energie: Energie::Diesel, genre: GenreVehicule::Vp, type_vehicule: TypeVehicule::Voiture,
            categorie: CategorieVehicule::Moins3T5, mode_acquisition: ModeAcquisition::AchatComptant, ..Default::default() }
    }
    fn ech(spec_id: &str, date: &str) -> EcheanceControle {
        EcheanceControle { id: uuid::Uuid::new_v4().to_string(), vehicule_spec_id: Some(spec_id.into()),
            type_controle: TypeControle::Ct, date_cont: Some(date.into()), ..Default::default() }
    }
    #[test]
    fn five_levels_by_days() {
        assert_eq!(level_for(Some(45), None), Some(AlertLevel::J60));
        assert_eq!(level_for(Some(20), None), Some(AlertLevel::J30));
        assert_eq!(level_for(Some(10), None), Some(AlertLevel::J15));
        assert_eq!(level_for(Some(5), None), Some(AlertLevel::J7));
        assert_eq!(level_for(Some(0), None), Some(AlertLevel::JourJ));
        assert_eq!(level_for(Some(-3), None), Some(AlertLevel::JourJ));
        assert_eq!(level_for(Some(90), None), None);
    }
    #[test]
    fn five_levels_by_km() {
        assert_eq!(level_for(None, Some(2500.0)), Some(AlertLevel::J60));
        assert_eq!(level_for(None, Some(1200.0)), Some(AlertLevel::J30));
        assert_eq!(level_for(None, Some(600.0)), Some(AlertLevel::J15));
        assert_eq!(level_for(None, Some(200.0)), Some(AlertLevel::J7));
        assert_eq!(level_for(None, Some(-50.0)), Some(AlertLevel::JourJ));
        assert_eq!(level_for(None, Some(5000.0)), None);
    }
    #[test]
    fn routing_recipients() {
        assert_eq!(AlertLevel::J60.recipients(), vec!["gestionnaire"]);
        assert_eq!(AlertLevel::J30.recipients(), vec!["gestionnaire"]);
        assert_eq!(AlertLevel::J15.recipients(), vec!["dst", "gestionnaire"]);
        assert_eq!(AlertLevel::J7.recipients(), vec!["gestionnaire", "dst", "dgs"]);
        assert_eq!(AlertLevel::JourJ.recipients(), vec!["gestionnaire", "dst", "dgs"]);
    }
    #[test]
    fn evaluate_excludes_sold_and_dedup() {
        let s1 = spec("s1", StatutVehicule::EnCirculation);
        let s2 = spec("s2", StatutVehicule::Vendu);
        let out = evaluate_fleet(&[s1.clone(), s2], &[], &[ech("s1","20/12/2026"), ech("s2","20/12/2026")], &[], &[], &[], today(), "2026-12-15T08:00:00Z");
        assert_eq!(out.len(), 1);
        assert_eq!(out[0].level, "J-7");
        let keys: HashSet<String> = out.iter().map(|a| a.dedup_key.clone()).collect();
        assert!(dedup_new(out.clone(), &keys).is_empty());
        let _ = s1;
    }
    #[test]
    fn j15_with_rdv_not_escalated() {
        let s = spec("s1", StatutVehicule::EnCirculation);
        let ent = EntretienVehicule { id: "e1".into(), vehicule_spec_id: Some("s1".into()),
            date_interv: Some("20/12/2026".into()), date_restit: Some("22/12/2026".into()),
            type_intervention: TypeIntervention::Preventif, ..Default::default() };
        let no_rdv = evaluate_fleet(std::slice::from_ref(&s), &[], &[ech("s1","25/12/2026")], &[], &[], &[], today(), "2026-12-15T08:00:00Z");
        assert_eq!(no_rdv[0].status, "escalated");
        let with_rdv = evaluate_fleet(&[s], &[], &[ech("s1","25/12/2026")], &[], &[ent], &[], today(), "2026-12-15T08:00:00Z");
        assert_eq!(with_rdv[0].status, "active");
    }
    #[test]
    fn km_threshold_and_overdue() {
        let mut s = spec("s1", StatutVehicule::EnCirculation);
        s.period_rev_km = Some(10000.0);
        let rel = ReleveKm { id: "r1".into(), vehicule_spec_id: Some("s1".into()), date: Some("10/12/2026".into()), kilometrage: Some(9800.0), ..Default::default() };
        let out = evaluate_fleet(std::slice::from_ref(&s), &[], &[], std::slice::from_ref(&rel), &[], &[], today(), "2026-12-15T08:00:00Z");
        assert_eq!(out[0].level, "J-7");
        let rel2 = ReleveKm { id: "r2".into(), vehicule_spec_id: Some("s1".into()), date: Some("14/12/2026".into()), kilometrage: Some(10100.0), ..Default::default() };
        let out2 = evaluate_fleet(&[s], &[], &[], &[rel2], &[], &[], today(), "2026-12-15T08:00:00Z");
        assert_eq!(out2[0].level, "JourJ");
        assert!(out2[0].message.contains("Interdiction"));
    }
}

