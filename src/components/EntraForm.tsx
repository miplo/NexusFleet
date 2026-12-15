import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api, type ConnectionProfile } from "../lib/api";
import InfoHelpButton from "./InfoHelpButton";

export default function EntraForm({ profile, setProfile, onInfo, onError, onSession }: {
  profile: ConnectionProfile; setProfile: (p: ConnectionProfile) => void; onInfo: (m: string) => void; onError: (m: string) => void;
  onSession?: (s: import("../lib/api").AuthSession) => void;
}) {
  const { t } = useTranslation();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [role, setRole] = useState<import("../lib/api").Role>("FleetManager");
  const cls = "rounded-lg border border-border bg-transparent px-3 py-2";
  const wrap = async (fn: () => Promise<void>) => {
    setBusy(true); onError("");
    try { await fn(); } catch (e) { onError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow">
      <h2 className="mb-4 flex items-center gap-1.5 font-semibold">{t("entra.title")}<InfoHelpButton helpKey="storageModes" /></h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <input className={cls} placeholder={t("entra.tenant")} value={profile.tenantId ?? ""} onChange={(e) => setProfile({ ...profile, tenantId: e.target.value })} />
        <input className={cls} placeholder={t("entra.client")} value={profile.clientId ?? ""} onChange={(e) => setProfile({ ...profile, clientId: e.target.value })} />
        <input className={cls} placeholder={t("entra.site")} value={profile.siteUrl ?? ""} onChange={(e) => setProfile({ ...profile, siteUrl: e.target.value })} />
        <div className={cls + " text-sm text-muted"}>{t("entra.redirect")}: http://localhost</div>
      </div>
      <input className={cls + " mt-3 w-full"} placeholder={t("entra.code")} value={code} onChange={(e) => setCode(e.target.value)} />
      <div className="mt-4 flex flex-wrap gap-2">
        <button disabled={busy} onClick={() => wrap(async () => { const r = await api.entraAuthorize(profile); onInfo(r.url); })} className="rounded-lg bg-accent px-5 py-2 font-medium text-white disabled:opacity-50">{t("entra.start")}</button>
        <button disabled={busy || !code} onClick={() => wrap(async () => {
          const me = await api.entraExchange(profile, code);
          onInfo(JSON.stringify(me));
          const displayName = typeof me.displayName === "string" ? me.displayName : undefined;
          const mail = typeof me.userPrincipalName === "string" ? me.userPrincipalName : typeof me.mail === "string" ? me.mail : undefined;
          onSession?.({ userId: mail ?? "entra", username: displayName ?? mail ?? "entra", role, mode: "entra", issuedAt: new Date().toISOString(), expiresAt: "" });
        })} className="rounded-lg border border-border px-5 py-2 disabled:opacity-50">{t("entra.exchange")}</button>
        <select className={cls} value={role} onChange={(e) => setRole(e.target.value as import("../lib/api").Role)}>
          {(["Admin", "FleetManager", "Direction", "FieldAgent"] as const).map((r) => <option key={r} value={r}>{t(`roles.${r}`)}</option>)}
        </select>
      </div>
    </section>
  );
}
