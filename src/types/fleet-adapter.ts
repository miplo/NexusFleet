import { invoke } from "@tauri-apps/api/core";
import type { AuthSession, ConnectionProfile, Role } from "../lib/api";
import type { HtcListKey, ListSyncStatus, UnifiedVehicle } from "./fleet";
export type { ListSyncStatus, UnifiedVehicle };
export const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export interface StoreCtx { mode: string; profile: ConnectionProfile | null; session: AuthSession | null }
export function roleCanWrite(role: Role | undefined, listKey: string): boolean {
  if (role === "Admin" || role === "FleetManager") return true;
  if (role === "FieldAgent") {
    return ["relevesKm", "sinistres", "conflitsOutlook", "equipementsSec", "pointageDepot", "telemetrieObd"].includes(listKey);
  }
  return false;
}
export function htcList(ctx: StoreCtx, listKey: HtcListKey): Promise<Record<string, unknown>[]> {
  return invoke<Record<string, unknown>[]>("htc_list_cmd", { mode: ctx.mode, profile: ctx.profile, listKey });
}
export function htcUpsert(ctx: StoreCtx, listKey: HtcListKey, value: Record<string, unknown>): Promise<Record<string, unknown>> {
  return invoke<Record<string, unknown>>("htc_upsert_cmd", {
    mode: ctx.mode, profile: ctx.profile,
    actorId: ctx.session?.userId ?? null, actorRole: ctx.session?.role ?? null,
    listKey, value,
  });
}
export function htcDelete(ctx: StoreCtx, listKey: HtcListKey, id: string): Promise<void> {
  return invoke<void>("htc_delete_cmd", {
    mode: ctx.mode, profile: ctx.profile,
    actorId: ctx.session?.userId ?? null, actorRole: ctx.session?.role ?? null,
    listKey, id,
  });
}
export function htcImport(ctx: StoreCtx, listKey: HtcListKey, rows: Record<string, unknown>[]): Promise<{ imported: number; errors: string[] }> {
  return invoke<{ imported: number; errors: string[] }>("htc_import_cmd", {
    mode: ctx.mode, profile: ctx.profile,
    actorId: ctx.session?.userId ?? null, actorRole: ctx.session?.role ?? null,
    listKey, rows,
  });
}
export function saveExportFile(fileName: string, contentBase64: string): Promise<string> {
  return invoke<string>("save_export_file", { fileName, contentBase64 });
}
export function htcSyncStatus(mode: string, profile?: ConnectionProfile | null): Promise<ListSyncStatus[]> {
  return invoke<ListSyncStatus[]>("htc_sync_status", { mode, profile: profile ?? null });
}
export function unifiedVehicles(mode: string, profile?: ConnectionProfile | null): Promise<UnifiedVehicle[]> {
  return invoke<UnifiedVehicle[]>("unified_vehicles_cmd", { mode, profile: profile ?? null });
}
