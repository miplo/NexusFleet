use crate::models::{AppError, AppResult, Role};
use chrono::{NaiveDate, NaiveDateTime, NaiveTime};

/// RBAC d'écriture par liste (CDC §2.3) : Admin + Gestionnaire écrivent partout ;
/// l'Agent terrain peut saisir relevés/sinistres/pointage/conflits et check-lists.
pub fn role_can_write(role: &Role, list_key: &str) -> bool {
    if matches!(role, Role::Admin | Role::FleetManager) {
        return true;
    }
    matches!(role, Role::FieldAgent)
        && matches!(
            list_key,
            "relevesKm" | "sinistres" | "conflitsOutlook" | "equipementsSec" | "pointageDepot" | "telemetrieObd"
        )
}

pub fn require_write(role: &Role, list_key: &str) -> AppResult<()> {
    if role_can_write(role, list_key) {
        Ok(())
    } else {
        Err(AppError::Message(format!(
            "rbac: rôle {} non autorisé en écriture sur {}",
            role.as_str(),
            list_key
        )))
    }
}

/// Parse « JJ/MM/AAAA », « AAAA-MM-JJ » et « JJ/MM/AAAA HH:MM(:SS) ».
pub fn parse_fr_date(s: &str) -> Option<NaiveDate> {
    let t = s.trim();
    if t.is_empty() {
        return None;
    }
    for fmt in ["%d/%m/%Y", "%Y-%m-%d", "%d-%m-%Y", "%d.%m.%Y"] {
        if let Ok(d) = NaiveDate::parse_from_str(t, fmt) {
            return Some(d);
        }
    }
    if let Ok(dt) = NaiveDateTime::parse_from_str(t, "%d/%m/%Y %H:%M:%S") {
        return Some(dt.date());
    }
    if let Ok(dt) = NaiveDateTime::parse_from_str(t, "%d/%m/%Y %H:%M") {
        return Some(dt.date());
    }
    None
}

/// Code couleur véhicule (CDC §2.7) : green / orange / red / blue.
pub fn vehicle_color(
    statut: &str,
    prochaine_echeance: Option<NaiveDate>,
    km_restants: Option<f64>,
    today: NaiveDate,
) -> &'static str {
    match statut.trim() {
        "Immobilisé" => return "blue",
        "Hors Service/Panne" | "Vendu" => return "red",
        _ => {}
    }
    if let Some(e) = prochaine_echeance {
        let days = (e - today).num_days();
        if days < 0 {
            return "red";
        }
        if days <= 30 {
            return "orange";
        }
    }
    if let Some(km) = km_restants {
        if km < 0.0 {
            return "red";
        }
        if km <= 1500.0 {
            return "orange";
        }
    }
    "green"
}

/// État d'une échéance : overdue / soon (≤30 j) / ok / none.
pub fn deadline_state(date: Option<NaiveDate>, today: NaiveDate) -> &'static str {
    match date {
        None => "none",
        Some(d) if d < today => "overdue",
        Some(d) if (d - today).num_days() <= 30 => "soon",
        Some(_) => "ok",
    }
}


/// TCO véhicule = entretien TTC + carburant + sinistres (+ amortissement HT si fourni).
pub fn compute_tco(entretien_ttc: f64, carburant: f64, sinistres: f64, amortissement: f64) -> f64 {
    entretien_ttc + carburant + sinistres + amortissement
}

/// Vétusté LOM (CDC §2.7) : âge > 10 ans, km > 150 000 ou ratio entretien/valeur > 0,35.
pub fn is_obsolete(mise_en_circ: Option<NaiveDate>, km: Option<f64>, entretien_annuel: f64, valeur_ht: Option<f64>, today: NaiveDate) -> bool {
    if let Some(d) = mise_en_circ {
        if (today - d).num_days() > 10 * 365 {
            return true;
        }
    }
    if km.map(|k| k > 150_000.0).unwrap_or(false) {
        return true;
    }
    if let Some(v) = valeur_ht {
        if v > 0.0 && entretien_annuel / v > 0.35 {
            return true;
        }
    }
    false
}

