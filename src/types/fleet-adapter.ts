import { invoke } from "@tauri-apps/api/core";
import type { AuthSession, ConnectionProfile, Role } from "../lib/api";
import type { AlertRecord, AppReferentials, CnilAuditEntry, CycleResult, EmailPreview, EscalationSettings, FleetListKey, ListSyncStatus, UnifiedVehicle } from "./fleet";
export type { ListSyncStatus, UnifiedVehicle };
export const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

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
export function fleetList(ctx: StoreCtx, listKey: FleetListKey): Promise<Record<string, unknown>[]> {
  return invoke<Record<string, unknown>[]>("fleet_list_cmd", { mode: ctx.mode, profile: ctx.profile, listKey });
}
export function fleetUpsert(ctx: StoreCtx, listKey: FleetListKey, value: Record<string, unknown>): Promise<Record<string, unknown>> {
  return invoke<Record<string, unknown>>("fleet_upsert_cmd", {
    mode: ctx.mode, profile: ctx.profile,
    actorId: ctx.session?.userId ?? null, actorRole: normalizeRole(ctx.session?.role) ?? ctx.session?.role ?? null,
    listKey, value,
  });
}
export function fleetDelete(ctx: StoreCtx, listKey: FleetListKey, id: string): Promise<void> {
  return invoke<void>("fleet_delete_cmd", {
    mode: ctx.mode, profile: ctx.profile,
    actorId: ctx.session?.userId ?? null, actorRole: normalizeRole(ctx.session?.role) ?? ctx.session?.role ?? null,
    listKey, id,
  });
}
/** V1.1.1 — suppression multiple (RBAC vérifié une fois côté Rust ; boucle séquentielle, échec partiel possible). */
export function fleetDeleteBatch(ctx: StoreCtx, listKey: FleetListKey, ids: string[]): Promise<number> {
  return invoke<number>("fleet_delete_batch_cmd", {
    mode: ctx.mode, profile: ctx.profile,
    actorId: ctx.session?.userId ?? null, actorRole: normalizeRole(ctx.session?.role) ?? ctx.session?.role ?? null,
    listKey, ids,
  });
}

/** V1.1.1 — configuration organisation des références (préfixe/digits), persistée côté backend. */
export interface OrgConfig { referencePrefix: string; referenceDigits: number }
export function getOrgConfig(ctx: StoreCtx): Promise<OrgConfig> {
  return invoke<OrgConfig>("get_org_config_cmd", { mode: ctx.mode, profile: ctx.profile });
}
export function saveOrgConfig(ctx: StoreCtx, config: OrgConfig): Promise<OrgConfig> {
  return invoke<OrgConfig>("save_org_config_cmd", {
    mode: ctx.mode, profile: ctx.profile,
    actorId: ctx.session?.userId ?? null, actorRole: normalizeRole(ctx.session?.role) ?? ctx.session?.role ?? null,
    config,
  });
}

export function getAppReferentials(ctx: StoreCtx): Promise<AppReferentials> {
  return invoke<AppReferentials>("get_app_referentials_cmd", { mode: ctx.mode, profile: ctx.profile });
}

export function saveAppReferentials(ctx: StoreCtx, config: AppReferentials): Promise<AppReferentials> {
  return invoke<AppReferentials>("save_app_referentials_cmd", {
    mode: ctx.mode, profile: ctx.profile,
    actorId: ctx.session?.userId ?? null, actorRole: normalizeRole(ctx.session?.role) ?? ctx.session?.role ?? null,
    config,
  });
}

