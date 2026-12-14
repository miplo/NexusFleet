import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { api, errMsg, type Role, type User } from "../lib/api";

const ROLES: Role[] = ["Admin", "FleetManager", "Direction", "FieldAgent"];

export default function AdminUsers({ actorId, onError }: { actorId: string; onError: (m: string) => void }) {
  const { t } = useTranslation();
  const [users, setUsers] = useState<User[]>([]);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("FieldAgent");

  const reload = useCallback(() => { api.listUsers().then(setUsers).catch((e) => onError(errMsg(e))); }, [onError]);
  useEffect(() => { reload(); }, [reload]);

  const create = async () => {
    try { await api.createUser(actorId, username, displayName, role, password); setUsername(""); setDisplayName(""); setPassword(""); reload(); }
    catch (e) { onError(errMsg(e)); }
  };
  const toggle = async (u: User) => {
    if (!u.isActive === false && u.id === actorId) { onError(t("admin.selfDeactivate")); return; }
    try { await api.setUserActive(actorId, u.id, !u.isActive); reload(); } catch (e) { onError(errMsg(e)); }
  };

  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow">
      <h2 className="mb-4 text-lg font-semibold">{t("admin.title")}</h2>
      <div className="mb-4 grid gap-2 sm:grid-cols-4">
        <input className="rounded-lg border border-border bg-transparent px-3 py-2" placeholder={t("common.username")} value={username} onChange={(e) => setUsername(e.target.value)} />
        <input className="rounded-lg border border-border bg-transparent px-3 py-2" placeholder={t("common.displayName")} value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
        <input type="password" className="rounded-lg border border-border bg-transparent px-3 py-2" placeholder={t("common.password")} value={password} onChange={(e) => setPassword(e.target.value)} />
        <select className="rounded-lg border border-border bg-transparent px-3 py-2" value={role} onChange={(e) => setRole(e.target.value as Role)}>
          {ROLES.map((r) => <option key={r} value={r}>{t(`roles.${r}`)}</option>)}
        </select>
      </div>
      <button onClick={create} className="rounded-lg bg-accent px-4 py-2 font-medium text-white">{t("admin.newUser")}</button>
      <ul className="mt-4 divide-y divide-border">
        {users.map((u) => (
          <li key={u.id} className="flex items-center justify-between py-2">
            <span>{u.displayName} <span className="text-muted">({u.username} · {t(`roles.${u.role}`)} · {u.isActive ? t("admin.active") : "—"})</span></span>
            <button onClick={() => toggle(u)} className="rounded-lg border border-border px-3 py-1 text-sm">{u.isActive ? t("admin.deactivate") : t("admin.activate")}</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
