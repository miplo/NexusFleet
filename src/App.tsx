import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { api, type AuthSession, type ConnectionProfile } from "./lib/api";
import LanguageSwitch from "./components/LanguageSwitch";
import ThemeSwitch from "./components/ThemeSwitch";
import EntraForm from "./components/EntraForm";
import LocalForm from "./components/LocalForm";
import PostgresForm from "./components/PostgresForm";
import Workspace from "./components/Workspace";
import NotificationCenter from "./components/NotificationCenter";
import ReadmeModal from "./components/ReadmeModal";
import Logo from "./components/Logo";
import type { StoreCtx } from "./types/fleet-adapter";
import { normalizeRole } from "./types/fleet-adapter";
import { loadSeenNotifications, saveSeenNotifications, type FleetNotification } from "./lib/notifications";
import InfoHelpButton from "./components/InfoHelpButton";
import UpdateModal from "./components/UpdateModal";
// V1.0.2 : vérification silencieuse des mises à jour signées au démarrage (miroir du panneau Administration → À propos).
import { loadAppVersion, silentCheckForUpdate, useAppVersion } from "./lib/updater";
import type { Update } from "@tauri-apps/plugin-updater";

type Mode = "local" | "postgres" | "entra";
const emptyProfile = (): ConnectionProfile => ({ id: "default", name: "default", kind: "postgres", host: "localhost", port: 5432, database: "nexusfleet", username: "postgres", sslMode: "require", tenantId: null, clientId: null, siteUrl: null });

