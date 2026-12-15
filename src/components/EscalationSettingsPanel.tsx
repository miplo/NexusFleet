import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { emptyEscalationSettings, type EscalationSettings } from "../types/fleet";
import { bloc3CanWrite, bloc3GetSettings, bloc3SaveSettings, bloc3TestEmail, errMsg, type StoreCtx } from "../types/fleet-adapter";
import { btnGhost, btnPrimary } from "./ui";
import InfoHelpButton from "./InfoHelpButton";

const cls = "w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm";
const PROVIDERS = ["dryrun", "smtp", "graph"];
const TLS_MODES = ["none", "starttls", "tls"];

/** Bloc 3 v1.0.0 — réglages d'escalade hiérarchique + SMTP (mot de passe : keyring Windows, jamais renvoyé). */
export default function EscalationSettingsPanel({ ctx }: { ctx: StoreCtx }) {
  const { t } = useTranslation();
  const canWrite = bloc3CanWrite(ctx);
  const [form, setForm] = useState<EscalationSettings>(emptyEscalationSettings);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try { setForm({ ...emptyEscalationSettings(), ...(await bloc3GetSettings(ctx)) }); }
    catch (e) { setError(errMsg(e)); }
  }, [ctx]);
  useEffect(() => { void load(); }, [load]);

  const set = (k: keyof EscalationSettings) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const v = e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value;
    setForm((p) => ({ ...p, [k]: k === "smtpPort" ? Number(v) || 0 : v }));
  };
  const save = async () => {
    setBusy(true); setError(""); setMsg("");
    try {
      setForm({ ...emptyEscalationSettings(), ...(await bloc3SaveSettings(ctx, form, password || undefined)) });
      setPassword(""); setMsg(t("escalation.saved"));
    } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  };
  const test = async () => {
    setBusy(true); setError(""); setMsg("");
    try { setMsg(await bloc3TestEmail(ctx)); }
    catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  };
  const isSmtp = form.mailProvider === "smtp";

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow">
      <div>
        <h2 className="flex items-center gap-1.5 font-semibold">✉️ {t("escalation.title")}<InfoHelpButton helpKey="escalationSteps" /></h2>
        <p className="flex flex-wrap items-center gap-1.5 text-sm text-muted">{t("escalation.hint")}<InfoHelpButton helpKey="mailSettings" /></p>
      </div>
      {error && <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200" role="alert">{error}</div>}
      {msg && <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" role="status">{msg}</div>}
      <fieldset disabled={!canWrite} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">{t("escalation.emailGestionnaire")}<input type="email" className={cls} value={form.emailGestionnaire} onChange={set("emailGestionnaire")} /></label>
          <label className="text-sm">{t("escalation.emailAstreinte")}<input type="email" className={cls} value={form.emailAstreinte} onChange={set("emailAstreinte")} /></label>
          <label className="text-sm">{t("escalation.emailDst")}<input type="email" className={cls} value={form.emailDst} onChange={set("emailDst")} /></label>
          <label className="text-sm">{t("escalation.emailDgs")}<input type="email" className={cls} value={form.emailDgs} onChange={set("emailDgs")} /></label>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-sm">{t("escalation.provider")}
            <select className={cls} value={form.mailProvider} onChange={set("mailProvider")}>
              {PROVIDERS.map((p) => <option key={p} value={p}>{t(`escalation.provider.${p}`)}</option>)}
            </select>
          </label>
          <label className="flex items-end gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-[#62a6a7]" checked={form.dryRun} onChange={set("dryRun")} />{t("escalation.dryRun")}<InfoHelpButton helpKey="dryRun" /></label>
          <label className="flex items-end gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-[#62a6a7]" checked={form.notificationsEnabled} onChange={set("notificationsEnabled")} />{t("escalation.notificationsEnabled")}</label>
        </div>
        {isSmtp && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">{t("escalation.smtpHost")}<input className={cls} value={form.smtpHost} onChange={set("smtpHost")} /></label>
            <label className="text-sm">{t("escalation.smtpPort")}<input type="number" min={0} max={65535} className={cls} value={form.smtpPort} onChange={set("smtpPort")} /></label>
            <label className="text-sm">{t("escalation.smtpTls")}
              <select className={cls} value={form.smtpTls} onChange={set("smtpTls")}>
                {TLS_MODES.map((m) => <option key={m} value={m}>{m.toUpperCase()}</option>)}
              </select>
            </label>
            <label className="text-sm">{t("escalation.smtpFrom")}<input type="email" className={cls} value={form.smtpFrom} onChange={set("smtpFrom")} /></label>
            <label className="text-sm">{t("escalation.smtpUsername")}<input className={cls} value={form.smtpUsername} onChange={set("smtpUsername")} autoComplete="username" /></label>
            <label className="text-sm">{t("escalation.smtpPassword")}<input type="password" className={cls} value={password} placeholder={t("escalation.smtpPasswordHint")} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" /></label>
          </div>
        )}
      </fieldset>
      {!canWrite && <p className="text-xs text-muted">{t("escalation.readOnlyHint")}</p>}
      <div className="flex flex-wrap gap-2">
        <button className={btnPrimary} disabled={busy || !canWrite} onClick={() => void save()}>{t("common.save")}</button>
        <button className={btnGhost} disabled={busy || !canWrite} onClick={() => void test()}>✉️ {t("escalation.test")}</button>
      </div>
    </section>
  );
}
