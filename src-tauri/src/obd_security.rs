//! Bloc 3 — Sécurité anti-vol OBD & journal CNIL immuable.
//! Débranchement suspect, mouvement hors horaires, exception GPS journalisée.
use crate::alerts_engine::{AlertRecord, ALERT_KIND_OBD};
use crate::business::parse_fr_date;
use crate::models::{EntretienVehicule, SpecsVehicule, TelemetryObdRecord};
use chrono::{Datelike, NaiveDate, NaiveDateTime, NaiveTime};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;

pub const EVENT_DISCONNECT: &str = "debranchement_suspect";
pub const EVENT_MOVEMENT: &str = "mouvement_hors_horaires";
pub const EVENT_SIGNAL_LOSS: &str = "perte_signal_prolongee";
pub const EVENT_FUEL_DROP: &str = "baisse_carburant_suspecte";

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct CnilAuditEntry {
    pub id: String,
    pub at: String,
    pub vehicule_spec_id: String,
    pub vehicle_label: String,
    pub actor: String,
    pub reason: String,
    pub confidential: bool,
}

/// Jours fériés FR (métropole) : fixes + Pâques (computus) + Pentecôte.
pub fn is_french_holiday(d: NaiveDate) -> bool {
    let fixed: [(u32, u32); 8] = [(1,1),(5,1),(5,8),(7,14),(8,15),(11,1),(11,11),(12,25)];
    if fixed.contains(&(d.month(), d.day())) { return true; }
    let easter = easter_sunday(d.year());
    let offset = (d - easter).num_days();
    offset == 1 || offset == 39 || offset == 50 // lundi de Pâques, Ascension, lundi de Pentecôte
}
pub fn easter_sunday(year: i32) -> NaiveDate {
    let a = year % 19; let b = year / 100; let c = year % 100;
    let d = b / 4; let e = b % 4; let f = (b + 8) / 25; let g = (b - f + 1) / 3;
    let h = (19 * a + b - d - g + 15) % 30; let i = c / 4; let k = c % 4;
    let l = (32 + 2 * e + 2 * i - h - k) % 7; let m = (a + 11 * h + 22 * l) / 451;
    let month = ((h + l - 7 * m + 114) / 31) as u32;
    let day = (((h + l - 7 * m + 114) % 31) + 1) as u32;
    NaiveDate::from_ymd_opt(year, month, day).unwrap_or_else(|| NaiveDate::from_ymd_opt(year, 4, 1).unwrap())
}

fn parse_time(s: Option<&str>) -> Option<NaiveTime> {
    s.and_then(|x| NaiveTime::parse_from_str(x.trim(), "%H:%M").ok().or_else(|| NaiveTime::parse_from_str(x.trim(), "%H:%M:%S").ok()))
}

/// `true` si l'instant est hors plage de service (horaires, week-end ou férié).
/// Week-ends/fériés comptent hors service même dans la plage horaire configurée.
pub fn is_outside_service(spec: &SpecsVehicule, at: NaiveDateTime) -> bool {
    let wd = at.weekday().num_days_from_monday(); // 0 lun … 6 dim
    if wd >= 5 { return true; }
    if is_french_holiday(at.date()) { return true; }
    let Some(start) = parse_time(spec.service_hours_start.as_deref()) else { return false };
    let Some(end) = parse_time(spec.service_hours_end.as_deref()) else { return false };
    let t = at.time();
    if start <= end { t < start || t > end } else { !(t >= start || t <= end) }
}

fn in_maintenance(spec_id: &str, at: NaiveDateTime, entretiens: &[EntretienVehicule]) -> bool {
    let day = at.date();
    entretiens.iter().filter(|e| e.vehicule_spec_id.as_deref() == Some(spec_id)).any(|e| {
        let start = e.date_interv.as_deref().and_then(parse_fr_date);
        let end = e.date_restit.as_deref().and_then(parse_fr_date).or(start);
        match (start, end) { (Some(s), Some(en)) => day >= s && day <= en, _ => false }
    })
}

fn parse_dt(s: Option<&str>) -> Option<NaiveDateTime> {
    let raw = s?.trim();
    if let Ok(d) = NaiveDateTime::parse_from_str(raw, "%Y-%m-%dT%H:%M:%S") { return Some(d); }
    if let Ok(d) = NaiveDateTime::parse_from_str(raw, "%Y-%m-%d %H:%M:%S") { return Some(d); }
    if let Ok(d) = NaiveDateTime::parse_from_str(raw, "%d/%m/%Y %H:%M:%S") { return Some(d); }
    parse_fr_date(raw).and_then(|d| NaiveDateTime::new(d, NaiveTime::from_hms_opt(0,0,0).unwrap()).into())
}

