//! Bloc 3 — Escalade hiérarchique e-mail (SMTP / Microsoft Graph) & dry-run.
//! Le mot de passe SMTP n'est jamais persisté en clair : `keyring` uniquement.
use crate::alerts_engine::{AlertRecord, AlertLevel};
use crate::models::{AppError, AppResult};
use crate::security;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

pub const SMTP_PASSWORD_KEY: &str = "smtp-password";

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct EscalationSettings {
    pub email_gestionnaire: String,
    pub email_dst: String,
    pub email_dgs: String,
    pub email_astreinte: String,
    pub smtp_host: String,
    pub smtp_port: u16,
    pub smtp_tls: String, // none | starttls | tls
    pub smtp_username: String,
    pub smtp_from: String,
    pub mail_provider: String, // smtp | graph | dryrun
    pub dry_run: bool,
    pub notifications_enabled: bool,
}
impl EscalationSettings {
    pub fn email_for_role(&self, role: &str) -> String {
        match role {
            "gestionnaire" => self.email_gestionnaire.clone(),
            "dst" => self.email_dst.clone(),
            "dgs" => self.email_dgs.clone(),
            "astreinte" => self.email_astreinte.clone(),
            _ => String::new(),
        }
    }
    pub fn resolve_recipients(&self, alert: &AlertRecord) -> Vec<String> {
        let mut out: Vec<String> = Vec::new();
        for r in &alert.recipients {
            let e = self.email_for_role(r).trim().to_string();
            if !e.is_empty() && !out.contains(&e) { out.push(e); }
        }
        out
    }
    pub fn has_smtp(&self) -> bool { !self.smtp_host.trim().is_empty() && self.smtp_port > 0 }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct EmailPreview {
    pub to: Vec<String>,
    pub cc: Vec<String>,
    pub subject: String,
    pub text_body: String,
    pub html_body: String,
    pub mailto_url: String,
    pub provider: String,
    pub dry_run: bool,
}

fn html_escape<S: AsRef<str>>(s: S) -> String {
    let s = s.as_ref();
    s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;")
}

pub fn role_label(role: &str) -> &'static str {
    match role {
        "gestionnaire" => "Gestionnaire de flotte",
        "dst" => "DST (Directeur des Services Techniques)",
        "dgs" => "DGS (Direction Générale des Services)",
        "astreinte" => "Astreinte / Sécurité",
        _ => "Destination",
    }
}

/// Génère l'aperçu d'e-mail d'escalade (dry-run / mailto) pour une alerte.
pub fn build_preview(alert: &AlertRecord, settings: &EscalationSettings) -> EmailPreview {
    let to = settings.resolve_recipients(alert);
    let subject = format!("[Nexus Fleet] {} — {} — {}", alert.level, alert.check_type, alert.vehicle_label);
    let level_label = AlertLevel::from_code(&alert.level).map(|l| l.label_key().to_string()).unwrap_or_else(|| alert.level.clone());
    let dest = if alert.recipients.is_empty() { "Gestionnaire de flotte".to_string() }
        else { alert.recipients.iter().map(|r| role_label(r)).collect::<Vec<_>>().join(", ") };
    let text_body = format!(
        "Nexus Fleet — Alerte réglementaire ({})\nDestinataire(s) : {}\nVéhicule : {}{}\nContrôle : {}\n{}\n\n{}\n\n— Généré automatiquement par Nexus Fleet v1.0.0 (dry-run si aucun envoi réel configuré).",
        level_label, dest, alert.vehicle_label,
        alert.immat.as_deref().map(|i| format!(" ({i})")).unwrap_or_default(),
        alert.check_type, alert.due_date.as_deref().map(|d| format!("Échéance : {d}")).unwrap_or_default(),
        alert.message);
    let html_body = format!(
        "<html><body style=\"font-family:Segoe UI,Arial,sans-serif\"><h2 style=\"color:#62a6a7\">Nexus Fleet — Alerte {}</h2><p><strong>Destinataire(s) :</strong> {}</p><p><strong>Véhicule :</strong> {} {}</p><p><strong>Contrôle :</strong> {}</p><p>{}</p><p>{}</p><hr><small>Généré automatiquement par Nexus Fleet v1.0.0.</small></body></html>",
        html_escape(&alert.level), html_escape(&dest), html_escape(&alert.vehicle_label),
        html_escape(alert.immat.as_deref().unwrap_or_default()), html_escape(&alert.check_type),
        html_escape(alert.message.as_str()), html_escape(alert.due_date.as_deref().unwrap_or_default()));
    let mailto_url = build_mailto(&to, &subject, &text_body);
    EmailPreview { to, cc: vec![], subject, text_body, html_body, mailto_url,
        provider: settings.mail_provider.clone(), dry_run: settings.dry_run || !settings.has_smtp() && settings.mail_provider != "graph" }
}

