use crate::entra;
use crate::models::{AppError, AppResult, AuthSession, ConnectionProfile, FLEET_LISTS, User};
use crate::security;
use crate::store::{BoxFuture, FleetDataStore};
use std::collections::HashMap;
use std::sync::Mutex;

fn norm_title(s: &str) -> String { s.trim().to_uppercase() }
fn list_title_for_key(key: &str) -> Option<&'static str> { FLEET_LISTS.iter().find(|(k, _)| *k == key).map(|(_, t)| *t) }
// Correspondance souple : le titre SharePoint existant peut porter un suffixe
// (ex. l'ancien suffixe de 3 lettres) ou non — on compare le préfixe de base
// normalisé, sans aucune référence codée en dur à ce suffixe.
fn matches_base_title(display: &str, base: &str) -> bool {
    let d = norm_title(display);
    let b = norm_title(base);
    d == b || d.starts_with(&b)
}
fn legacy_stem(display: &str) -> String {
    // Retire un éventuel suffixe final de 3 lettres (ancienne dénomination)
    // pour retrouver le titre de base, quel que soit son contenu.
    let d = display.trim();
    let words: Vec<&str> = d.split_whitespace().collect();
    if words.len() > 1 {
        if let Some(last) = words.last() {
            if last.chars().count() == 3 && last.chars().all(|c| c.is_alphabetic()) {
                return words[..words.len() - 1].join(" ");
            }
        }
    }
    d.to_string()
}
fn cache_find(cache: &HashMap<String, Vec<serde_json::Value>>, key: &str) -> Option<Vec<serde_json::Value>> { cache.get(key).cloned() }