/// Analyse les enregistrements OBD d'un véhicule et produit les alertes anti-vol.
pub fn analyze_vehicle(
    spec: &SpecsVehicule, records: &[TelemetryObdRecord], entretiens: &[EntretienVehicule],
    generated_at: &str,
) -> (Vec<AlertRecord>, Vec<CnilAuditEntry>) {
    let mut alerts: Vec<AlertRecord> = Vec::new();
    let mut audit: Vec<CnilAuditEntry> = Vec::new();
    let label = crate::alerts_engine::spec_label(spec);
    let mut sorted: Vec<&TelemetryObdRecord> = records.iter().filter(|r| r.vehicule_spec_id.as_deref() == Some(spec.id.as_str())).collect();
    sorted.sort_by_key(|r| parse_dt(r.recorded_at.as_deref()));
    let mk = |etype: &str, msg: String, at: &str| AlertRecord {
        id: uuid::Uuid::new_v4().to_string(),
        dedup_key: format!("{}|{}|{}", spec.id, etype, at),
        vehicule_spec_id: spec.id.clone(),
        vehicle_label: label.clone(),
        immat: spec.immat.clone(),
        service: None,
        kind: ALERT_KIND_OBD.to_string(),
        level: "JourJ".to_string(),
        check_type: etype.to_string(),
        due_date: Some(at.to_string()),
        days_left: Some(0), km_left: None, current_km: None,
        recipients: vec!["astreinte".into(), "gestionnaire".into(), "dst".into()],
        status: "escalated".to_string(),
        generated_at: generated_at.to_string(),
        acknowledged_at: None, acknowledged_by: None, justification: None,
        message: msg,
    };
    let mut last_seen: Option<NaiveDateTime> = None;
    let mut prev_fuel: Option<f64> = None;
    for r in &sorted {
        let Some(at) = parse_dt(r.recorded_at.as_deref()) else { continue };
        let at_iso = at.format("%Y-%m-%dT%H:%M:%SZ").to_string();
        let etype = r.event_type.as_deref().unwrap_or("").to_lowercase();
        let maintenance = in_maintenance(&spec.id, at, entretiens);
        let outside = is_outside_service(spec, at);
        let moving = r.speed_kmh.map(|v| v > 5.0).unwrap_or(false)
            || matches!(etype.as_str(), "demarrage" | "start" | "movement" | "mouvement");
        // Débranchement suspect / perte de signal prolongée hors entretien.
        if matches!(etype.as_str(), "debranchement" | "disconnect" | "power_loss" | "arrachement") && !maintenance {
            alerts.push(mk(EVENT_DISCONNECT, format!("🔌 Débranchement suspect du boîtier OBD — {label} ({})", at.format("%d/%m/%Y %H:%M")), &at_iso));
        } else if let Some(prev) = last_seen {
            if (at - prev).num_hours() >= 24 && !maintenance && moving {
                alerts.push(mk(EVENT_SIGNAL_LOSS, format!("📡 Perte de signal prolongée du boîtier OBD — {label} ({})", at.format("%d/%m/%Y %H:%M")), &at_iso));
            }
            let _ = prev;
        }
        // Mouvement / démarrage hors horaires de service (week-end, férié, nuit) -> vol suspect.
        if moving && outside && !maintenance {
            alerts.push(mk(EVENT_MOVEMENT, format!("🚨 Mouvement hors horaires autorisées — alerte vol potentielle — {label} ({})", at.format("%d/%m/%Y %H:%M")), &at_iso));
            // Exception GPS : levée strictement journalisée (CNIL).
            if r.latitude.is_some() && r.longitude.is_some() {
                audit.push(CnilAuditEntry {
                    id: uuid::Uuid::new_v4().to_string(), at: at_iso.clone(),
                    vehicule_spec_id: spec.id.clone(), vehicle_label: label.clone(),
                    actor: "system".into(),
                    reason: "Levée exception GPS anti-vol (mouvement hors horaires)".into(),
                    confidential: true,
                });
            }
        }
        // Baisse brutale de carburant à l'arrêt (siphonnage).
        if let (Some(prev), Some(cur)) = (prev_fuel, r.fuel_level_pct) {
            if prev - cur >= 20.0 && !moving && !maintenance {
                alerts.push(mk(EVENT_FUEL_DROP, format!("⛽ Baisse brutale de carburant suspectée (siphonnage) — {label} ({})", at.format("%d/%m/%Y %H:%M")), &at_iso));
            }
        }
        if let Some(f) = r.fuel_level_pct { prev_fuel = Some(f); }
        last_seen = Some(at);
    }
    (alerts, audit)
}

/// Construit une entrée d'audit CNIL (exception GPS manuelle justifiée).
pub fn gps_exception_entry(spec: &SpecsVehicule, actor: &str, reason: &str, at_iso: &str) -> CnilAuditEntry {
    CnilAuditEntry {
        id: uuid::Uuid::new_v4().to_string(), at: at_iso.to_string(),
        vehicule_spec_id: spec.id.clone(), vehicle_label: crate::alerts_engine::spec_label(spec),
        actor: actor.to_string(), reason: reason.to_string(), confidential: true,
    }
}