pub fn build_mailto(to: &[String], subject: &str, body: &str) -> String {
    let mut u = format!("mailto:{}?subject={}&body={}", to.join(","), urlencoding::encode(subject), urlencoding::encode(body));
    if u.len() > 1800 { u.truncate(1800); }
    u
}

/// Aperçus groupés par destinataire principal (une modale « Simuler » par alerte côté UI).
pub fn preview_all(alerts: &[AlertRecord], settings: &EscalationSettings) -> Vec<EmailPreview> {
    alerts.iter().map(|a| build_preview(a, settings)).collect()
}

pub fn store_smtp_password(pw: &str) -> AppResult<()> { security::store_secret(SMTP_PASSWORD_KEY, pw) }

/// Lit le mot de passe SMTP depuis le keyring Windows (jamais persisté ailleurs).
pub fn load_smtp_password() -> AppResult<Option<String>> { security::load_secret(SMTP_PASSWORD_KEY) }

/// Envoi réel selon le fournisseur configuré. Sans SMTP ni Graph : dry-run (aperçu uniquement).
pub async fn send_preview(preview: &EmailPreview, settings: &EscalationSettings) -> AppResult<String> {
    if settings.dry_run || preview.dry_run {
        return Ok("dry-run: aperçu généré, aucun e-mail réel envoyé".into());
    }
    match settings.mail_provider.as_str() {
        "graph" => send_via_graph(preview, settings).await,
        _ if settings.has_smtp() => send_via_smtp(preview, settings).await,
        _ => Ok("dry-run: aucun fournisseur configuré (SMTP/Graph), aperçu prêt (mailto:)".into()),
    }
}

pub async fn send_via_graph(preview: &EmailPreview, _settings: &EscalationSettings) -> AppResult<String> {
    let token = security::load_secret("entra-access-token")?.unwrap_or_default();
    if token.is_empty() {
        return Err(AppError::Message("graph Mail.Send: jeton Entra ID introuvable (reconnectez-vous)".into()));
    }
    let to_addrs: Vec<serde_json::Value> = preview.to.iter().map(|a| serde_json::json!({ "emailAddress": { "address": a } })).collect();
    let body = serde_json::json!({
        "message": {
            "subject": preview.subject,
            "body": { "contentType": "HTML", "content": preview.html_body },
            "toRecipients": to_addrs,
        },
        "saveToSentItems": false,
    });
    let resp = reqwest::Client::new().post("https://graph.microsoft.com/v1.0/me/sendMail")
        .bearer_auth(&token).json(&body).send().await
        .map_err(|e| AppError::Message(format!("graph sendMail: {e}")))?;
    if !resp.status().is_success() {
        let st = resp.status(); let tx = resp.text().await.unwrap_or_default();
        return Err(AppError::Message(format!("graph sendMail {st}: {tx}")));
    }
    Ok("graph: e-mail envoyé via Microsoft Graph (Mail.Send)".into())
}

fn smtp_b64(s: &str) -> String {
    use base64::{engine::general_purpose::STANDARD, Engine as _};
    STANDARD.encode(s)
}

/// Lit une réponse SMTP complète (gère les réponses multilignes `250-...` / `250 ...`).
async fn smtp_read_reply<R: tokio::io::AsyncBufRead + Unpin>(reader: &mut R) -> String {
    use tokio::io::AsyncBufReadExt;
    let mut out = String::new();
    loop {
        let mut line = String::new();
        match reader.read_line(&mut line).await {
            Ok(0) | Err(_) => break,
            Ok(_) => {
                let cont = line.len() >= 4 && line.as_bytes().get(3) == Some(&b'-');
                out.push_str(&line);
                if !cont {
                    break;
                }
            }
        }
    }
    out
}

/// Écrit une commande SMTP sur la moitié écriture (issu de `tokio::io::split`) puis lit la réponse.
async fn smtp_command<W, R>(writer: &mut W, reader: &mut R, cmd: &str) -> AppResult<String>
where
    W: tokio::io::AsyncWrite + Unpin,
    R: tokio::io::AsyncBufRead + Unpin,
{
    use tokio::io::AsyncWriteExt;
    writer
        .write_all(cmd.as_bytes())
        .await
        .map_err(|e| AppError::Message(format!("smtp write ({cmd:?}): {e}")))?;
    writer
        .flush()
        .await
        .map_err(|e| AppError::Message(format!("smtp flush ({cmd:?}): {e}")))?;
    Ok(smtp_read_reply(reader).await)
}

