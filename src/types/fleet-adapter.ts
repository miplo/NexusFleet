import { invoke } from "@tauri-apps/api/core";
import type { AuthSession, ConnectionProfile, Role } from "../lib/api";
import type { FleetListKey, ListSyncStatus, UnifiedVehicle } from "./fleet";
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