/// CNIL : position masquée si géolocalisation coupée ou hors plages de service.
pub fn cnil_should_suppress(geo_enabled: Option<bool>, service_start: Option<&str>, service_end: Option<&str>, now: NaiveTime) -> bool {
    if geo_enabled == Some(false) {
        return true;
    }
    let (Some(s), Some(e)) = (service_start, service_end) else {
        return false;
    };
    let (Ok(s), Ok(e)) = (NaiveTime::parse_from_str(s.trim(), "%H:%M"), NaiveTime::parse_from_str(e.trim(), "%H:%M")) else {
        return false;
    };
    if s <= e {
        now < s || now > e
    } else {
        !(now >= s || now <= e)
    }
}

/// Consommation L/100 km entre deux pleins.
pub fn consumption_l100(prev_km: Option<f64>, prev_litres: Option<f64>, km: f64, litres: f64) -> Option<f64> {
    let (pk, _pl) = (prev_km?, prev_litres?);
    let dist = km - pk;
    if dist <= 0.0 {
        return None;
    }
    Some(litres / dist * 100.0)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rbac_write_matrix() {
        assert!(role_can_write(&Role::Admin, "specs"));
        assert!(role_can_write(&Role::FleetManager, "entretiens"));
        assert!(!role_can_write(&Role::Direction, "specs"));
        assert!(!role_can_write(&Role::Direction, "relevesKm"));
        assert!(role_can_write(&Role::FieldAgent, "relevesKm"));
        assert!(!role_can_write(&Role::FieldAgent, "specs"));
        assert!(require_write(&Role::FleetManager, "agents").is_ok());
        assert!(require_write(&Role::Direction, "agents").is_err());
    }
    #[test]
    fn fr_dates_and_colors() {
        let today = NaiveDate::from_ymd_opt(2026, 12, 14).unwrap();
        assert_eq!(parse_fr_date("14/12/2026"), Some(today));
        assert_eq!(parse_fr_date("2026-12-14"), Some(today));
        assert_eq!(parse_fr_date("n/importe"), None);
        assert_eq!(vehicle_color("En circulation", Some(today), None, today), "orange");
        assert_eq!(vehicle_color("En circulation", Some(NaiveDate::from_ymd_opt(2026, 12, 1).unwrap()), None, today), "red");
        assert_eq!(vehicle_color("Immobilisé", None, None, today), "blue");
        assert_eq!(vehicle_color("Hors Service/Panne", None, None, today), "red");
        assert_eq!(vehicle_color("En circulation", Some(NaiveDate::from_ymd_opt(2027, 6, 1).unwrap()), Some(9000.0), today), "green");
        assert_eq!(vehicle_color("En circulation", None, Some(1000.0), today), "orange");
    }
    #[test]
    fn consumption_tco_lom_cnil() {
        let c = consumption_l100(Some(1000.0), Some(40.0), 1500.0, 35.0).unwrap();
        assert!((c - 7.0).abs() < 1e-9);
        assert!(consumption_l100(Some(1500.0), None, 1400.0, 10.0).is_none());
        assert_eq!(compute_tco(100.0, 200.0, 50.0, 1000.0), 1350.0);
        let today = NaiveDate::from_ymd_opt(2026, 12, 14).unwrap();
        assert!(is_obsolete(Some(NaiveDate::from_ymd_opt(2010, 1, 1).unwrap()), Some(10.0), 0.0, Some(10000.0), today));
        assert!(is_obsolete(None, Some(200_000.0), 0.0, None, today));
        assert!(!is_obsolete(Some(NaiveDate::from_ymd_opt(2024, 1, 1).unwrap()), Some(20_000.0), 500.0, Some(20000.0), today));
        let t = NaiveTime::from_hms_opt(3, 0, 0).unwrap();
        assert!(cnil_should_suppress(Some(true), Some("06:00"), Some("20:00"), t));
        assert!(cnil_should_suppress(Some(false), None, None, t));
        assert!(!cnil_should_suppress(Some(true), Some("06:00"), Some("20:00"), NaiveTime::from_hms_opt(10, 0, 0).unwrap()));
        assert!(!cnil_should_suppress(None, None, None, t));
    }
}