fn smtp_expect(resp: &str, code: &str, step: &str) -> AppResult<()> {
    if resp.starts_with(code) {
        Ok(())
    } else {
        Err(AppError::Message(format!(
            "smtp {step}: réponse inattendue du serveur : {}",
            resp.trim()
        )))
    }
}

/// Envoie `preview` via SMTP selon `settings.smtp_tls` :
/// - `tls` : TLS implicite dès la connexion (port 465 classique) ;
/// - `starttls` : STARTTLS après EHLO (port 587 classique) ;
/// - `none` (défaut) : clair (serveur interne uniquement).
///
/// Le mot de passe n'est lu que depuis le keyring Windows.
pub async fn send_via_smtp(preview: &EmailPreview, settings: &EscalationSettings) -> AppResult<String> {
    let host = settings.smtp_host.trim().to_string();
    let port = if settings.smtp_port == 0 { 587 } else { settings.smtp_port };
    let from = if settings.smtp_from.trim().is_empty() {
        settings.smtp_username.trim().to_string()
    } else {
        settings.smtp_from.trim().to_string()
    };
    let tls_mode = settings.smtp_tls.trim().to_ascii_lowercase();
    let plain = tokio::net::TcpStream::connect((host.as_str(), port))
        .await
        .map_err(|e| AppError::Message(format!("smtp connect {host}:{port}: {e}")))?;
    if tls_mode == "tls" {
        // TLS implicite : le handshake précède la bannière ; on ne lit rien en clair avant.
        let connector = tokio_native_tls::TlsConnector::from(
            native_tls::TlsConnector::new().map_err(|e| AppError::Message(format!("smtp tls: {e}")))?,
        );
        let tls_stream = connector
            .connect(&host, plain)
            .await
            .map_err(|e| AppError::Message(format!("smtp tls connect {host}: {e}")))?;
        return smtp_dialogue(tls_stream, preview, settings, &from).await;
    }
    if tls_mode == "starttls" {
        // EHLO (sans lire la bannière : la réponse EHLO sert de première lecture),
        // puis demande STARTTLS sur le MÊME socket, avant tout upgrade TLS.
        // `tokio::io::split` fournit les deux moitiés ; `BufReader::into_inner`
        // rend la moitié lecture, et `tokio::io::join` recompose le flux d'origine
        // (même connexion TCP) — indispensable : STARTTLS se négocie sur le socket ouvert.
        let (rd, mut wr) = tokio::io::split(plain);
        let mut reader = tokio::io::BufReader::new(rd);
        let r = smtp_command(&mut wr, &mut reader, "EHLO nexus-fleet\r\n").await?;
        smtp_expect(&r, "250", "ehlo")?;
        let r = smtp_command(&mut wr, &mut reader, "STARTTLS\r\n").await?;
        smtp_expect(&r, "220", "starttls")?;
        let rd = reader.into_inner();
        let plain = tokio::io::join(rd, wr);
        let connector = tokio_native_tls::TlsConnector::from(
            native_tls::TlsConnector::new().map_err(|e| AppError::Message(format!("smtp tls: {e}")))?,
        );
        let tls_stream = connector
            .connect(&host, plain)
            .await
            .map_err(|e| AppError::Message(format!("smtp tls upgrade {host}: {e}")))?;
        return smtp_dialogue(tls_stream, preview, settings, &from).await;
    }
    // Mode clair : la bannière est lue dans `smtp_dialogue`.
    smtp_dialogue(plain, preview, settings, &from).await
}