/// Décide si la position peut être lue : jamais hors exception anti-vol journalisée,
/// jamais si le coupe-circuit CNIL (`cnil_geo_enabled == false`) est actif en fonctionnement normal.
pub fn gps_readable(spec: &SpecsVehicule, at: NaiveDateTime, exception_active: bool, exception_logged: bool) -> bool {
    if exception_active && exception_logged { return true; }
    if spec.cnil_geo_enabled == Some(false) { return false; }
    !is_outside_service(spec, at)
}

pub fn dedup_obd(alerts: Vec<AlertRecord>, existing: &HashSet<String>) -> Vec<AlertRecord> {
    let mut seen = existing.clone();
    alerts.into_iter().filter(|a| seen.insert(a.dedup_key.clone())).collect()
}


#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{CategorieVehicule, Energie, GenreVehicule, ModeAcquisition, StatutVehicule, TypeIntervention, TypeVehicule};
    fn spec() -> SpecsVehicule {
        SpecsVehicule { id: "s1".into(), reference: "REF-1".into(), titre: Some("Clio".into()), immat: Some("AA-1".into()),
            statut: StatutVehicule::EnCirculation, energie: Energie::Diesel, genre: GenreVehicule::Vp,
            type_vehicule: TypeVehicule::Voiture, categorie: CategorieVehicule::Moins3T5,
            mode_acquisition: ModeAcquisition::AchatComptant,
            cnil_geo_enabled: Some(true), service_hours_start: Some("06:00".into()), service_hours_end: Some("20:00".into()),
            ..Default::default() }
    }
    fn rec(at: &str, etype: &str, speed: Option<f64>, lat: Option<f64>) -> TelemetryObdRecord {
        TelemetryObdRecord { id: uuid::Uuid::new_v4().to_string(), vehicule_spec_id: Some("s1".into()),
            recorded_at: Some(at.into()), event_type: Some(etype.into()), speed_kmh: speed,
            latitude: lat, longitude: lat.map(|v| v + 1.0), ..Default::default() }
    }
    #[test]
    fn holidays_and_weekend_outside() {
        assert!(is_french_holiday(NaiveDate::from_ymd_opt(2026,5,1).unwrap()));
        assert!(is_french_holiday(NaiveDate::from_ymd_opt(2026,7,14).unwrap()));
        assert!(!is_french_holiday(NaiveDate::from_ymd_opt(2026,12,15).unwrap()));
        let s = spec();
        // Samedi 19/12/2026 10:00 -> hors service (week-end).
        let sat = NaiveDateTime::parse_from_str("2026-12-19 10:00:00", "%Y-%m-%d %H:%M:%S").unwrap();
        assert!(is_outside_service(&s, sat));
        // Mardi 15/12/2026 10:00 -> dans la plage.
        let tue = NaiveDateTime::parse_from_str("2026-12-15 10:00:00", "%Y-%m-%d %H:%M:%S").unwrap();
        assert!(!is_outside_service(&s, tue));
        // Mardi 15/12/2026 02:00 -> hors plage.
        let night = NaiveDateTime::parse_from_str("2026-12-15 02:00:00", "%Y-%m-%d %H:%M:%S").unwrap();
        assert!(is_outside_service(&s, night));
    }
    #[test]
    fn disconnect_alert_and_maintenance_exemption() {
        let s = spec();
        let recs = vec![rec("2026-12-15T10:00:00", "debranchement", None, None)];
        let (alerts, _) = analyze_vehicle(&s, &recs, &[], "2026-12-15T12:00:00Z");
        assert_eq!(alerts.len(), 1);
        assert_eq!(alerts[0].check_type, EVENT_DISCONNECT);
        let ent = EntretienVehicule { id: "e1".into(), vehicule_spec_id: Some("s1".into()),
            date_interv: Some("15/12/2026".into()), date_restit: Some("15/12/2026".into()),
            type_intervention: TypeIntervention::Preventif, ..Default::default() };
        let (alerts2, _) = analyze_vehicle(&s, &recs, &[ent], "2026-12-15T12:00:00Z");
        assert!(alerts2.is_empty());
    }
    #[test]
    fn night_movement_triggers_antivol_and_cnil_log() {
        let s = spec();
        let recs = vec![rec("2026-12-15T02:30:00", "mouvement", Some(30.0), Some(48.1))];
        let (alerts, audit) = analyze_vehicle(&s, &recs, &[], "2026-12-15T12:00:00Z");
        assert!(alerts.iter().any(|a| a.check_type == EVENT_MOVEMENT));
        assert_eq!(audit.len(), 1);
        assert!(audit[0].reason.contains("GPS"));
    }
    #[test]
    fn gps_blocked_when_cnil_off() {
        let mut s = spec(); s.cnil_geo_enabled = Some(false);
        let tue = NaiveDateTime::parse_from_str("2026-12-15 10:00:00", "%Y-%m-%d %H:%M:%S").unwrap();
        assert!(!gps_readable(&s, tue, false, false));
        assert!(gps_readable(&s, tue, true, true));
        assert!(!gps_readable(&s, tue, true, false));
    }
}

