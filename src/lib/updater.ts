import { check, type DownloadEvent, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { backupVaultBeforeUpdate, errMsg, type PreUpdateBackup } from "./api";

/** Version installée (pied de page + panneau À propos) — alignée sur package.json / Cargo.toml / tauri.conf.json. */
export const APP_VERSION = "1.0.2";

export interface UpdateCheckResult {
  update: Update | null;
  error: string;
}

/**
 * Vérification silencieuse au démarrage (V1.0.2) : `check()` dans un try/catch
 * strictement non bloquant — hors-ligne, endpoint injoignable ou clé publique
 * pas encore renseignée ne produisent aucun crash ni aucun message bloquant.
 */
export async function silentCheckForUpdate(): Promise<UpdateCheckResult> {
  try {
    return { update: await check(), error: "" };
  } catch (e) {
    return { update: null, error: errMsg(e) };
  }
}

export function fmtBytes(n: number): string {
  if (!Number.isFinite(n) || n < 0) return "0 B";
  if (n < 1024) return `${Math.round(n)} B`;
  const units = ["KB", "MB", "GB"];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${v.toFixed(1)} ${units[i]}`;
}

export interface DownloadProgress {
  downloaded: number;
  contentLength: number | null;
  percent: number | null;
}

/** Accumulateur de progression téléchargement (événements plugin-updater : Started/Progress/Finished). */
export function createDownloadTracker(): {
  onEvent: (event: DownloadEvent) => void;
  snapshot: () => DownloadProgress;
} {
  let downloaded = 0;
  let contentLength: number | null = null;
  return {
    onEvent(event) {
      if (event.event === "Started" && event.data.contentLength != null) {
        contentLength = event.data.contentLength;
      } else if (event.event === "Progress") {
        downloaded += event.data.chunkLength;
      } else if (event.event === "Finished" && contentLength != null) {
        downloaded = contentLength;
      }
    },
    snapshot(): DownloadProgress {
      return {
        downloaded,
        contentLength,
        percent: contentLength != null && contentLength > 0 ? Math.min(100, Math.round((downloaded / contentLength) * 100)) : null,
      };
    },
  };
}

export interface InstallUpdateResult {
  backup: PreUpdateBackup;
  /** `true` si `relaunch()` a été tenté (macOS/Linux). Sur Windows, l'installeur NSIS quitte et relance l'app : `downloadAndInstall` ne revient donc normalement pas. */
  relaunched: boolean;
}

/**
 * Installation d'une mise à jour déjà vérifiée (V1.0.2) :
 * 1) déclenchement de `backup_vault_before_update()` (snapshot `.nxdb.pre-update.bak`
 *    en mode Local, statut propre en PostgreSQL/Microsoft 365) ;
 * 2) `downloadAndInstall()` avec suivi de progression en temps réel ;
 * 3) redémarrage propre (`relaunch()`, requis macOS/Linux — Windows relance via l'installeur).
 * En cas d'échec de la sauvegarde, l'installation est ABANDONNÉE (données protégées d'abord).
 */
export async function installAvailableUpdate(
  update: Update,
  mode: string,
  onProgress?: (p: DownloadProgress) => void,
  onBackup?: (b: PreUpdateBackup) => void,
): Promise<InstallUpdateResult> {
  const backup = await backupVaultBeforeUpdate(mode);
  onBackup?.(backup);
  const tracker = createDownloadTracker();
  await update.downloadAndInstall((event) => {
    tracker.onEvent(event);
    onProgress?.(tracker.snapshot());
  });
  await relaunch();
  return { backup, relaunched: true };
}