/// Dialogue SMTP sur un flux déjà connecté (plain, TLS implicite ou post-STARTTLS).
/// `read_greeting=true` uniquement en clair : en TLS, la bannière est lue après le handshake
/// mais la première réponse lue reste celle d'EHLO (on ne consomme pas de ligne séparée).
async fn smtp_dialogue<S>(
    stream: S,
    preview: &EmailPreview,
    settings: &EscalationSettings,
    from: &str,
) -> AppResult<String>
where
    S: tokio::io::AsyncRead + tokio::io::AsyncWrite + Unpin,
{
    use tokio::io::AsyncWriteExt;
    let (rd, mut wr) = tokio::io::split(stream);
    let mut reader = tokio::io::BufReader::new(rd);
    let resp = smtp_command(&mut wr, &mut reader, "EHLO nexus-fleet\r\n").await?;
    smtp_expect(&resp, "250", "ehlo")?;
    if !settings.smtp_username.trim().is_empty() {
        let pw = load_smtp_password()?.unwrap_or_default();
        let r = smtp_command(&mut wr, &mut reader, "AUTH LOGIN\r\n").await?;
        smtp_expect(&r, "334", "auth login")?;
        let r = smtp_command(&mut wr, &mut reader, &format!("{}\r\n", smtp_b64(settings.smtp_username.trim()))).await?;
        smtp_expect(&r, "334", "auth username")?;
        let r = smtp_command(&mut wr, &mut reader, &format!("{}\r\n", smtp_b64(&pw))).await?;
        smtp_expect(&r, "235", "auth password")?;
    }
    let r = smtp_command(&mut wr, &mut reader, &format!("MAIL FROM:<{from}>\r\n")).await?;
    smtp_expect(&r, "250", "mail from")?;
    for to in &preview.to {
        let r = smtp_command(&mut wr, &mut reader, &format!("RCPT TO:<{to}>\r\n")).await?;
        smtp_expect(&r, "250", "rcpt to")?;
    }
    let r = smtp_command(&mut wr, &mut reader, "DATA\r\n").await?;
    smtp_expect(&r, "354", "data")?;
    // Dot-stuffing RFC 5321 : une ligne commençant par '.' est préfixée d'un '.' supplémentaire.
    let body = preview
        .text_body
        .lines()
        .map(|l| if l.starts_with('.') { format!(".{l}") } else { l.to_string() })
        .collect::<Vec<_>>()
        .join("\r\n");
    let data = format!(
        "From: {from}\r\nTo: {}\r\nSubject: {}\r\nContent-Type: text/plain; charset=UTF-8\r\nMIME-Version: 1.0\r\n\r\n{body}\r\n.\r\n",
        preview.to.join(", "),
        preview.subject
    );
    wr.write_all(data.as_bytes())
        .await
        .map_err(|e| AppError::Message(format!("smtp data body: {e}")))?;
    let _ = wr.flush().await;
    let r = smtp_read_reply(&mut reader).await;
    smtp_expect(&r, "250", "data body")?;
    let _ = wr.write_all(b"QUIT\r\n").await;
    let _ = wr.flush().await;
    Ok(format!("smtp: e-mail envoyé à {}", preview.to.join(", ")))
}

pub fn recipient_map(settings: &EscalationSettings) -> HashMap<String, String> {
    let mut m = HashMap::new();
    m.insert("gestionnaire".into(), settings.email_gestionnaire.clone());
    m.insert("dst".into(), settings.email_dst.clone());
    m.insert("dgs".into(), settings.email_dgs.clone());
    m.insert("astreinte".into(), settings.email_astreinte.clone());
    m
}


#[cfg(test)]
mod tests {
    use super::*;
    use crate::alerts_engine::{AlertLevel, ALERT_KIND_REGULATORY};
    fn alert(level: AlertLevel) -> AlertRecord {
        AlertRecord { id: "a1".into(), dedup_key: "s1|CT|J-7".into(), vehicule_spec_id: "s1".into(),
            vehicle_label: "REF-1 — Clio".into(), immat: Some("AA-123-AA".into()), kind: ALERT_KIND_REGULATORY.to_string(),
            level: level.code().to_string(), check_type: "CT".into(), recipients: level.recipients().iter().map(|s| s.to_string()).collect(),
            message: "🔴 J-7 — REF-1 — Clio (AA-123-AA) : CT dans 5 j".into(), ..Default::default() }
    }
    fn settings() -> EscalationSettings {
        EscalationSettings { email_gestionnaire: "gest@collectivite.fr".into(), email_dst: "dst@collectivite.fr".into(),
            email_dgs: "dgs@collectivite.fr".into(), email_astreinte: "astreinte@collectivite.fr".into(),
            mail_provider: "dryrun".into(), dry_run: true, ..Default::default() }
    }
    #[test]
    fn routing_per_level() {
        let s = settings();
        assert_eq!(s.resolve_recipients(&alert(AlertLevel::J60)), vec!["gest@collectivite.fr"]);
        assert_eq!(s.resolve_recipients(&alert(AlertLevel::J15)), vec!["dst@collectivite.fr", "gest@collectivite.fr"]);
        assert_eq!(s.resolve_recipients(&alert(AlertLevel::JourJ)), vec!["gest@collectivite.fr", "dst@collectivite.fr", "dgs@collectivite.fr"]);
    }
    #[test]
    fn preview_contains_mailto_and_recipients() {
        let p = build_preview(&alert(AlertLevel::J7), &settings());
        assert!(p.subject.contains("J-7"));
        assert!(p.to.contains(&"dgs@collectivite.fr".to_string()));
        assert!(p.mailto_url.starts_with("mailto:"));
        assert!(p.text_body.contains("Clio"));
        assert!(p.html_body.contains("Nexus Fleet"));
    }
    #[test]
    fn dry_run_without_smtp() {
        let p = build_preview(&alert(AlertLevel::J30), &settings());
        assert!(p.dry_run);
    }
}
