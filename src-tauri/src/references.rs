//! V1.1.1 — references auto-generees immuables : `<PREFIXE><CODE><SEQUENCE>`.

use crate::models::{json_values, AppError, AppResult};
use serde::{Deserialize, Serialize};
use std::cmp::Ordering;

pub const DEFAULT_PREFIX: &str = "FLEET";
pub const DEFAULT_DIGITS: u32 = 4;

pub fn context_code(list_key: &str) -> Option<&'static str> {
    match list_key {
        "specs" => Some("SV"), "compteur" => Some("CV"), "entretiens" => Some("EV"),
        "fournisseurs" => Some("FR"), "echeances" => Some("CR"), "equipementsSec" => Some("ES"),
        "cartesCarb" => Some("CC"), "consommationsCarb" => Some("CO"), "relevesKm" => Some("KM"),
        "sinistres" => Some("SN"), "conflitsOutlook" => Some("CF"), "agents" => Some("AG"),
        _ => None,
    }
}
pub fn normalize_prefix(prefix: &str) -> String {
    let p: String = prefix.trim().to_uppercase().chars().filter(|c| c.is_ascii_alphanumeric()).collect();
    if p.is_empty() { DEFAULT_PREFIX.to_string() } else { p }
}
/// Préfixe le plus fréquent parmi les références existantes d'une liste (`<PREFIXE><CODE><SEQUENCE>`).
/// Permet aux installations antérieures à la 1.3.0, jamais configurées, de conserver leur préfixe.
pub fn infer_prefix(list_key: &str, existing: &[String]) -> Option<String> {
    let code = context_code(list_key)?;
    let mut counts: std::collections::BTreeMap<String, usize> = Default::default();
    for r in existing {
        let r = r.trim().to_uppercase();
        let head = r.trim_end_matches(|c: char| c.is_ascii_digit());
        if head.len() == r.len() { continue; }
        if let Some(prefix) = head.strip_suffix(code) {
            if !prefix.is_empty() && prefix.chars().all(|c| c.is_ascii_alphanumeric()) { *counts.entry(prefix.to_string()).or_default() += 1; }
        }
    }
    counts.into_iter().max_by_key(|(_, n)| *n).map(|(p, _)| p)
}
pub fn normalize_digits(digits: u32) -> u32 { match digits { 2..=5 => digits, _ => DEFAULT_DIGITS } }
pub fn max_sequence(prefix: &str, code: &str, existing: &[String]) -> u64 {
    let head = format!("{}{}", normalize_prefix(prefix), code.to_uppercase());
    let mut max: u64 = 0;
    for r in existing {
        if let Some(rest) = r.trim().to_uppercase().strip_prefix(&head) {
            let digits: String = rest.chars().take_while(|c| c.is_ascii_digit()).collect();
            if let Ok(n) = digits.parse::<u64>() { max = max.max(n); }
        }
    }
    max
}
pub fn generate_next_reference(prefix: &str, code: &str, digits: u32, existing: &[String]) -> String {
    let d = normalize_digits(digits) as usize;
    let seq = max_sequence(prefix, code, existing) + 1;
    format!("{}{}{:0width$}", normalize_prefix(prefix), code.to_uppercase(), seq, width = d)
}
pub fn ensure_unique(reference: &str, existing: &[String], except_ref: Option<&str>) -> AppResult<()> {
    let r = reference.trim().to_uppercase();
    if r.is_empty() { return Ok(()); }
    for e in existing {
        if Some(e.as_str()) == except_ref { continue; }
        if e.trim().to_uppercase() == r {
            return Err(AppError::Message("Référence déjà existante (unicité obligatoire)".into()));
        }
    }
    Ok(())
}
pub fn ensure_immutable(existing_ref: &str, incoming_ref: &str) -> AppResult<()> {
    let (a, b) = (existing_ref.trim().to_uppercase(), incoming_ref.trim().to_uppercase());
    if !a.is_empty() && !b.is_empty() && a != b {
        return Err(AppError::Message("Référence immuable : modification interdite".into()));
    }
    Ok(())
}
pub fn reference_of(value: &serde_json::Value, list_key: &str) -> String {
    let direct = value.get("reference").and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
    if !direct.is_empty() { return direct; }
    let alias = match list_key { "compteur" => "refId", "agents" => "referenceAgent", _ => "" };
    if alias.is_empty() { String::new() } else { value.get(alias).and_then(|v| v.as_str()).unwrap_or("").trim().to_string() }
}
pub fn set_reference(value: &mut serde_json::Value, list_key: &str, reference: &str) {
    if let Some(obj) = value.as_object_mut() {
        obj.insert("reference".into(), serde_json::Value::String(reference.into()));
        if list_key == "compteur" { obj.insert("refId".into(), serde_json::Value::String(reference.into())); }
        if list_key == "agents" { obj.insert("referenceAgent".into(), serde_json::Value::String(reference.into())); }
    }
}
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OrganizationConfig {
    #[serde(rename = "referencePrefix", default)] pub reference_prefix: String,
    #[serde(rename = "referenceDigits", default)] pub reference_digits: u32,
}
impl Default for OrganizationConfig {
    fn default() -> Self { Self { reference_prefix: DEFAULT_PREFIX.into(), reference_digits: DEFAULT_DIGITS } }
}
impl OrganizationConfig {
    pub fn normalized(&self) -> Self { Self { reference_prefix: normalize_prefix(&self.reference_prefix), reference_digits: normalize_digits(self.reference_digits) } }
    pub fn next_for(&self, list_key: &str, existing: &[String]) -> Option<String> {
        context_code(list_key).map(|c| generate_next_reference(&self.reference_prefix, c, self.reference_digits, existing))
    }
}
pub const ORG_CONFIG_ID: &str = "organization-config";
pub const APP_REFERENTIALS_ID: &str = "app-referentials";