pub struct GraphListsStore {
    profile: ConnectionProfile,
    cache: Mutex<HashMap<String, Vec<serde_json::Value>>>,
    list_ids: Mutex<HashMap<String, String>>,
    columns: Mutex<HashMap<String, HashMap<String, String>>>,
}
impl GraphListsStore {
    pub fn new(profile: ConnectionProfile) -> Self { Self { profile, cache: Mutex::new(HashMap::new()), list_ids: Mutex::new(HashMap::new()), columns: Mutex::new(HashMap::new()) } }
    async fn token(&self) -> AppResult<String> {
        if let Ok(Some(t)) = security::load_secret("entra-access-token") { if !t.is_empty() { return Ok(t); } }
        entra::refresh_access_token(&self.profile).await
    }
    async fn site_id(&self, token: &str) -> AppResult<String> {
        let site_url = self.profile.site_url.as_deref().unwrap_or("").trim().trim_end_matches('/');
        if site_url.is_empty() { return Err(AppError::Message("site SharePoint manquant (profil Entra)".into())); }
        let url_path = site_url.strip_prefix("https://").unwrap_or(site_url);
        let url = format!("https://graph.microsoft.com/v1.0/sites/{}", urlencoding::encode(url_path));
        let resp = reqwest::Client::new().get(&url).bearer_auth(token).send().await.map_err(|e| AppError::Message(format!("graph site http: {e}")))?;
        if !resp.status().is_success() { return Err(AppError::Message(format!("graph site {}: {}", resp.status(), resp.text().await.unwrap_or_default()))); }
        let body: serde_json::Value = resp.json().await.map_err(|e| AppError::Message(format!("graph site json: {e}")))?;
        Ok(body["id"].as_str().unwrap_or_default().to_owned())
    }
    async fn discover(&self, token: &str) -> AppResult<()> {
        if !self.list_ids.lock().map_err(|_| AppError::Message("lock".into()))?.is_empty() { return Ok(()); }
        let sid = self.site_id(token).await?;
        let url = format!("https://graph.microsoft.com/v1.0/sites/{}/lists?$top=999", urlencoding::encode(&sid));
        let resp = reqwest::Client::new().get(&url).bearer_auth(token).send().await.map_err(|e| AppError::Message(format!("graph lists http: {e}")))?;
        if !resp.status().is_success() { return Err(AppError::Message(format!("graph lists {}: {}", resp.status(), resp.text().await.unwrap_or_default()))); }
        let body: serde_json::Value = resp.json().await.map_err(|e| AppError::Message(format!("graph lists json: {e}")))?;
        let mut map = HashMap::new();
        if let Some(arr) = body["value"].as_array() {
            for item in arr {
                if let (Some(id), Some(name)) = (item["id"].as_str(), item["displayName"].as_str().or_else(|| item["name"].as_str())) {
                    for (key, title) in FLEET_LISTS { if matches_base_title(name, title) || matches_base_title(&legacy_stem(name), title) { map.insert(key.to_string(), id.to_string()); } }
                    if norm_title(name) == "COMPTEUR AGENTS" { map.entry("agents".to_string()).or_insert_with(|| id.to_string()); }
                    if norm_title(name) == "PRESTATAIRES" { map.entry("fournisseurs".to_string()).or_insert_with(|| id.to_string()); }
                    if norm_title(name) == "SPECS VÉHICULES" { map.entry("specs".to_string()).or_insert_with(|| id.to_string()); }
                }
            }
        }
        *self.list_ids.lock().map_err(|_| AppError::Message("lock".into()))? = map;
        Ok(())
    }
    async fn load_columns(&self, token: &str, key: &str, list_id: &str) -> AppResult<HashMap<String, String>> {
        if let Some(c) = self.columns.lock().map_err(|_| AppError::Message("lock".into()))?.get(key) { return Ok(c.clone()); }
        let url = format!("https://graph.microsoft.com/v1.0/sites/{}/lists/{}/columns?$top=999", urlencoding::encode("x"), urlencoding::encode(list_id));
        let _ = url;
        let sid = self.site_id(token).await?;
        let url = format!("https://graph.microsoft.com/v1.0/sites/{}/lists/{}/columns?$top=999", urlencoding::encode(&sid), urlencoding::encode(list_id));
        let resp = reqwest::Client::new().get(&url).bearer_auth(token).send().await.map_err(|e| AppError::Message(format!("graph columns http: {e}")))?;
        if !resp.status().is_success() { return Err(AppError::Message(format!("graph columns {}: {}", resp.status(), resp.text().await.unwrap_or_default()))); }
        let body: serde_json::Value = resp.json().await.map_err(|e| AppError::Message(format!("graph columns json: {e}")))?;
        let mut map = HashMap::new();
        if let Some(arr) = body["value"].as_array() {
            for c in arr {
                if let (Some(display), Some(internal)) = (c["displayName"].as_str(), c["name"].as_str()) { map.insert(display.to_string(), internal.to_string()); }
            }
        }
        self.columns.lock().map_err(|_| AppError::Message("lock".into()))?.insert(key.to_string(), map.clone());
        Ok(map)
    }
    async fn fetch_items(&self, token: &str, list_id: &str) -> AppResult<Vec<serde_json::Value>> {
        let sid = self.site_id(token).await?;
        let mut url = format!("https://graph.microsoft.com/v1.0/sites/{}/lists/{}/items?$expand=fields&$top=100", urlencoding::encode(&sid), urlencoding::encode(list_id));
        let mut out = Vec::new();
        loop {
            let resp = reqwest::Client::new().get(&url).bearer_auth(token).send().await.map_err(|e| AppError::Message(format!("graph items http: {e}")))?;
            if !resp.status().is_success() { return Err(AppError::Message(format!("graph items {}: {}", resp.status(), resp.text().await.unwrap_or_default()))); }
            let body: serde_json::Value = resp.json().await.map_err(|e| AppError::Message(format!("graph items json: {e}")))?;
            if let Some(arr) = body["value"].as_array() { for it in arr { out.push(it.clone()); } }
            if let Some(next) = body["@odata.nextLink"].as_str() { url = next.to_string(); } else { break; }
        }
        Ok(out)
    }
    fn map_fields(&self, key: &str, items: &[serde_json::Value]) -> Vec<serde_json::Value> {
        let cols = self.columns.lock().map(|g| g.get(key).cloned()).ok().flatten().unwrap_or_default();
        items.iter().map(|it| {
            let fields = &it["fields"];
            let mut obj = serde_json::Map::new();
            obj.insert("id".to_string(), serde_json::Value::String(it["id"].as_str().unwrap_or_default().to_string()));
            if let Some(et) = it.get("eTag").and_then(|v| v.as_str()).or_else(|| it.get("@odata.etag").and_then(|v| v.as_str())) { obj.insert("etag".to_string(), serde_json::Value::String(et.to_string())); }
            if let Some(fobj) = fields.as_object() {
                for (internal, value) in fobj {
                    if internal.starts_with("_") || internal == "id" || internal == "Title" { continue; }
                    let camel_key = self.camel_for(key, internal, &cols);
                    let mapped = match value {
                        serde_json::Value::Object(o) if o.contains_key("LookupId") => o.get("LookupValue").cloned().unwrap_or(serde_json::Value::Null),
                        other => other.clone(),
                    };
                    obj.insert(camel_key, mapped);
                }
                if let Some(t) = fields.get("Title") { obj.entry("titre".to_string()).or_insert_with(|| t.clone()); }
            }
            serde_json::Value::Object(obj)
        }).collect()
    }
    fn camel_for(&self, _key: &str, internal: &str, cols: &HashMap<String, String>) -> String {
        let _ = cols;
        let known: &[(&str, &str)] = &[("Ref_x0020ID","refId"),("Reference","reference"),("VehiculeSpecId","vehiculeSpecId"),("SiteRattachement","siteRattachement"),("PhotoUrl","photoUrl"),("RefVehiculeCompteurId","refVehiculeCompteurId"),("MiseEnCirc","miseEnCirc"),("DimensionsPneus","dimensionsPneus"),("NumSerie","numSerie"),("CodeCertifImmat","codeCertifImmat"),("ValeurHT","valeurHt"),("DateAcquisition","dateAcquisition"),("ModeAcquisition","modeAcquisition"),("AgendaOutlook","agendaOutlook"),("PeriodRevKm","periodRevKm"),("PeriodRevMois","periodRevMois"),("DateInterv","dateInterv"),("PrestataireId","prestataireId"),("DateRestit","dateRestit"),("MontantDevisHT","montantDevisHt"),("CoutReelTTC","coutReelTtc"),("TypeIntervention","typeIntervention"),("TypeControle","typeControle"),("DateCont","dateCont"),("DateEnt","dateEnt"),("DatePoll","datePoll"),("Kilometrage","kilometrage"),("AgentId","agentId"),("VehiculeCompteurId","vehiculeCompteurId"),("TypeCarteCarb","typeCarteCarb"),("RefCarteCarb","refCarteCarb"),("NomFourn","nomFourn"),("RefCarte","refCarte"),("DateValidite","dateValidite"),("TypesCarb","typesCarb"),("ConducteurAgentId","conducteurAgentId"),("StatutDossier","statutDossier"),("DateControle","dateControle"),("ControleurAgentId","controleurAgentId"),("GiletHV","giletHv"),("ConstatAmiable","constatAmiable"),("AmpoulesFusibles","ampoulesFusibles"),("DatePerempTrousse","datePerempTrousse"),("DateVerifExtinc","dateVerifExtinc"),("AgentConcerneId","agentConcerneId"),("DebutConflit","debutConflit"),("FinConflit","finConflit"),("ReferenceAgent","referenceAgent"),("AgentNom","agentNom"),("AgentEmail","agentEmail"),("CategorieUtil","categorieUtil"),("SitePrincipal","sitePrincipal"),("DateArrivee","dateArrivee"),("DateDepart","dateDepart"),("CharteInfoSignee","charteInfoSignee"),("DateSignatCharte","dateSignatCharte"),("SensibCybersecu","sensibCybersecu"),("DateDernSensib","dateDernSensib"),("ObservSI","observSi"),("EmailsSupp","emailsSupp"),("NomFournis","nomFournis"),("TypeFournis","typeFournis"),("ContactPrinc","contactPrinc"),("NumContratMarche","numContratMarche"),("DateDebContrat","dateDebContrat"),("DateFinContrat","dateFinContrat")];
        if let Some((_, c)) = known.iter().find(|(i, _)| *i == internal) { return c.to_string(); }
        let mut s = internal.to_string();
        if let Some(f) = s.get_mut(0..1) { f.make_ascii_lowercase(); }
        s.replace("_x0020_", "").replace("_x0020", "")
    }
}
impl FleetDataStore for GraphListsStore {
    fn mode(&self) -> &'static str { "entra" }
    fn list_users(&self) -> AppResult<Vec<User>> { Err(AppError::Message("entra: utilisateurs via SSO (pas de store local)".into())) }
    fn create_user(&self, _a: &User, _u: &User, _p: Option<&str>) -> AppResult<User> { Err(AppError::Message("entra: create_user non applicable".into())) }
    fn authenticate_local(&self, _u: &str, _p: &str) -> AppResult<AuthSession> { Err(AppError::Message("entra: authentification SSO OAuth2/PKCE".into())) }
    fn set_user_active(&self, _a: &User, _t: &str, _b: bool) -> AppResult<()> { Err(AppError::Message("entra: set_user_active non applicable".into())) }
    fn update_user(&self, _a: &User, _u: &User) -> AppResult<User> { Err(AppError::Message("entra: update_user non applicable (SSO)".into())) }
    fn reset_user_password(&self, _a: &User, _t: &str, _p: &str) -> AppResult<()> { Err(AppError::Message("entra: reset_user_password non applicable (SSO)".into())) }
    fn delete_user(&self, _a: &User, _t: &str) -> AppResult<()> { Err(AppError::Message("entra: delete_user non applicable (SSO)".into())) }
    fn count_users(&self) -> AppResult<usize> { Ok(0) }
    // Bloc 3 : pas de liste SharePoint pour l'historique d'alertes / le journal CNIL / les réglages.
    // Repli mémoire de session via le cache existant (clé = list_key Bloc 3).
    fn bloc3_list<'a>(&'a self, key: &'a str) -> BoxFuture<'a, AppResult<Vec<serde_json::Value>>> {
        Box::pin(async move {
            let g = self.cache.lock().map_err(|_| AppError::Message("lock".into()))?;
            Ok(cache_find(&g, key).unwrap_or_default())
        })
    }
    fn bloc3_upsert<'a>(&'a self, key: &'a str, value: serde_json::Value) -> BoxFuture<'a, AppResult<serde_json::Value>> {
        Box::pin(async move {
            let mut v = value;
            if v["id"].as_str().unwrap_or("").is_empty() { v["id"] = serde_json::Value::String(uuid::Uuid::new_v4().to_string()); }
            let id = v["id"].as_str().unwrap_or_default().to_string();
            let mut g = self.cache.lock().map_err(|_| AppError::Message("lock".into()))?;
            let entry = g.entry(key.to_string()).or_default();
            if let Some(pos) = entry.iter().position(|x| x["id"].as_str() == Some(id.as_str())) { entry[pos] = v.clone(); } else { entry.push(v.clone()); }
            // appSettings multi-documents par id (escalation-settings, organization-config) :
            // upsert par id, cohérent avec Local/PostgreSQL (aucun remplacement singleton destructeur).
            Ok(v)
        })
    }
    fn fleet_list<'a>(&'a self, key: &'a str) -> BoxFuture<'a, AppResult<Vec<serde_json::Value>>> {
        Box::pin(async move {
                if matches!(key, "agents" | "fournisseurs") {
                { let g = self.cache.lock().map_err(|_| AppError::Message("lock".into()))?; if let Some(cached) = cache_find(&g, key) { return Ok(cached); } }
            }
            let token = self.token().await?;
            self.discover(&token).await?;
            let list_id = self.list_ids.lock().map_err(|_| AppError::Message("lock".into()))?.get(key).cloned().ok_or_else(|| AppError::Message(format!("liste introuvable sur le site: {}", list_title_for_key(key).unwrap_or(key))))?;
            let _ = self.load_columns(&token, key, &list_id).await;
            let raw = self.fetch_items(&token, &list_id).await?;
            let mapped = self.map_fields(key, &raw);
            if matches!(key, "agents" | "fournisseurs") { self.cache.lock().map_err(|_| AppError::Message("lock".into()))?.insert(key.to_string(), mapped.clone()); }
            Ok(mapped)
        })
    }
    fn fleet_upsert<'a>(&'a self, key: &'a str, value: serde_json::Value) -> BoxFuture<'a, AppResult<serde_json::Value>> {
        Box::pin(async move {
            let token = self.token().await?;
            self.discover(&token).await?;
            let list_id = self.list_ids.lock().map_err(|_| AppError::Message("lock".into()))?.get(key).cloned().ok_or_else(|| AppError::Message(format!("liste introuvable: {}", list_title_for_key(key).unwrap_or(key))))?;
            let sid = self.site_id(&token).await?;
            let id = value["id"].as_str().unwrap_or("" );
            let mut fields = serde_json::Map::new();
            if let Some(obj) = value.as_object() { for (k, v) in obj { if k != "id" && k != "etag" { fields.insert(k.clone(), v.clone()); } } }
            let body = serde_json::json!({ "fields": fields });
            let req = if id.is_empty() {
                reqwest::Client::new().post(format!("https://graph.microsoft.com/v1.0/sites/{}/lists/{}/items", urlencoding::encode(&sid), urlencoding::encode(&list_id))).bearer_auth(&token).json(&body)
            } else {
                let mut r = reqwest::Client::new().patch(format!("https://graph.microsoft.com/v1.0/sites/{}/lists/{}/items/{}", urlencoding::encode(&sid), urlencoding::encode(&list_id), urlencoding::encode(id))).bearer_auth(&token);
                if let Some(et) = value["etag"].as_str() { if !et.is_empty() { r = r.header("If-Match", et); } }
                r.json(&body)
            };
            let resp = req.send().await.map_err(|e| AppError::Message(format!("graph upsert http: {e}")))?;
            if !resp.status().is_success() { let st = resp.status(); let tx = resp.text().await.unwrap_or_default(); return Err(AppError::Message(format!("graph upsert {st}: {tx}"))); }
            let created: serde_json::Value = resp.json().await.map_err(|e| AppError::Message(format!("graph upsert json: {e}")))?;
            Ok(self.map_fields(key, &[created]).into_iter().next().unwrap_or(value))
        })
    }
    fn fleet_delete<'a>(&'a self, key: &'a str, id: &'a str) -> BoxFuture<'a, AppResult<()>> {
        Box::pin(async move {
            let token = self.token().await?;
            self.discover(&token).await?;
            let list_id = self.list_ids.lock().map_err(|_| AppError::Message("lock".into()))?.get(key).cloned().ok_or_else(|| AppError::Message(format!("liste introuvable: {}", list_title_for_key(key).unwrap_or(key))))?;
            let sid = self.site_id(&token).await?;
            let resp = reqwest::Client::new().delete(format!("https://graph.microsoft.com/v1.0/sites/{}/lists/{}/items/{}", urlencoding::encode(&sid), urlencoding::encode(&list_id), urlencoding::encode(id))).bearer_auth(&token).send().await.map_err(|e| AppError::Message(format!("graph delete http: {e}")))?;
            if !resp.status().is_success() { return Err(AppError::Message(format!("graph delete {}: {}", resp.status(), resp.text().await.unwrap_or_default()))); }
            Ok(())
        })
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn title_norm_and_lookup() {
        assert_eq!(norm_title("  agents  "), "AGENTS");
        // Correspondance souple : titre de base seul ou suffixe hérité ignoré.
        assert!(matches_base_title("AGENTS", "AGENTS"));
        assert!(matches_base_title("agents xyz", "AGENTS"));
        assert_eq!(legacy_stem("AGENTS XYZ"), "AGENTS");
        let s = GraphListsStore::new(ConnectionProfile { id: "t".into(), name: "t".into(), kind: "entra".into(), host: None, port: None, database: None, username: None, ssl_mode: None, tenant_id: None, client_id: None, site_url: Some("https://x.sharepoint.com/sites/H".to_string()) });
        let item = serde_json::json!({"id":"42","eTag":"\"3\"","fields":{"Title":"Vehicule A","VehiculeSpecId":{"LookupId":7,"LookupValue":"SPEC-7"},"Statut":"En circulation"}});
        let mapped = s.map_fields("specs", &[item]);
        assert_eq!(mapped[0]["id"], "42");
        assert_eq!(mapped[0]["vehiculeSpecId"], "SPEC-7");
        assert_eq!(mapped[0]["etag"], "\"3\"");
        assert_eq!(mapped[0]["titre"], "Vehicule A");
    }
}
