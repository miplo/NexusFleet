//! Bloc 3 â€” Commandes Tauri : cycle d'alertes, acquittement, rÃ©glages d'escalade,
//! envoi/test e-mail, simulation OBD anti-vol et journal CNIL.
use crate::alerts_engine::{self, AlertRecord};
use crate::models::{AppError, AppResult, CompteurVehicule, EcheanceControle, EntretienVehicule, EquipementSecVehicule, ReleveKm, SpecsVehicule, TelemetryObdRecord};
use crate::notifier::{self, EscalationSettings};
use crate::obd_security;
use crate::store::{now_iso, FleetDataStore};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;

pub const KEY_ALERTS: &str = "alertHistory";
pub const KEY_CNIL: &str = "cnilAuditLog";
pub const KEY_SETTINGS: &str = "appSettings";
pub const KEY_SPECS: &str = "specs";
pub const KEY_COMPTEUR: &str = "compteur";
pub const KEY_ECHEANCES: &str = "echeances";
pub const KEY_RELEVES: &str = "relevesKm";
pub const KEY_ENTRETIENS: &str = "entretiens";
pub const KEY_EQUIP: &str = "equipementsSec";
pub const KEY_TELEMETRY: &str = "telemetrieObd";

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct CycleResult {
    pub generated: usize,
    pub sent: usize,
    pub dry_run: bool,
    pub notifications: Vec<serde_json::Value>,
    pub alerts: Vec<AlertRecord>,
    pub cnil_entries: usize,
}

fn decode_list<T: serde::de::DeserializeOwned>(values: Vec<serde_json::Value>) -> Vec<T> {
    values.into_iter().filter_map(|v| crate::store::from_json_tolerant(v).ok()).collect()
}

pub const ESCALATION_SETTINGS_ID: &str = "escalation-settings";

async fn load_settings(store: &dyn FleetDataStore) -> EscalationSettings {
    match store.bloc3_list(KEY_SETTINGS).await {
        Ok(rows) if !rows.is_empty() => {
            // Recherche par id : appSettings est multi-documents depuis V1.1.1
            // (organization-config coexiste) ; repli rows[0] pour les anciens documents.
            let mut rows = rows;
            let row = rows.iter().position(|r| r.get("id").and_then(|v| v.as_str()) == Some(ESCALATION_SETTINGS_ID))
                .map(|i| rows.swap_remove(i))
                .or_else(|| rows.into_iter().next());
            row.and_then(|r| crate::store::from_json_tolerant(r).ok())
                .unwrap_or_else(|| EscalationSettings { smtp_port: 587, mail_provider: "dryrun".into(), dry_run: true, notifications_enabled: true, ..Default::default() })
        }
        _ => EscalationSettings { smtp_port: 587, mail_provider: "dryrun".into(), dry_run: true, notifications_enabled: true, ..Default::default() },
    }
}

async fn persist_alert(store: &dyn FleetDataStore, a: &AlertRecord) -> AppResult<()> {
    let v = serde_json::to_value(a).map_err(|e| AppError::Message(e.to_string()))?;
    store.bloc3_upsert(KEY_ALERTS, v).await?;
    Ok(())
}

async fn persist_cnil(store: &dyn FleetDataStore, e: &obd_security::CnilAuditEntry) -> AppResult<()> {
    let v = serde_json::to_value(e).map_err(|er| AppError::Message(er.to_string()))?;
    store.bloc3_upsert(KEY_CNIL, v).await?;
    Ok(())
}

pub async fn list_alerts_cmd(store: &dyn FleetDataStore) -> AppResult<Vec<AlertRecord>> {
    let rows = store.bloc3_list(KEY_ALERTS).await?;
    let mut out: Vec<AlertRecord> = decode_list(rows);
    out.sort_by(|a, b| alerts_engine::level_rank(&b.level).cmp(&alerts_engine::level_rank(&a.level))
        .then_with(|| a.generated_at.cmp(&b.generated_at)));
    Ok(out)
}

pub async fn list_cnil_cmd(store: &dyn FleetDataStore) -> AppResult<Vec<obd_security::CnilAuditEntry>> {
    let rows = store.bloc3_list(KEY_CNIL).await?;
    let mut out: Vec<obd_security::CnilAuditEntry> = decode_list(rows);
    out.sort_by(|a, b| b.at.cmp(&a.at));
    Ok(out)
}

pub async fn get_settings_cmd(store: &dyn FleetDataStore) -> AppResult<EscalationSettings> {
    Ok(load_settings(store).await)
}

