import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { errMsg, type User } from "../lib/api";
import { adminCtx, normalizeRole, type StoreCtx } from "../types/fleet-adapter";
import { changeMyPassword, getMyProfile, updateMyProfile } from "../lib/api";
import { btnAdd, btnGhost } from "./ui";

const cls = "w-full rounded-lg border border-border bg-card px-3 py-2 text-sm";
const opt = (v?: string | null) => (v && v.trim() !== "" ? v : null);

interface FormState {
  displayName: string;
  firstName: string;
  lastName: string;
  phone: string;
  serviceUnit: string;
  site: string;
  jobTitle: string;
  signatureNotes: string;
}

const toForm = (u: User): FormState => ({
  displayName: u.displayName ?? "",
  firstName: u.firstName ?? "",
  lastName: u.lastName ?? "",
  phone: u.phone ?? "",
  serviceUnit: u.serviceUnit ?? "",
  site: u.site ?? "",
  jobTitle: u.jobTitle ?? "",
  signatureNotes: u.signatureNotes ?? "",
});

const emptyForm = (): FormState => ({ displayName: "", firstName: "", lastName: "", phone: "", serviceUnit: "", site: "", jobTitle: "", signatureNotes: "" });

/** Page Profil utilisateur (V0.4.0) : consultation/édition self-service + changement de mot de passe local. */
export default function ProfilPage({ ctx, onProfileSaved }: { ctx: StoreCtx; onProfileSaved?: (u: User) => void }) {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [profile, setProfile] = useState<User | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [busy, setBusy] = useState(false);
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState("");

  const isSso = ctx.mode === "entra";
  const roleKey = profile ? `roles.${normalizeRole(profile.role) ?? profile.role}` : "";
  const loginId = profile?.email ?? profile?.username ?? ctx.session?.username ?? "";

  const load = async () => {
    setLoading(true);
    setLoadError("");
    try {
      const u = await getMyProfile(adminCtx(ctx));
      setProfile(u);
      setForm(toForm(u));
    } catch (e) {
      setLoadError(errMsg(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async () => {
    if (!form.displayName.trim()) {
      setError(t("profile.displayNameRequired"));
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const u = await updateMyProfile(adminCtx(ctx), {
        displayName: form.displayName.trim(),
        firstName: opt(form.firstName),
        lastName: opt(form.lastName),
        phone: opt(form.phone),
        serviceUnit: opt(form.serviceUnit),
        site: opt(form.site),
        jobTitle: opt(form.jobTitle),
        signatureNotes: opt(form.signatureNotes),
      });
      setProfile(u);
      setForm(toForm(u));
      setNotice(t("common.saved"));
      onProfileSaved?.(u);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const changePassword = async () => {
    setPwError("");
    if (!oldPassword || !newPassword) {
      setPwError(t("profile.passwordRequired"));
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError(t("admin.passwordMismatch"));
      return;
    }
    setPwBusy(true);
    try {
      await changeMyPassword(adminCtx(ctx), oldPassword, newPassword);
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setNotice(t("profile.passwordChanged"));
    } catch (e) {
      setPwError(errMsg(e));
    } finally {
      setPwBusy(false);
    }
  };

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">{t("profile.pageTitle")}</h2>
        <p className="text-sm text-muted">{t("profile.pageHint")}</p>
      </div>

      {loadError && <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200" role="alert">{loadError}</div>}
      {error && <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200" role="alert">{error}</div>}
      {notice && <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" role="status">{notice}</div>}

      {loading ? (
        <p className="text-sm text-muted">{t("common.loading")}</p>
      ) : (
        <>
          <div className="rounded-2xl border border-border bg-card p-5 shadow">
            <h3 className="mb-1 font-semibold">{t("profile.readOnlyTitle")}</h3>
            <p className="mb-4 text-xs text-muted">{t("profile.readOnlyHint")}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm">{t("profile.emailLogin")}
                <input className={cls} value={loginId} readOnly aria-readonly="true" />
              </label>
              <label className="text-sm">{t("session.role")}
                <input className={cls} value={profile ? t(roleKey) : ""} readOnly aria-readonly="true" />
              </label>
            </div>
          </div>


          <div className="rounded-2xl border border-border bg-card p-5 shadow">
            <h3 className="mb-4 font-semibold">{t("profile.editTitle")}</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm">{t("common.displayName")} *<input className={cls} value={form.displayName} disabled={isSso} onChange={(e) => setForm({ ...form, displayName: e.target.value })} /></label>
              <label className="text-sm">{t("profile.firstName")}<input className={cls} value={form.firstName} disabled={isSso} onChange={(e) => setForm({ ...form, firstName: e.target.value })} /></label>
              <label className="text-sm">{t("profile.lastName")}<input className={cls} value={form.lastName} disabled={isSso} onChange={(e) => setForm({ ...form, lastName: e.target.value })} /></label>
              <label className="text-sm">{t("profile.phone")}<input className={cls} value={form.phone} disabled={isSso} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
              <label className="text-sm">{t("profile.serviceUnit")}<input className={cls} value={form.serviceUnit} disabled={isSso} onChange={(e) => setForm({ ...form, serviceUnit: e.target.value })} /></label>
              <label className="text-sm">{t("profile.site")}<input className={cls} value={form.site} disabled={isSso} onChange={(e) => setForm({ ...form, site: e.target.value })} /></label>
              <label className="text-sm">{t("profile.jobTitle")}<input className={cls} value={form.jobTitle} disabled={isSso} onChange={(e) => setForm({ ...form, jobTitle: e.target.value })} /></label>
              <label className="text-sm sm:col-span-2">{t("profile.signatureNotes")}<textarea className={cls} rows={3} value={form.signatureNotes} disabled={isSso} onChange={(e) => setForm({ ...form, signatureNotes: e.target.value })} /></label>
            </div>
            {isSso && <p className="mt-3 text-xs text-muted">{t("profile.ssoReadOnly")}</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" className={btnAdd} disabled={busy || isSso} onClick={() => void save()}>{busy ? t("common.loading") : t("common.save")}</button>
              <button type="button" className={btnGhost} disabled={busy || !profile} onClick={() => { if (profile) setForm(toForm(profile)); }}>{t("common.cancel")}</button>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card p-5 shadow">
            <h3 className="mb-1 font-semibold">{t("profile.changePasswordTitle")}</h3>
            <p className="mb-4 text-xs text-muted">{t("profile.changePasswordHint")}</p>
            {pwError && <div className="mb-3 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200" role="alert">{pwError}</div>}
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="text-sm">{t("profile.oldPassword")}<input type="password" className={cls} value={oldPassword} disabled={isSso} onChange={(e) => setOldPassword(e.target.value)} autoComplete="current-password" /></label>
              <label className="text-sm">{t("profile.newPassword")}<input type="password" className={cls} value={newPassword} disabled={isSso} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" /></label>
              <label className="text-sm">{t("admin.confirmPassword")}<input type="password" className={cls} value={confirmPassword} disabled={isSso} onChange={(e) => setConfirmPassword(e.target.value)} autoComplete="new-password" /></label>
            </div>
            {isSso && <p className="mt-3 text-xs text-muted">{t("profile.ssoPasswordHint")}</p>}
            <div className="mt-4">
              <button type="button" className={btnAdd} disabled={pwBusy || isSso} onClick={() => void changePassword()}>{pwBusy ? t("common.loading") : t("profile.changePassword")}</button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
