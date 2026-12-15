import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api, type AuthSession } from "../lib/api";
import InfoHelpButton from "./InfoHelpButton";

export default function LocalForm({ needsFirstAdmin, onSession, onError, setBusy }: {
  needsFirstAdmin: boolean; onSession: (s: AuthSession) => void; onError: (m: string) => void; setBusy: (b: boolean) => void;
}) {
  const { t } = useTranslation();
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");

  const submit = async () => {
    setBusy(true); onError("");
    try {
      if (needsFirstAdmin) {
        const u = await api.createFirstAdmin(username, displayName, password);
        onSession({ userId: u.id, username: u.username, role: u.role, mode: "local", issuedAt: u.createdAt, expiresAt: u.createdAt });
      } else {
        onSession(await api.localLogin(username, password));
      }
    } catch (e) { onError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  const cls = "rounded-lg border border-border bg-transparent px-3 py-2";
  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow">
      <h2 className="mb-4 flex items-center gap-1.5 font-semibold">{needsFirstAdmin ? t("local.firstAdminTitle") : t("local.loginTitle")}<InfoHelpButton helpKey="storageModes" /></h2>
      {needsFirstAdmin && <p className="mb-4 text-sm text-muted">{t("local.firstAdminHint")}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <input className={cls} placeholder={t("common.username")} value={username} onChange={(e) => setUsername(e.target.value)} />
        {needsFirstAdmin && <input className={cls} placeholder={t("common.displayName")} value={displayName} onChange={(e) => setDisplayName(e.target.value)} />}
        <input type="password" className={cls} placeholder={t("common.password")} value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      <button onClick={submit} className="mt-4 rounded-lg bg-accent px-5 py-2 font-medium text-white">{t("common.connect")}</button>
    </section>
  );
}
