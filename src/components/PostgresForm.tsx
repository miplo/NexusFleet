import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api, type ConnectionProfile } from "../lib/api";

export default function PostgresForm({ profile, setProfile, onInfo, onError }: {
  profile: ConnectionProfile; setProfile: (p: ConnectionProfile) => void; onInfo: (m: string) => void; onError: (m: string) => void;
}) {
  const { t } = useTranslation();
  const [password, setPassword] = useState("");
  const [save, setSave] = useState(true);
  const [busy, setBusy] = useState(false);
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
      <h2 className="mb-4 font-semibold">{t("postgres.title")}</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <input className={cls} placeholder={t("postgres.host")} value={profile.host ?? ""} onChange={(e) => setProfile({ ...profile, host: e.target.value })} />
        <input type="number" className={cls} placeholder={t("postgres.port")} value={profile.port ?? 5432} onChange={(e) => setProfile({ ...profile, port: Number(e.target.value) })} />
        <input className={cls} placeholder={t("postgres.database")} value={profile.database ?? ""} onChange={(e) => setProfile({ ...profile, database: e.target.value })} />
        <input className={cls} placeholder={t("common.username")} value={profile.username ?? ""} onChange={(e) => setProfile({ ...profile, username: e.target.value })} />
        <input type="password" className={cls} placeholder={t("common.password")} value={password} onChange={(e) => setPassword(e.target.value)} />
        <select className={cls} value={profile.sslMode ?? "require"} onChange={(e) => setProfile({ ...profile, sslMode: e.target.value })}>
          <option value="require">SSL · Schannel</option><option value="disable">No TLS</option>
        </select>
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} />{t("postgres.savePassword")}</label>
      <button disabled={busy} onClick={test} className="mt-4 rounded-lg bg-accent px-5 py-2 font-medium text-white disabled:opacity-50">{busy ? t("common.loading") : t("common.test")}</button>
    </section>
  );
}
