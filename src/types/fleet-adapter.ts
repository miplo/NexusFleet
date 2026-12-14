import { invoke } from "@tauri-apps/api/core";
import type { ConnectionProfile } from "../lib/api";
import type { ListSyncStatus, UnifiedVehicle } from "./fleet";
export type { ListSyncStatus, UnifiedVehicle };
export const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));
export function htcSyncStatus(mode: string, profile?: ConnectionProfile | null): Promise<ListSyncStatus[]> {
  return invoke<ListSyncStatus[]>("htc_sync_status", { mode, profile: profile ?? null });
}
export function unifiedVehicles(mode: string, profile?: ConnectionProfile | null): Promise<UnifiedVehicle[]> {
  return invoke<UnifiedVehicle[]>("unified_vehicles_cmd", { mode, profile: profile ?? null });
}
