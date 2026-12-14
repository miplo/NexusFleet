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
import ReadmeModal from "./components/ReadmeModal";
import Logo from "./components/Logo";
import type { StoreCtx } from "./types/fleet-adapter";
import { normalizeRole } from "./types/fleet-adapter";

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
  const [showHelp, setShowHelp] = useState(false);
  const [, setBusy] = useState(false);
  const [profile, setProfile] = useState<ConnectionProfile>(emptyProfile);

  useEffect(() => { api.getStatus().then((s) => setNeedsFirstAdmin(s.needsFirstAdmin)).catch(() => undefined); }, []);
  const modes: { id: Mode; icon: string }[] = [{ id: "local", icon: "🔒" }, { id: "postgres", icon: "🗄️" }, { id: "entra", icon: "☁️" }];
  const ctx: StoreCtx = { mode: session?.mode ?? mode, profile: session && session.mode !== "local" ? profile : null, session };

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden">
      <header className="sticky top-0 z-30 flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-white/20 bg-accent px-4 py-2.5 text-white shadow-sm">
        <div className="flex min-w-0 items-center gap-3">
          <Logo size={40} />
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold leading-tight">{t("app.name")}</h1>
            <p className="truncate text-xs text-white/80">{t("app.tagline")}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {session && (
            <div className="no-print flex items-center gap-2 text-sm">
              <span className="hidden lg:inline">{t("session.welcome")}, <strong>{session.username}</strong></span>
              <span className="hidden rounded-full bg-white/20 px-2.5 py-1 text-xs font-medium md:inline">{t("session.role")}: {t(`roles.${normalizeRole(session.role) ?? session.role}`)}</span>
              <span className="hidden rounded-full bg-white/20 px-2.5 py-1 text-xs font-medium md:inline">{t("status.modeActive")}: {session.mode}</span>
              <button onClick={() => setSession(null)} className="rounded-lg bg-slate-900/25 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-900/40 focus-visible:ring-2 focus-visible:ring-white">{t("common.logout")}</button>
            </div>
          )}
          <label className="flex items-center gap-1.5 text-sm text-white/90"><span className="text-white/80">{t("lang.label")}</span>
            <select aria-label={t("lang.label")} className="rounded-lg border border-white/40 bg-white px-2 py-1 text-fg" value={i18n.language} onChange={(e) => setLanguage(e.target.value)}><option value="fr">{t("lang.fr")}</option><option value="en">{t("lang.en")}</option></select>
          </label>
          <label className="flex items-center gap-1.5 text-sm text-white/90"><span className="text-white/80">{t("theme.label")}</span>
            <select aria-label={t("theme.label")} className="rounded-lg border border-white/40 bg-white px-2 py-1 text-fg" value={theme} onChange={(e) => setTheme(e.target.value as ThemeMode)}><option value="light">{t("theme.light")}</option><option value="dark">{t("theme.dark")}</option><option value="system">{t("theme.system")}</option></select>
          </label>
          <button
            type="button"
            onClick={() => setShowHelp(true)}
            aria-label={t("help.open")}
            title={t("help.open")}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20 text-base font-bold text-white shadow-sm transition hover:bg-white/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            ?
          </button>
        </div>
      </header>
      {showHelp && <ReadmeModal onClose={() => setShowHelp(false)} />}
      <main className="w-full min-w-0 flex-1 overflow-y-auto">
        {session ? (
          <div className="flex h-full w-full min-w-0 flex-col">
            {normalizeRole(session.role) === "Admin" && session.mode === "local" && <div className="px-4 pt-4"><AdminUsers actorId={session.userId} onError={setError} /></div>}
            <Workspace ctx={ctx} />
          </div>
        ) : (
          <div className="mx-auto w-full max-w-5xl px-6 py-8">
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
          </div>
        )}
      </main>
      <footer className="border-t border-border px-6 py-2 text-sm text-muted">{t("app.name")} v0.3.4 · {t("status.modeActive")}: <strong className="text-fg">{session ? session.mode : mode}</strong> · {session ? t("status.connected") : mode === "local" ? t("status.offline") : t("status.ready")}</footer>
    </div>
  );
}
