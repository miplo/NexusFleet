import { useCallback, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { Update } from "@tauri-apps/plugin-updater";
import ModalDialog from "./ModalDialog";
import { btnAdd, btnGhost } from "./ui";
import { fmtBytes, installAvailableUpdate, useAppVersion, type DownloadProgress } from "../lib/updater";
import { errMsg, type PreUpdateBackup } from "../lib/api";
import InfoHelpButton from "./InfoHelpButton";

type InstallState =
  | { phase: "idle" }
  | { phase: "installing"; progress: DownloadProgress }
  | { phase: "restarting" }
  | { phase: "error"; message: string };

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h4 className="mb-1 text-sm font-semibold">{title}</h4>
      {children}
    </div>
  );
}

/**
 * V1.0.2 — Modale « Mise à jour disponible » (floutée `backdrop-blur-md` via
 * `ModalDialog`) : version + notes de version GitHub, sauvegarde automatique du
 * coffre local avant installation, barre de progression temps réel
 * (`ChunkLength`/`ContentLength` via `DownloadEvent`), puis redémarrage propre.
 * La fermeture est bloquée pendant le téléchargement/l'installation.
 */
export default function UpdateModal({ update, mode, onClose }: { update: Update; mode: string; onClose: () => void }) {
  const appVersion = useAppVersion();
  const { t } = useTranslation();
  const [state, setState] = useState<InstallState>({ phase: "idle" });
  const [backup, setBackup] = useState<PreUpdateBackup | null>(null);
  const busy = state.phase === "installing" || state.phase === "restarting";

  const handleClose = useCallback(() => {
    if (!busy) onClose();
  }, [busy, onClose]);

  const handleInstall = async () => {
    setState({ phase: "installing", progress: { downloaded: 0, contentLength: null, percent: null } });
    // Drapeau local (l'état `backup` React serait stale dans le catch) : distingue un
    // échec de la sauvegarde pré-update d'un échec de téléchargement/installation.
    const backupDone = { value: false };
    try {
      const result = await installAvailableUpdate(
        update,
        mode,
        (p) => setState({ phase: "installing", progress: p }),
        (b) => {
          backupDone.value = true;
          setBackup(b);
        },
      );
      backupDone.value = true;
      setBackup(result.backup);
      setState({ phase: "restarting" });
    } catch (e) {
      const message = errMsg(e);
      // Échec dès la sauvegarde pré-update : la protection des données prime,
      // l'installation a été abandonnée avant tout téléchargement.
      setState({
        phase: "error",
        message: backupDone.value
          ? t("updater.downloadFailed", { error: message })
          : t("updater.backupFailed", { error: message }),
      });
    }
  };

  return (
    <ModalDialog title={t("updater.title")} onClose={handleClose}>
      <div className="space-y-4">
        <div className="space-y-1">
          <p className="text-base font-semibold">{t("updater.available", { version: update.version })}</p>
          <p className="text-sm text-muted">{t("updater.installedVersion", { version: appVersion })}</p>
          <p className="text-sm text-muted">{t("updater.newVersion", { version: update.version })}</p>
        </div>

        <Section title={t("updater.releaseNotes")}>
          {update.body && update.body.trim() !== "" ? (
            <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border bg-surface p-3 text-xs">{update.body}</pre>
          ) : (
            <p className="text-sm text-muted">{t("updater.noNotes")}</p>
          )}
        </Section>

        {state.phase === "installing" && (
          <div className="space-y-1" role="status" aria-label={t("updater.installing")}>
            <div
              className="h-2.5 w-full overflow-hidden rounded-full bg-surface"
              role="progressbar"
              aria-valuenow={state.progress.percent ?? undefined}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full bg-accent transition-all duration-150"
                style={{ width: `${state.progress.percent ?? 0}%` }}
              />
            </div>
            <p className="text-xs text-muted">
              {state.progress.contentLength != null
                ? t("updater.progress", {
                    downloaded: fmtBytes(state.progress.downloaded),
                    total: fmtBytes(state.progress.contentLength),
                    percent: state.progress.percent ?? 0,
                  })
                : t("updater.progressUnknown", { downloaded: fmtBytes(state.progress.downloaded) })}
            </p>
          </div>
        )}

        {backup && (
          <p className="text-sm text-emerald-700 dark:text-emerald-300" role="status">
            {backup.backupPath ? t("updater.backupDone", { path: backup.backupPath }) : t("updater.backupSkipped")}
          </p>
        )}
        {state.phase === "restarting" && (
          <p className="text-sm text-muted" role="status">{t("updater.restarting")}</p>
        )}
        {state.phase === "error" && (
          <p className="text-sm text-red-800 dark:text-red-200" role="alert">{state.message}</p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={btnAdd} disabled={busy} onClick={() => void handleInstall()}>
            {state.phase === "installing" ? t("updater.installing") : state.phase === "restarting" ? t("updater.restarting") : t("updater.install")}
          </button>
          <button type="button" className={btnGhost} disabled={busy} onClick={handleClose}>
            {t("updater.cancel")}
          </button>
          <span className="flex items-center gap-1.5 text-xs text-muted">
            {t("updater.laterHint")}
            <InfoHelpButton helpKey="autoUpdate" />
          </span>
        </div>
      </div>
    </ModalDialog>
  );
}
