import { invoke } from "@tauri-apps/api/core";
import type { AuthSession, ConnectionProfile, Role } from "../lib/api";
import type { AlertRecord, AppReferentials, CnilAuditEntry, CycleResult, EmailPreview, EscalationSettings, FleetListKey, ListSyncStatus, UnifiedVehicle } from "./fleet";
export type { ListSyncStatus, UnifiedVehicle };
export const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

// Identité, rôle et stockage sont déterminés par la session détenue côté Rust : les commandes
// ci-dessous ne les transmettent jamais. `StoreCtx` ne sert qu'à l'affichage.
export interface StoreCtx { mode: string; profile: ConnectionProfile | null; session: AuthSession | null }
/** Normalise un rôle brut (camelCase sérialisé, clé i18n, libellé FR) vers le rôle canonique. */
export function normalizeRole(raw: string | null | undefined): Role | null {
  if (!raw) return null;
  const n = raw.trim().toLowerCase();
  if (n === "admin" || n === "roles.admin" || n === "administrateur") return "Admin";
  if (n === "fleetmanager" || n === "fleet_manager" || n === "roles.fleet_manager" || n === "roles.fleetmanager" || n === "gestionnaire de flotte" || n === "gestionnaire") return "FleetManager";
  if (n === "direction" || n === "roles.direction") return "Direction";
  if (n === "fieldagent" || n === "field_agent" || n === "roles.field_agent" || n === "roles.fieldagent" || n === "agent terrain") return "FieldAgent";
  return null;
}
export function roleCanWrite(role: Role | string | undefined, listKey: string): boolean {
  const r = typeof role === "string" ? normalizeRole(role) : role;
  if (r === "Admin" || r === "FleetManager") return true;
  if (r === "FieldAgent") {
    return ["relevesKm", "sinistres", "conflitsOutlook", "equipementsSec", "pointageDepot", "telemetrieObd"].includes(listKey);
  }
  return false;
}
export function fleetList(listKey: FleetListKey): Promise<Record<string, unknown>[]> {
  return invoke<Record<string, unknown>[]>("fleet_list_cmd", { listKey });
}
export function fleetUpsert(listKey: FleetListKey, value: Record<string, unknown>): Promise<Record<string, unknown>> {
  return invoke<Record<string, unknown>>("fleet_upsert_cmd", {
    listKey, value,
  });
}
export function fleetDelete(listKey: FleetListKey, id: string): Promise<void> {
  return invoke<void>("fleet_delete_cmd", {
    listKey, id,
  });
}
/** V1.1.1 — suppression multiple (RBAC vérifié une fois côté Rust ; boucle séquentielle, échec partiel possible). */
export function fleetDeleteBatch(listKey: FleetListKey, ids: string[]): Promise<number> {
  return invoke<number>("fleet_delete_batch_cmd", {
    listKey, ids,
  });
}

/** V1.1.1 — configuration organisation des références (préfixe/digits), persistée côté backend. */
export interface OrgConfig { referencePrefix: string; referenceDigits: number }
export function getOrgConfig(): Promise<OrgConfig> {
  return invoke<OrgConfig>("get_org_config_cmd");
}
export function saveOrgConfig(config: OrgConfig): Promise<OrgConfig> {
  return invoke<OrgConfig>("save_org_config_cmd", {
    config,
  });
}

export function getAppReferentials(): Promise<AppReferentials> {
  return invoke<AppReferentials>("get_app_referentials_cmd");
}

export function saveAppReferentials(config: AppReferentials): Promise<AppReferentials> {
  return invoke<AppReferentials>("save_app_referentials_cmd", {
    config,
  });
}

export function fleetImport(listKey: FleetListKey, rows: Record<string, unknown>[]): Promise<{ imported: number; errors: string[] }> {
  return invoke<{ imported: number; errors: string[] }>("fleet_import_cmd", {
    listKey, rows,
  });
}
export function saveExportFile(fileName: string, contentBase64: string): Promise<string> {
  return invoke<string>("save_export_file", { fileName, contentBase64 });
}
export function fleetSyncStatus(): Promise<ListSyncStatus[]> {
  return invoke<ListSyncStatus[]>("fleet_sync_status");
}
export function unifiedVehicles(): Promise<UnifiedVehicle[]> {
  return invoke<UnifiedVehicle[]>("unified_vehicles_cmd");
}

export function isAdminSession(ctx: StoreCtx): boolean {
  return normalizeRole(ctx.session?.role) === "Admin";
}

// ===== Bloc 3 v1.0.0 : alertes graduées, escalade e-mail, anti-vol OBD & journal CNIL =====
/** Bloc 3 v1.0.0 — clé BDD « alertHistory », cohérente avec le RBAC Rust (`require_write`). */
export const BLOC3_LIST_KEY = "alertHistory";
/** `true` si l'utilisateur peut écrire (cycles, acquittements, réglages, simulations). */
export function bloc3CanWrite(ctx: StoreCtx): boolean {
  return roleCanWrite(ctx.session?.role, BLOC3_LIST_KEY);
}
export function bloc3ListAlerts(): Promise<AlertRecord[]> {
  return invoke<AlertRecord[]>("bloc3_list_alerts");
}
export function bloc3RunCycle(): Promise<CycleResult> {
  return invoke<CycleResult>("bloc3_run_cycle");
}
export function bloc3Acknowledge(alertId: string, justification?: string | null): Promise<AlertRecord> {
  return invoke<AlertRecord>("bloc3_acknowledge", { alertId, justification: justification ?? null });
}
export function bloc3PreviewEmails(): Promise<EmailPreview[]> {
  return invoke<EmailPreview[]>("bloc3_preview_emails");
}
export function bloc3GetSettings(): Promise<EscalationSettings> {
  return invoke<EscalationSettings>("bloc3_get_settings");
}
export function bloc3SaveSettings(settings: EscalationSettings, smtpPassword?: string): Promise<EscalationSettings> {
  return invoke<EscalationSettings>("bloc3_save_settings", { settings, smtpPassword: smtpPassword || null });
}
export function bloc3TestEmail(): Promise<string> {
  return invoke<string>("bloc3_test_email");
}
export function bloc3SimulateObd(vehiculeSpecId: string, eventType: string, at: string): Promise<AlertRecord[]> {
  return invoke<AlertRecord[]>("bloc3_simulate_obd", { vehiculeSpecId, eventType, at });
}
export function bloc3ListCnil(): Promise<CnilAuditEntry[]> {
  return invoke<CnilAuditEntry[]>("bloc3_list_cnil");
}
export function bloc3GpsException(vehiculeSpecId: string, reason: string): Promise<CnilAuditEntry> {
  return invoke<CnilAuditEntry>("bloc3_gps_exception", { vehiculeSpecId, reason });
}