export default function App() {
  // V1.1.0 : version installée dynamique (getVersion() Tauri, repli package.json) — barre d'état basse + bouton mises à jour.
  const appVersion = useAppVersion();
  const { t } = useTranslation();
  const [mode, setMode] = useState<Mode>("local");
  const [session, setSession] = useState<AuthSession | null>(null);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [needsFirstAdmin, setNeedsFirstAdmin] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [, setBusy] = useState(false);
  const [profile, setProfile] = useState<ConnectionProfile>(emptyProfile);
  // V0.4.0 : centre de notifications (cloche) — notifications remontées par Workspace, « lu » persisté par utilisateur.
  const [notifications, setNotifications] = useState<FleetNotification[]>([]);
  const [seenIds, setSeenIds] = useState<Set<string>>(new Set());
  const [navigateRequest, setNavigateRequest] = useState<{ view: string; nonce: number } | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [profileRevision, setProfileRevision] = useState(0);
  // V1.0.2 : mise à jour détectée au démarrage (silencieuse) — pastille en barre supérieure + modale floutée.
  const [availableUpdate, setAvailableUpdate] = useState<Update | null>(null);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  useEffect(() => { api.getStatus().then((s) => setNeedsFirstAdmin(s.needsFirstAdmin)).catch((e) => setError(e instanceof Error ? e.message : String(e))); }, []);
  // V1.0.2 : vérification silencieuse au démarrage — jamais bloquante (hors-ligne, endpoint
  // injoignable ou clé publique pas encore renseignée : check() est encapsulé dans un try/catch).
  useEffect(() => {
    let cancelled = false;
    void silentCheckForUpdate().then(({ update }) => {
      if (!cancelled && update) setAvailableUpdate(update);
    });
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    setNotifications([]);
    setSeenIds(loadSeenNotifications(session?.userId ?? "anon"));
  }, [session?.userId]);

  const modes: { id: Mode; icon: string }[] = [{ id: "local", icon: "🔒" }, { id: "postgres", icon: "🗄️" }, { id: "entra", icon: "☁️" }];
  // V0.4.1 : ctx mémoïsé sur les primitives (session/mode/profile) — identité stable entre rendus,
  // afin d'éviter les rechargements en boucle des vues (ex. liste Administration).
  const ctx = useMemo<StoreCtx>(
    () => ({ mode: session?.mode ?? mode, profile: session && session.mode !== "local" ? profile : null, session }),
    [session, mode, profile],
  );

  const handleNotifications = useCallback((items: FleetNotification[]) => setNotifications(items), []);
  const markAllRead = useCallback(() => {
    setSeenIds((prev) => {
      const next = new Set<string>([...prev, ...notifications.map((n) => n.id)]);
      saveSeenNotifications(session?.userId ?? "anon", next);
      return next;
    });
  }, [notifications, session?.userId]);
  const handleNavigate = useCallback((view: string) => setNavigateRequest({ view, nonce: Date.now() }), []);
  const handleLogout = useCallback(() => { void api.logout().catch(() => undefined); setSession(null); setNotifications([]); }, []);
  // V1.0.2 : vérification manuelle à la demande (pastille / bouton « Vérifier les mises à jour »).
  const handleCheckUpdates = useCallback(async () => {
    setCheckingUpdate(true);
    try {
      const { update, error } = await silentCheckForUpdate();
      if (update) {
        setAvailableUpdate(update);
        setShowUpdateModal(true);
      } else {
        setInfo(error ? t("updater.checkingFailed") : t("updater.upToDate", { version: await loadAppVersion() }));
      }
    } finally {
      setCheckingUpdate(false);
    }
  }, [t]);
  const handleProfileSaved = useCallback((displayName: string) => {
    setSession((s) => (s ? { ...s, username: displayName } : s));
    setProfileRevision((n) => n + 1);
  }, []);
  const footerBadges = useMemo(() => (session ? (
    <span className="flex flex-wrap items-center gap-2">
      <span className="rounded-full bg-accent/10 px-2.5 py-0.5 text-xs font-medium text-fg">{t("session.role")}: {t(`roles.${normalizeRole(session.role) ?? session.role}`)}</span>
      <span className="rounded-full bg-accent/10 px-2.5 py-0.5 text-xs font-medium text-fg">{t("status.modeActive")}: {session.mode}</span>
    </span>
  ) : null), [session, t]);

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden">
      <header className="z-30 flex w-full shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-white/20 bg-accent px-4 py-2.5 text-white shadow-sm">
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
            </div>
          )}
          <LanguageSwitch />
          <ThemeSwitch />
          {session && (
            <NotificationCenter
              notifications={notifications}
              seenIds={seenIds}
              onMarkAllRead={markAllRead}
              onNavigate={handleNavigate}
              onRefresh={() => setRefreshNonce((n) => n + 1)}
            />
          )}
          {/* V1.0.2 : pastille / bouton « Mise à jour vX.Y.Z disponible » en barre supérieure. */}
          {availableUpdate ? (
            <button
              type="button"
              onClick={() => setShowUpdateModal(true)}
              aria-label={t("updater.available", { version: availableUpdate.version })}
              title={t("updater.available", { version: availableUpdate.version })}
              className="flex items-center gap-1.5 rounded-full bg-amber-400 px-3 py-1.5 text-sm font-bold text-slate-900 shadow-sm transition hover:bg-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <span aria-hidden>⬆</span>
              <span>{t("updater.available", { version: availableUpdate.version })}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleCheckUpdates()}
              disabled={checkingUpdate}
              aria-label={t("updater.check")}
              title={`${t("updater.check")} — v${appVersion}`}
              className="flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1.5 text-sm font-medium text-white shadow-sm transition hover:bg-white/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-60"
            >
              <span aria-hidden>⬆</span>
              <span>{checkingUpdate ? t("updater.checking") : t("updater.check")}</span>
              <span className="text-xs text-white/80">v{appVersion}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowHelp(true)}
            aria-label={t("help.open")}
            title={t("help.open")}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20 text-base font-bold text-white shadow-sm transition hover:bg-white/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            ?
          </button>
          {session && (
            <button
              type="button"
              onClick={handleLogout}
              aria-label={t("auth.quit")}
              title={t("auth.quit")}
              className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-sm font-bold text-fg shadow-sm transition hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
            >
              <span>{t("auth.quit")}</span>
              <span aria-hidden className="font-bold text-red-500">✕</span>
            </button>
          )}
        </div>
      </header>
      {showHelp && <ReadmeModal onClose={() => setShowHelp(false)} />}
      {/* V1.0.2 : retour visible connecté ou non de la vérification manuelle des mises à jour
          (les bannières info/error du bas d'écran de connexion ne sont rendues que déconnecté). */}
      {info && session && (
        <div className="flex shrink-0 items-start gap-3 border-b border-emerald-300 bg-emerald-50 px-4 py-2 text-sm text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100" role="status">
          <span className="min-w-0 flex-1">{info}</span>
          <button
            type="button"
            aria-label={t("toast.close")}
            title={t("toast.close")}
            onClick={() => setInfo("")}
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-lg font-bold leading-none hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            ×
          </button>
        </div>
      )}
      {showUpdateModal && availableUpdate && (
        <UpdateModal
          update={availableUpdate}
          mode={session?.mode ?? mode}
          onClose={() => setShowUpdateModal(false)}
        />
      )}
      <main className="flex min-h-0 w-full flex-1 overflow-hidden">
        {session ? (
          <div className="flex h-full min-h-0 w-full min-w-0 flex-1 flex-col">
            <Workspace
              key={profileRevision}
              ctx={ctx}
              onNotifications={handleNotifications}
              onNavigateRequest={navigateRequest}
              onProfileSaved={handleProfileSaved}
              refreshNonce={refreshNonce}
            />
          </div>
        ) : (
          <div className="mx-auto w-full max-w-5xl flex-1 overflow-y-auto px-6 py-8">
            <div className="mb-6 grid gap-4 md:grid-cols-3">
              {modes.map((m) => (
                <div key={m.id} className={`rounded-2xl border shadow ${mode === m.id ? "border-accent bg-card ring-2 ring-accent" : "border-border bg-card"}`}>
                  <button onClick={() => { setMode(m.id); setProfile({ ...profile, kind: m.id }); setError(""); }} className="block w-full p-5 text-left">
                    <div className="mb-2 text-2xl">{m.icon}</div><h3 className="font-semibold">{t(`modes.${m.id}.title`)}</h3><p className="mt-1 text-sm text-muted">{t(`modes.${m.id}.desc`)}</p>
                  </button>
                  <div className="flex justify-end px-3 pb-2"><InfoHelpButton helpKey="storageModes" /></div>
                </div>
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
      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-border px-6 py-2 text-sm text-muted">
        <span>{t("app.name")} v{appVersion} · {t("status.modeActive")}: <strong className="text-fg">{session ? session.mode : mode}</strong> · {session ? t("status.connected") : mode === "local" ? t("status.offline") : t("status.ready")}</span>
        {footerBadges}
      </footer>
    </div>
  );
}
