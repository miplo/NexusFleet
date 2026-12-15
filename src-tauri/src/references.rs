//! V1.1.1 — references auto-generees immuables : `<PREFIXE><CODE><SEQUENCE>`.

use crate::models::{AppError, AppResult};
use serde::{Deserialize, Serialize};

pub const DEFAULT_PREFIX: &str = "HTCPT";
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
#[cfg(test)]
mod tests {
    use super::*;
    fn refs(v: &[&str]) -> Vec<String> { v.iter().map(|s| s.to_string()).collect() }
    #[test] fn generates_2_to_5_digits() {
        assert_eq!(generate_next_reference("HTCPT", "SV", 2, &refs(&["HTCPTSV07"])), "HTCPTSV08");
        assert_eq!(generate_next_reference("HTCPT", "SV", 3, &refs(&[])), "HTCPTSV001");
        assert_eq!(generate_next_reference("HTCPT", "CV", 4, &refs(&["HTCPTCV0009", "HTCPTSV0099"])), "HTCPTCV0010");
        assert_eq!(generate_next_reference("HTCPT", "EV", 5, &refs(&["HTCPTSV99999"])), "HTCPTEV00001");
    }
    #[test] fn fallback_and_normalization() {
        assert_eq!(max_sequence("htcpt", "SV", &refs(&["OTHER"])), 0);
        assert_eq!(normalize_prefix("  ab-c "), "ABC"); assert_eq!(normalize_digits(9), 4);
    }
    #[test] fn unique_and_immutable() {
        assert!(ensure_unique("HTCPTSV0001", &refs(&["htcptsv0001"]), None).is_err());
        assert!(ensure_unique("HTCPTSV0001", &refs(&["HTCPTSV0001"]), Some("HTCPTSV0001")).is_ok());
        assert!(ensure_immutable("HTCPTSV0001", "HTCPTSV0002").is_err());
        assert!(ensure_immutable("HTCPTSV0001", "HTCPTSV0001").is_ok());
    }
    #[test] fn org_preview() {
        let cfg = OrganizationConfig::default().normalized();
        assert_eq!(cfg.next_for("specs", &[]).unwrap(), "HTCPTSV0001");
        assert_eq!(cfg.next_for("compteur", &[]).unwrap(), "HTCPTCV0001");
        assert_eq!(cfg.next_for("entretiens", &[]).unwrap(), "HTCPTEV0001");
    }
}