export function fleetImport(ctx: StoreCtx, listKey: FleetListKey, rows: Record<string, unknown>[]): Promise<{ imported: number; errors: string[] }> {
  return invoke<{ imported: number; errors: string[] }>("fleet_import_cmd", {
    mode: ctx.mode, profile: ctx.profile,
    actorId: ctx.session?.userId ?? null, actorRole: normalizeRole(ctx.session?.role) ?? ctx.session?.role ?? null,
    listKey, rows,
  });
}
export function saveExportFile(fileName: string, contentBase64: string): Promise<string> {
  return invoke<string>("save_export_file", { fileName, contentBase64 });
}
export function fleetSyncStatus(mode: string, profile?: ConnectionProfile | null): Promise<ListSyncStatus[]> {
  return invoke<ListSyncStatus[]>("fleet_sync_status", { mode, profile: profile ?? null });
}
export function unifiedVehicles(mode: string, profile?: ConnectionProfile | null): Promise<UnifiedVehicle[]> {
  return invoke<UnifiedVehicle[]>("unified_vehicles_cmd", { mode, profile: profile ?? null });
}

/** Contexte d'administration des utilisateurs (CRUD réservé Role::Admin, vérifié côté Rust). */
export function adminCtx(ctx: StoreCtx): { mode: string; profile: ConnectionProfile | null; actorId: string | null; actorRole: string | null; actorUsername: string | null } {
  return {
    mode: ctx.mode,
    profile: ctx.profile,
    actorId: ctx.session?.userId ?? null,
    actorRole: normalizeRole(ctx.session?.role) ?? ctx.session?.role ?? null,
    actorUsername: ctx.session?.username ?? null,
  };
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
/** Arguments communs des commandes Bloc 3 (identité résolue côté Rust, jamais de confiance au rôle du payload). */
function bloc3Base(ctx: StoreCtx) {
  return {
    mode: ctx.mode, profile: ctx.profile,
    actorId: ctx.session?.userId ?? null,
    actorRole: normalizeRole(ctx.session?.role) ?? ctx.session?.role ?? null,
  };
}
export function bloc3ListAlerts(ctx: StoreCtx): Promise<AlertRecord[]> {
  return invoke<AlertRecord[]>("bloc3_list_alerts", { mode: ctx.mode, profile: ctx.profile });
}
export function bloc3RunCycle(ctx: StoreCtx): Promise<CycleResult> {
  return invoke<CycleResult>("bloc3_run_cycle", bloc3Base(ctx));
}
export function bloc3Acknowledge(ctx: StoreCtx, alertId: string, actor: string, justification?: string | null): Promise<AlertRecord> {
  return invoke<AlertRecord>("bloc3_acknowledge", { ...bloc3Base(ctx), alertId, actor, justification: justification ?? null });
}
export function bloc3PreviewEmails(ctx: StoreCtx): Promise<EmailPreview[]> {
  return invoke<EmailPreview[]>("bloc3_preview_emails", { mode: ctx.mode, profile: ctx.profile });
}
export function bloc3GetSettings(ctx: StoreCtx): Promise<EscalationSettings> {
  return invoke<EscalationSettings>("bloc3_get_settings", { mode: ctx.mode, profile: ctx.profile });
}
export function bloc3SaveSettings(ctx: StoreCtx, settings: EscalationSettings, smtpPassword?: string): Promise<EscalationSettings> {
  return invoke<EscalationSettings>("bloc3_save_settings", { ...bloc3Base(ctx), settings, smtpPassword: smtpPassword || null });
}
export function bloc3TestEmail(ctx: StoreCtx): Promise<string> {
  return invoke<string>("bloc3_test_email", bloc3Base(ctx));
}
export function bloc3SimulateObd(ctx: StoreCtx, vehiculeSpecId: string, eventType: string, at: string): Promise<AlertRecord[]> {
  return invoke<AlertRecord[]>("bloc3_simulate_obd", { ...bloc3Base(ctx), vehiculeSpecId, eventType, at });
}
export function bloc3ListCnil(ctx: StoreCtx): Promise<CnilAuditEntry[]> {
  return invoke<CnilAuditEntry[]>("bloc3_list_cnil", { mode: ctx.mode, profile: ctx.profile });
}
export function bloc3GpsException(ctx: StoreCtx, vehiculeSpecId: string, actor: string, reason: string): Promise<CnilAuditEntry> {
  return invoke<CnilAuditEntry>("bloc3_gps_exception", { ...bloc3Base(ctx), vehiculeSpecId, actor, reason });
}
