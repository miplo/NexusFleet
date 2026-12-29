import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api, type ConnectionProfile } from "../lib/api";
import InfoHelpButton from "./InfoHelpButton";

export default function PostgresForm({ profile, setProfile, onInfo, onError, onSession }: {
  profile: ConnectionProfile; setProfile: (p: ConnectionProfile) => void; onInfo: (m: string) => void; onError: (m: string) => void;
  onSession?: (s: import("../lib/api").AuthSession) => void;
}) {
  const { t } = useTranslation();
  const [password, setPassword] = useState("");
  const [save, setSave] = useState(true);
  const [busy, setBusy] = useState(false);
  // Étape 2 : compte applicatif, vérifié côté Rust (Argon2id). `null` tant que le serveur n'est pas joint.
  const [needsFirstAdmin, setNeedsFirstAdmin] = useState<boolean | null>(null);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [userPassword, setUserPassword] = useState("");
  const update = (patch: Partial<ConnectionProfile>) => { setNeedsFirstAdmin(null); setProfile({ ...profile, ...patch }); };
  const openWorkspace = async () => {
    setBusy(true); onError("");
    try {
      const r = await api.postgresOpen(profile, password || undefined);
      if (save && password) await api.savePostgresPassword(profile, password);
      setNeedsFirstAdmin(r.needsFirstAdmin);
    } catch (e) { onError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  const signIn = async () => {
    setBusy(true); onError("");
    try {
      onSession?.(needsFirstAdmin
        ? await api.postgresCreateFirstAdmin(profile, password || undefined, username, displayName, userPassword)
        : await api.postgresLogin(profile, password || undefined, username, userPassword));
    } catch (e) { onError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  const cls = "rounded-lg border border-border bg-transparent px-3 py-2";
  const test = async () => {
    setBusy(true); onError("");
    try {
      const msg = await api.testPostgres(profile, password || undefined);
      if (save && password) await api.savePostgresPassword(profile, password);
      onInfo(msg);
    } catch (e) { onError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow">
      <h2 className="mb-4 flex items-center gap-1.5 font-semibold">{t("postgres.title")}<InfoHelpButton helpKey="storageModes" /></h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <input className={cls} placeholder={t("postgres.host")} value={profile.host ?? ""} onChange={(e) => update({ host: e.target.value })} />
        <input type="number" className={cls} placeholder={t("postgres.port")} value={profile.port ?? 5432} onChange={(e) => update({ port: Number(e.target.value) })} />
        <input className={cls} placeholder={t("postgres.database")} value={profile.database ?? ""} onChange={(e) => update({ database: e.target.value })} />
        <input className={cls} placeholder={t("common.username")} value={profile.username ?? ""} onChange={(e) => update({ username: e.target.value })} />
        <input type="password" className={cls} placeholder={t("common.password")} value={password} onChange={(e) => { setNeedsFirstAdmin(null); setPassword(e.target.value); }} />
        <select className={cls} value={profile.sslMode ?? "require"} onChange={(e) => update({ sslMode: e.target.value })}>
          <option value="require">SSL · Schannel</option><option value="disable">No TLS</option>
        </select>
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} />{t("postgres.savePassword")}</label>
      <button disabled={busy} onClick={test} className="mt-4 rounded-lg bg-accent px-5 py-2 font-medium text-white disabled:opacity-50">{busy ? t("common.loading") : t("common.test")}</button>
      {onSession && (
        <button disabled={busy} onClick={() => void openWorkspace()} className="mt-4 ml-3 rounded-lg border border-border px-5 py-2 font-medium disabled:opacity-50">{t("common.connect")}</button>
      )}
      {onSession && needsFirstAdmin !== null && (
        <form className="mt-5 border-t border-border pt-4" onSubmit={(e) => { e.preventDefault(); void signIn(); }}>
          <h3 className="mb-2 font-semibold">{needsFirstAdmin ? t("local.firstAdminTitle") : t("postgres.accountTitle")}</h3>
          <p className="mb-3 text-sm text-muted">{needsFirstAdmin ? t("postgres.firstAdminHint") : t("postgres.accountHint")}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <input className={cls} autoComplete="username" aria-label={t("common.username")} placeholder={t("common.username")} value={username} onChange={(e) => setUsername(e.target.value)} />
            {needsFirstAdmin && <input className={cls} aria-label={t("common.displayName")} placeholder={t("common.displayName")} value={displayName} onChange={(e) => setDisplayName(e.target.value)} />}
            <input type="password" className={cls} autoComplete={needsFirstAdmin ? "new-password" : "current-password"} aria-label={t("postgres.accountPassword")} placeholder={t("postgres.accountPassword")} value={userPassword} onChange={(e) => setUserPassword(e.target.value)} />
          </div>
          <button type="submit" disabled={busy || !username.trim() || !userPassword} className="mt-4 rounded-lg bg-accent px-5 py-2 font-medium text-white disabled:opacity-50">{t("common.openWorkspace")}</button>
        </form>
      )}
    </section>
  );
}
