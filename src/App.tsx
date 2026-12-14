import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { api, type AuthSession, type ConnectionProfile } from "./lib/api";
import { setLanguage } from "./lib/i18n";
import { useTheme, type ThemeMode } from "./lib/theme";
import AdminUsers from "./components/AdminUsers";
import EntraForm from "./components/EntraForm";
import LocalForm from "./components/LocalForm";
import PostgresForm from "./components/PostgresForm";
import Workspace from "./components/Workspace";
import type { StoreCtx } from "./types/fleet-adapter";

type Mode = "local" | "postgres" | "entra";
const emptyProfile = (): ConnectionProfile => ({ id: "default", name: "default", kind: "postgres", host: "localhost", port: 5432, database: "nexusfleet", username: "postgres", sslMode: "require", tenantId: null, clientId: null, siteUrl: null });

export default function App() {
  const { t, i18n } = useTranslation();
  const { theme, setTheme } = useTheme();
  const [mode, setMode] = useState<Mode>("local");
  const [session, setSession] = useState<AuthSession | null>(null);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [needsFirstAdmin, setNeedsFirstAdmin] = useState(false);
  const [, setBusy] = useState(false);
  const [profile, setProfile] = useState<ConnectionProfile>(emptyProfile);

  useEffect(() => { api.getStatus().then((s) => setNeedsFirstAdmin(s.needsFirstAdmin)).catch(() => undefined); }, []);
  const modes: { id: Mode; icon: string }[] = [{ id: "local", icon: "🔒" }, { id: "postgres", icon: "🗄️" }, { id: "entra", icon: "☁️" }];
  const sel = "rounded-lg border border-border bg-transparent px-2 py-1";
  const ctx: StoreCtx = { mode: session?.mode ?? mode, profile: session && session.mode !== "local" ? profile : null, session };

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-6 py-4">
        <div><h1 className="text-2xl font-bold">{t("app.name")}</h1><p className="text-sm text-muted">{t("app.tagline")}</p></div>
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted">{t("lang.label")}</span>
          <select className={sel} value={i18n.language} onChange={(e) => setLanguage(e.target.value)}><option value="fr">{t("lang.fr")}</option><option value="en">{t("lang.en")}</option></select>
          <span className="text-sm text-muted">{t("theme.label")}</span>
          <select className={sel} value={theme} onChange={(e) => setTheme(e.target.value as ThemeMode)}><option value="light">{t("theme.light")}</option><option value="dark">{t("theme.dark")}</option><option value="system">{t("theme.system")}</option></select>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">
        {session ? (
          <div className="space-y-6">
            <div className="no-print rounded-2xl border border-border bg-card p-5 shadow">
              <h2 className="text-xl font-semibold">{t("session.welcome")}, {session.username}</h2>
              <p className="text-muted">{t("session.role")}: {t(`roles.${session.role}`)} · {t("status.modeActive")}: {session.mode}</p>
              <button onClick={() => setSession(null)} className="mt-4 rounded-lg border border-border px-4 py-2">{t("common.logout")}</button>
            </div>
            {session.role === "Admin" && session.mode === "local" && <AdminUsers actorId={session.userId} onError={setError} />}
            <Workspace ctx={ctx} />
          </div>
        ) : (
          <>
            <div className="mb-6 grid gap-4 md:grid-cols-3">
              {modes.map((m) => (
                <button key={m.id} onClick={() => { setMode(m.id); setProfile({ ...profile, kind: m.id }); setError(""); }} className={`rounded-2xl border p-5 text-left shadow ${mode === m.id ? "border-accent bg-card ring-2 ring-accent" : "border-border bg-card"}`}>
                  <div className="mb-2 text-2xl">{m.icon}</div><h3 className="font-semibold">{t(`modes.${m.id}.title`)}</h3><p className="mt-1 text-sm text-muted">{t(`modes.${m.id}.desc`)}</p>
                </button>
              ))}
            </div>
            {error && <div className="mb-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-red-800 dark:bg-red-950 dark:text-red-200" role="alert">{error}</div>}
            {info && <div className="mb-4 break-all rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">{info}</div>}
            {mode === "local" && <LocalForm needsFirstAdmin={needsFirstAdmin} onSession={(s) => { setSession(s); setNeedsFirstAdmin(false); }} onError={setError} setBusy={setBusy} />}
            {mode === "postgres" && <PostgresForm profile={profile} setProfile={setProfile} onInfo={setInfo} onError={setError} onSession={setSession} />}
            {mode === "entra" && <EntraForm profile={profile} setProfile={setProfile} onInfo={setInfo} onError={setError} onSession={setSession} />}
          </>
        )}
      </main>
      <footer className="border-t border-border px-6 py-2 text-sm text-muted">{t("app.name")} v0.3.0 · {t("status.modeActive")}: <strong className="text-fg">{session ? session.mode : mode}</strong> · {session ? t("status.connected") : mode === "local" ? t("status.offline") : t("status.ready")}</footer>
    </div>
  );
}