pub async fn save_settings_cmd(store: &dyn FleetDataStore, settings: EscalationSettings, smtp_password: Option<String>) -> AppResult<EscalationSettings> {
    if let Some(pw) = smtp_password.as_deref() {
        if !pw.is_empty() { notifier::store_smtp_password(pw)?; }
    }
    let mut v = serde_json::to_value(&settings).map_err(|e| AppError::Message(e.to_string()))?;
    if v.get("id").map(|x| x.as_str().unwrap_or("").is_empty()).unwrap_or(true) {
        v["id"] = serde_json::Value::String(ESCALATION_SETTINGS_ID.into());
    }
    store.bloc3_upsert(KEY_SETTINGS, v).await?;
    Ok(settings)
}

/// Cycle complet : Ã©value le parc, dÃ©duplique, persiste, notifie (dry-run sinon envoi rÃ©el).
pub async fn run_cycle_cmd(store: &dyn FleetDataStore) -> AppResult<CycleResult> {
    let today = Utc::now().date_naive();
    let generated_at = now_iso();
    let settings = load_settings(store).await;
    let specs: Vec<SpecsVehicule> = decode_list(store.fleet_list(KEY_SPECS).await?);
    let compteurs: Vec<CompteurVehicule> = decode_list(store.fleet_list(KEY_COMPTEUR).await.unwrap_or_default());
    let echeances: Vec<EcheanceControle> = decode_list(store.fleet_list(KEY_ECHEANCES).await.unwrap_or_default());
    let releves: Vec<ReleveKm> = decode_list(store.fleet_list(KEY_RELEVES).await.unwrap_or_default());
    let entretiens: Vec<EntretienVehicule> = decode_list(store.fleet_list(KEY_ENTRETIENS).await.unwrap_or_default());
    let equip: Vec<EquipementSecVehicule> = decode_list(store.fleet_list(KEY_EQUIP).await.unwrap_or_default());
    let telemetry: Vec<TelemetryObdRecord> = decode_list(store.fleet_list(KEY_TELEMETRY).await.unwrap_or_default());
    let history = list_alerts_cmd(store).await?;
    let existing: HashSet<String> = history.iter().map(|a| a.dedup_key.clone()).collect();
    let mut candidates = alerts_engine::evaluate_fleet(&specs, &compteurs, &echeances, &releves, &entretiens, &equip, today, &generated_at);
    let mut cnil_new: Vec<obd_security::CnilAuditEntry> = Vec::new();
    for spec in &specs {
        if spec.statut.as_str() == "Vendu" { continue; }
        let (mut alerts, audit) = obd_security::analyze_vehicle(spec, &telemetry, &entretiens, &generated_at);
        for a in alerts.iter_mut() {
            if a.service.is_none() {
                a.service = compteurs.iter()
                    .find(|c| c.vehicule_spec_id.as_deref() == Some(spec.id.as_str()))
                    .map(|c| c.service.as_str().to_string());
            }
        }
        candidates.extend(alerts);
        cnil_new.extend(audit);
    }
    let fresh = alerts_engine::dedup_new(candidates, &existing);
    let mut sent = 0usize;
    let mut notifications: Vec<serde_json::Value> = Vec::new();
    for a in &fresh {
        persist_alert(store, a).await?;
        let preview = notifier::build_preview(a, &settings);
        if notifier::send_preview(&preview, &settings).await.is_ok() { sent += 1; }
        if settings.notifications_enabled {
            notifications.push(serde_json::json!({
                "id": a.id, "title": a.vehicle_label, "body": a.message,
                "level": a.level, "kind": a.kind,
                "critical": alerts_engine::AlertLevel::from_code(&a.level).map(|l| l.is_critical()).unwrap_or(false) || a.kind == alerts_engine::ALERT_KIND_OBD,
            }));
        }
    }
    for e in &cnil_new { let _ = persist_cnil(store, e).await; }
    let all = list_alerts_cmd(store).await?;
    Ok(CycleResult { generated: fresh.len(), sent, dry_run: settings.dry_run, notifications, alerts: all, cnil_entries: cnil_new.len() })
}

pub async fn acknowledge_cmd(store: &dyn FleetDataStore, alert_id: String, actor: String, justification: Option<String>) -> AppResult<AlertRecord> {
    let mut history = list_alerts_cmd(store).await?;
    let idx = history.iter().position(|a| a.id == alert_id)
        .ok_or_else(|| AppError::Message(format!("alerte introuvable : {alert_id}")))?;
    {
        let a = &mut history[idx];
        a.status = "acknowledged".into();
        a.acknowledged_at = Some(now_iso());
        a.acknowledged_by = Some(actor.clone());
        if let Some(j) = justification.clone().filter(|s| !s.trim().is_empty()) { a.justification = Some(j); }
    }
    let updated = history[idx].clone();
    persist_alert(store, &updated).await?;
    Ok(updated)
}