pub const DEFAULT_SERVICES: &[&str] = &["Rando", "Chantier insertion", "OM", "Bâtiment Noël", "Bâtiment Hervé", "Jeunesse - RPE2", "Général", "Jeunesse - Tupac", "Jeunesse - Laurent"];
pub const DEFAULT_BUDGETS: &[&str] = &["Budget général", "Rando", "Chantier insertion", "OM", "Voirie", "RPE 2", "Jeunesse"];
pub const DEFAULT_TYPES_CARB: &[&str] = &["Essence", "Gasoil", "GNR", "GPL"];
pub const DEFAULT_TYPES_CONTROLE: &[&str] = &["CT", "Mines", "VGP", "Hayon", "Tachygraphe"];
pub const DEFAULT_STATUTS_DOSSIER: &[&str] = &["Ouvert", "En cours", "Clos"];
pub const DEFAULT_TYPES_CARTE_CARBURANT: &[&str] = &["Essence", "Gasoil", "GNR", "GPL"];
pub const DEFAULT_STATUTS_AGENT: &[&str] = &["Actif", "Absent", "Parti"];
pub const DEFAULT_CATEGORIES_UTILISATION_AGENT: &[&str] = &["Agent", "Élu", "Stagiaire", "Prestataire", "Saisonnier", "Autre"];

pub fn normalize_values(values: &[String]) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for raw in values {
        let v = raw.trim();
        if v.is_empty() { continue; }
        if !out.iter().any(|e| e.eq_ignore_ascii_case(v)) { out.push(v.to_owned()); }
    }
    out
}

pub fn values_from_json(value: &serde_json::Value) -> Vec<String> { json_values(value) }

