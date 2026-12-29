import { invoke } from "@tauri-apps/api/core";

export type Role = "Admin" | "FleetManager" | "Direction" | "FieldAgent";
export interface User { id: string; username: string; displayName: string; email: string | null; role: Role; isActive: boolean; createdAt: string; providerId: string | null; firstName?: string | null; lastName?: string | null; phone?: string | null; serviceUnit?: string | null; site?: string | null; jobTitle?: string | null; signatureNotes?: string | null }
export interface AuthSession { userId: string; username: string; role: Role; mode: string; issuedAt: string; expiresAt: string }
export interface ConnectionProfile { id: string; name: string; kind: string; host: string | null; port: number | null; database: string | null; username: string | null; sslMode: string | null; tenantId: string | null; clientId: string | null; siteUrl: string | null }

export const api = {
  getStatus: () => invoke<{ mode: string; userCount: number; needsFirstAdmin: boolean }>("get_status"),
  createFirstAdmin: (username: string, displayName: string, password: string) => invoke<AuthSession>("create_first_admin", { username, displayName, password }),
  localLogin: (username: string, password: string) => invoke<AuthSession>("local_login", { username, password }),
  logout: () => invoke<void>("logout"),
  postgresOpen: (profile: ConnectionProfile, password?: string) => invoke<{ needsFirstAdmin: boolean }>("postgres_open", { profile, password: password ?? null }),
  postgresLogin: (profile: ConnectionProfile, password: string | undefined, username: string, userPassword: string) => invoke<AuthSession>("postgres_login", { profile, password: password ?? null, username, userPassword }),
  postgresCreateFirstAdmin: (profile: ConnectionProfile, password: string | undefined, username: string, displayName: string, userPassword: string) => invoke<AuthSession>("postgres_create_first_admin", { profile, password: password ?? null, username, displayName, userPassword }),
  testPostgres: (profile: ConnectionProfile, password?: string) => invoke<string>("test_postgres", { profile, password: password ?? null }),
  savePostgresPassword: (profile: ConnectionProfile, password: string) => invoke<void>("save_postgres_password", { profile, password }),
  entraAuthorize: (profile: ConnectionProfile) => invoke<{ url: string; state: string }>("entra_authorize", { profile }),
  entraExchange: (profile: ConnectionProfile, code: string) => invoke<AuthSession>("entra_exchange", { profile, code }),
};

/** Contenu du README.md embarqué côté Rust (include_str!). */
export const getReadmeContent = () => invoke<string>("get_readme_content");

/** V1.0.2 — Sauvegarde automatique du coffre local avant mise à jour (snapshot `.pre-update.bak` en mode Local, statut propre sinon). */
export interface PreUpdateBackup { mode: string; backupPath: string | null; backedUp: boolean }
export function backupVaultBeforeUpdate(mode: string): Promise<PreUpdateBackup> {
  return invoke<PreUpdateBackup>("backup_vault_before_update", { mode });
}

export const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));
export { fleetSyncStatus, unifiedVehicles } from "../types/fleet-adapter";

export function adminListUsers(): Promise<User[]> {
  return invoke<User[]>("admin_list_users");
}
export function adminCreateUser(input: { username: string; displayName: string; role: Role; email: string | null; isActive: boolean; password?: string }): Promise<User> {
  return invoke<User>("admin_create_user", { username: input.username, displayName: input.displayName, role: input.role, email: input.email, isActive: input.isActive, password: input.password ?? null });
}
export function adminUpdateUser(input: { id: string; username: string; displayName: string; role: Role; email: string | null; isActive: boolean }): Promise<User> {
  return invoke<User>("admin_update_user", { targetId: input.id, username: input.username, displayName: input.displayName, role: input.role, email: input.email, isActive: input.isActive });
}
export function adminResetUserPassword(targetId: string, password: string): Promise<void> {
  return invoke<void>("admin_reset_user_password", { targetId, password });
}
export function adminDeleteUser(targetId: string): Promise<void> {
  return invoke<void>("admin_delete_user", { targetId });
}

/** Profil personnel self-service (V0.4.0) : lecture/édition de ses propres informations, sans droit Admin. */
export interface MyProfileInput {
  displayName: string;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  serviceUnit: string | null;
  site: string | null;
  jobTitle: string | null;
  signatureNotes: string | null;
}
export function getMyProfile(): Promise<User> {
  return invoke<User>("get_my_profile");
}
export function updateMyProfile(input: MyProfileInput): Promise<User> {
  return invoke<User>("update_my_profile", {
    displayName: input.displayName, firstName: input.firstName, lastName: input.lastName, phone: input.phone,
    serviceUnit: input.serviceUnit, site: input.site, jobTitle: input.jobTitle, signatureNotes: input.signatureNotes,
  });
}
export function changeMyPassword(oldPassword: string, newPassword: string): Promise<void> {
  return invoke<void>("change_my_password", { oldPassword, newPassword });
}