pub async fn test_email_cmd(store: &dyn FleetDataStore) -> AppResult<String> {
    let settings = load_settings(store).await;
    if settings.dry_run || settings.mail_provider == "dryrun" || (!settings.has_smtp() && settings.mail_provider != "graph") {
        return Ok("dry-run: aucun envoi rÃ©el (SMTP/Graph non configurÃ©) â€” utilisez Â« Simuler / PrÃ©visualiser Â»".into());
    }
    let probe = AlertRecord { id: "test".into(), level: "J-30".into(), check_type: "Test e-mail".into(),
        vehicle_label: "Nexus Fleet (test)".into(), recipients: vec!["gestionnaire".into()],
        message: "Ceci est un e-mail de test Nexus Fleet v1.0.0.".into(), kind: alerts_engine::ALERT_KIND_REGULATORY.to_string(), ..Default::default() };
    let preview = notifier::build_preview(&probe, &settings);
    notifier::send_preview(&preview, &settings).await
}

pub async fn preview_emails_cmd(store: &dyn FleetDataStore) -> AppResult<Vec<notifier::EmailPreview>> {
    let settings = load_settings(store).await;
    let alerts = list_alerts_cmd(store).await?;
    Ok(notifier::preview_all(&alerts, &settings))
}

/// Simulation OBD de bout en bout : persiste un enregistrement synthÃ©tique puis rejoue l'analyse.
pub async fn simulate_obd_cmd(store: &dyn FleetDataStore, vehicule_spec_id: String, event_type: String, at: String) -> AppResult<Vec<AlertRecord>> {
    let specs: Vec<SpecsVehicule> = decode_list(store.fleet_list(KEY_SPECS).await?);
    let spec = specs.iter().find(|s| s.id == vehicule_spec_id)
        .ok_or_else(|| AppError::Message(format!("vÃ©hicule introuvable : {vehicule_spec_id}")))?.clone();
    let rec = TelemetryObdRecord { id: uuid::Uuid::new_v4().to_string(), vehicule_spec_id: Some(spec.id.clone()),
        obd_device_id: spec.obd_device_id.clone(), recorded_at: Some(at.clone()),
        latitude: Some(48.8566), longitude: Some(2.3522),
        speed_kmh: Some(if event_type.contains("mouvement") { 35.0 } else { 0.0 }),
        event_type: Some(event_type.clone()), ..Default::default() };
    let v = serde_json::to_value(&rec).map_err(|e| AppError::Message(e.to_string()))?;
    store.fleet_upsert(KEY_TELEMETRY, v).await?;
    let entretiens: Vec<EntretienVehicule> = decode_list(store.fleet_list(KEY_ENTRETIENS).await.unwrap_or_default());
    let (alerts, audit) = obd_security::analyze_vehicle(&spec, &[rec], &entretiens, &now_iso());
    let history = list_alerts_cmd(store).await?;
    let existing: HashSet<String> = history.iter().map(|a| a.dedup_key.clone()).collect();
    let fresh = obd_security::dedup_obd(alerts, &existing);
    for a in &fresh { persist_alert(store, a).await?; }
    for e in &audit { let _ = persist_cnil(store, e).await; }
    if event_type.contains("mouvement") || event_type.contains("debranchement") {
        let entry = obd_security::gps_exception_entry(&spec, "simulation", &format!("Simulation OBD : {event_type}"), &now_iso());
        let _ = persist_cnil(store, &entry).await;
    }
    Ok(fresh)
}

pub async fn gps_exception_cmd(store: &dyn FleetDataStore, vehicule_spec_id: String, actor: String, reason: String) -> AppResult<obd_security::CnilAuditEntry> {
    let specs: Vec<SpecsVehicule> = decode_list(store.fleet_list(KEY_SPECS).await?);
    let spec = specs.iter().find(|s| s.id == vehicule_spec_id)
        .ok_or_else(|| AppError::Message(format!("vÃ©hicule introuvable : {vehicule_spec_id}")))?;
    let entry = obd_security::gps_exception_entry(spec, &actor, &reason, &now_iso());
    persist_cnil(store, &entry).await?;
    Ok(entry)
}