pub fn natural_cmp(a: &str, b: &str) -> Ordering {
    let ac: Vec<char> = a.chars().collect();
    let bc: Vec<char> = b.chars().collect();
    let (mut i, mut j) = (0usize, 0usize);
    while i < ac.len() && j < bc.len() {
        if ac[i].is_ascii_digit() && bc[j].is_ascii_digit() {
            let (si, sj) = (i, j);
            while i < ac.len() && ac[i].is_ascii_digit() { i += 1; }
            while j < bc.len() && bc[j].is_ascii_digit() { j += 1; }
            let na: String = ac[si..i].iter().skip_while(|c| **c == '0').collect();
            let nb: String = bc[sj..j].iter().skip_while(|c| **c == '0').collect();
            match na.len().cmp(&nb.len()).then_with(|| na.cmp(&nb)) {
                Ordering::Equal => {}
                o => return o,
            }
        } else {
            let ca = ac[i].to_lowercase().next().unwrap_or(ac[i]);
            let cb = bc[j].to_lowercase().next().unwrap_or(bc[j]);
            match ca.cmp(&cb) {
                Ordering::Equal => { i += 1; j += 1; }
                o => return o,
            }
        }
    }
    ac.len().cmp(&bc.len())
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct AppReferentials {
    pub sites_rattachement: Vec<String>,
    pub parkings: Vec<String>,
    pub services: Vec<String>,
    pub budgets: Vec<String>,
    pub types_carburant: Vec<String>,
    pub types_controle: Vec<String>,
    pub statuts_dossier: Vec<String>,
    pub types_carte_carburant: Vec<String>,
    pub statuts_agent: Vec<String>,
    pub categories_utilisation_agent: Vec<String>,
}

impl Default for AppReferentials {
    fn default() -> Self {
        Self {
            sites_rattachement: Vec::new(),
            parkings: Vec::new(),
            services: DEFAULT_SERVICES.iter().map(|s| s.to_string()).collect(),
            budgets: DEFAULT_BUDGETS.iter().map(|s| s.to_string()).collect(),
            types_carburant: DEFAULT_TYPES_CARB.iter().map(|s| s.to_string()).collect(),
            types_controle: DEFAULT_TYPES_CONTROLE.iter().map(|s| s.to_string()).collect(),
            statuts_dossier: DEFAULT_STATUTS_DOSSIER.iter().map(|s| s.to_string()).collect(),
            types_carte_carburant: DEFAULT_TYPES_CARTE_CARBURANT.iter().map(|s| s.to_string()).collect(),
            statuts_agent: DEFAULT_STATUTS_AGENT.iter().map(|s| s.to_string()).collect(),
            categories_utilisation_agent: DEFAULT_CATEGORIES_UTILISATION_AGENT.iter().map(|s| s.to_string()).collect(),
        }
    }
}

impl AppReferentials {
    pub fn normalized(&self) -> Self {
        Self {
            sites_rattachement: normalize_values(&self.sites_rattachement),
            parkings: normalize_values(&self.parkings),
            services: normalize_values(&self.services),
            budgets: normalize_values(&self.budgets),
            types_carburant: normalize_values(&self.types_carburant),
            types_controle: normalize_values(&self.types_controle),
            statuts_dossier: normalize_values(&self.statuts_dossier),
            types_carte_carburant: normalize_values(&self.types_carte_carburant),
            statuts_agent: normalize_values(&self.statuts_agent),
            categories_utilisation_agent: normalize_values(&self.categories_utilisation_agent),
        }
    }

    pub fn merge(&mut self, other: &Self) {
        for v in &other.sites_rattachement { self.add("sitesRattachement", v); }
        for v in &other.parkings { self.add("parkings", v); }
        for v in &other.services { self.add("services", v); }
        for v in &other.budgets { self.add("budgets", v); }
        for v in &other.types_carburant { self.add("typesCarburant", v); }
        for v in &other.types_controle { self.add("typesControle", v); }
        for v in &other.statuts_dossier { self.add("statutsDossier", v); }
        for v in &other.types_carte_carburant { self.add("typesCarteCarburant", v); }
        for v in &other.statuts_agent { self.add("statutsAgent", v); }
        for v in &other.categories_utilisation_agent { self.add("categoriesUtilisationAgent", v); }
    }

    pub fn add(&mut self, key: &str, value: &str) {
        let target = match key {
            "sitesRattachement" => &mut self.sites_rattachement,
            "parkings" => &mut self.parkings,
            "services" => &mut self.services,
            "budgets" => &mut self.budgets,
            "typesCarburant" => &mut self.types_carburant,
            "typesControle" => &mut self.types_controle,
            "statutsDossier" => &mut self.statuts_dossier,
            "typesCarteCarburant" => &mut self.types_carte_carburant,
            "statutsAgent" => &mut self.statuts_agent,
            "categoriesUtilisationAgent" => &mut self.categories_utilisation_agent,
            _ => return,
        };
        if !target.iter().any(|e| e.eq_ignore_ascii_case(value.trim())) { target.push(value.trim().to_owned()); }
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    fn refs(v: &[&str]) -> Vec<String> { v.iter().map(|s| s.to_string()).collect() }
    #[test] fn generates_2_to_5_digits() {
        assert_eq!(generate_next_reference("FLEET", "SV", 2, &refs(&["FLEETSV07"])), "FLEETSV08");
        assert_eq!(generate_next_reference("FLEET", "SV", 3, &refs(&[])), "FLEETSV001");
        assert_eq!(generate_next_reference("FLEET", "CV", 4, &refs(&["FLEETCV0009", "FLEETSV0099"])), "FLEETCV0010");
        assert_eq!(generate_next_reference("FLEET", "EV", 5, &refs(&["FLEETSV99999"])), "FLEETEV00001");
    }
    #[test] fn fallback_and_normalization() {
        assert_eq!(max_sequence("fleet", "SV", &refs(&["OTHER"])), 0);
        assert_eq!(normalize_prefix("  ab-c "), "ABC"); assert_eq!(normalize_digits(9), 4);
    }
    #[test] fn unique_and_immutable() {
        assert!(ensure_unique("FLEETSV0001", &refs(&["fleetsv0001"]), None).is_err());
        assert!(ensure_unique("FLEETSV0001", &refs(&["FLEETSV0001"]), Some("FLEETSV0001")).is_ok());
        assert!(ensure_immutable("FLEETSV0001", "FLEETSV0002").is_err());
        assert!(ensure_immutable("FLEETSV0001", "FLEETSV0001").is_ok());
    }
    #[test] fn org_preview() {
        let cfg = OrganizationConfig::default().normalized();
        assert_eq!(cfg.next_for("specs", &[]).unwrap(), "FLEETSV0001");
        assert_eq!(cfg.next_for("compteur", &[]).unwrap(), "FLEETCV0001");
        assert_eq!(cfg.next_for("entretiens", &[]).unwrap(), "FLEETEV0001");
    }
    #[test] fn natural_reference_sort() {
        let mut refs = vec!["FLEETSV0038", "FLEETSV0002", "FLEETSV0001", "FLEETSV0010", "FLEETSV0009"];
        refs.sort_by(|a, b| natural_cmp(a, b));
        assert_eq!(refs, vec!["FLEETSV0001", "FLEETSV0002", "FLEETSV0009", "FLEETSV0010", "FLEETSV0038"]);
    }
    #[test] fn referentials_merge_and_keep_current_values() {
        let mut cfg = AppReferentials::default();
        cfg.add("services", "Service local");
        cfg.add("typesCarburant", "Diesel");
        cfg = cfg.normalized();
        assert!(cfg.services.contains(&"Service local".to_string()));
        assert!(cfg.services.contains(&"Rando".to_string()));
        assert!(cfg.types_carburant.contains(&"Diesel".to_string()));
        assert_eq!(cfg.types_carburant.iter().filter(|v| v.as_str() == "Essence").count(), 1);
        assert_eq!(values_from_json(&serde_json::json!(["Diesel", "Essence"])), vec!["Diesel", "Essence"]);
    }
}
