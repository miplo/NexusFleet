import { invoke } from "@tauri-apps/api/core";

export type Role = "Admin" | "FleetManager" | "Direction" | "FieldAgent";
export interface User { id: string; username: string; displayName: string; email: string | null; role: Role; isActive: boolean; passwordHash: string | null; createdAt: string; providerId: string | null }
export interface AuthSession { userId: string; username: string; role: Role; mode: string; issuedAt: string; expiresAt: string }
export interface ConnectionProfile { id: string; name: string; kind: string; host: string | null; port: number | null; database: string | null; username: string | null; sslMode: string | null; tenantId: string | null; clientId: string | null; siteUrl: string | null }

export const api = {
  getStatus: () => invoke<{ mode: string; userCount: number; needsFirstAdmin: boolean }>("get_status"),
  createFirstAdmin: (username: string, displayName: string, password: string) => invoke<User>("create_first_admin", { username, displayName, password }),
  localLogin: (username: string, password: string) => invoke<AuthSession>("local_login", { username, password }),
  listUsers: () => invoke<User[]>("list_users"),
  createUser: (actorId: string, username: string, displayName: string, role: Role, password?: string) => invoke<User>("create_user", { actorId, username, displayName, role, password: password ?? null }),
  setUserActive: (actorId: string, targetId: string, active: boolean) => invoke<void>("set_user_active", { actorId, targetId, active }),
  testPostgres: (profile: ConnectionProfile, password?: string) => invoke<string>("test_postgres", { profile, password: password ?? null }),
  savePostgresPassword: (profile: ConnectionProfile, password: string) => invoke<void>("save_postgres_password", { profile, password }),
  entraAuthorize: (profile: ConnectionProfile) => invoke<{ url: string; state: string }>("entra_authorize", { profile }),
  entraExchange: (profile: ConnectionProfile, code: string) => invoke<Record<string, unknown>>("entra_exchange", { profile, code }),
};

/** Contenu du README.md embarqué côté Rust (include_str!). */
export const getReadmeContent = () => invoke<string>("get_readme_content");

export const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));
export { fleetSyncStatus, unifiedVehicles } from "../types/fleet-adapter";

export interface AdminUserCtx { mode: string; profile: ConnectionProfile | null; actorId: string | null; actorRole: string | null; actorUsername: string | null }
export function adminListUsers(ctx: AdminUserCtx): Promise<User[]> {
  return invoke<User[]>("admin_list_users", { mode: ctx.mode, profile: ctx.profile, actorId: ctx.actorId, actorRole: ctx.actorRole, actorUsername: ctx.actorUsername });
}
export function adminCreateUser(ctx: AdminUserCtx, input: { username: string; displayName: string; role: Role; email: string | null; isActive: boolean; password?: string }): Promise<User> {
  return invoke<User>("admin_create_user", { mode: ctx.mode, profile: ctx.profile, actorId: ctx.actorId, actorRole: ctx.actorRole, actorUsername: ctx.actorUsername, username: input.username, displayName: input.displayName, role: input.role, email: input.email, isActive: input.isActive, password: input.password ?? null });
}
export function adminUpdateUser(ctx: AdminUserCtx, input: { id: string; username: string; displayName: string; role: Role; email: string | null; isActive: boolean }): Promise<User> {
  return invoke<User>("admin_update_user", { mode: ctx.mode, profile: ctx.profile, actorId: ctx.actorId, actorRole: ctx.actorRole, actorUsername: ctx.actorUsername, targetId: input.id, username: input.username, displayName: input.displayName, role: input.role, email: input.email, isActive: input.isActive });
}
export function adminResetUserPassword(ctx: AdminUserCtx, targetId: string, password: string): Promise<void> {
  return invoke<void>("admin_reset_user_password", { mode: ctx.mode, profile: ctx.profile, actorId: ctx.actorId, actorRole: ctx.actorRole, actorUsername: ctx.actorUsername, targetId, password });
}
export function adminDeleteUser(ctx: AdminUserCtx, targetId: string): Promise<void> {
  return invoke<void>("admin_delete_user", { mode: ctx.mode, profile: ctx.profile, actorId: ctx.actorId, actorRole: ctx.actorRole, actorUsername: ctx.actorUsername, targetId });
}
