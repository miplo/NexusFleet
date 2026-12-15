import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DownloadEvent, Update } from "@tauri-apps/plugin-updater";
import packageJson from "../../package.json";

/**
 * Tests de l'auto-updater signé (`src/lib/updater.ts`, V1.0.2) :
 * vérification silencieuse au démarrage (jamais bloquante hors-ligne),
 * progression du téléchargement (Started/Progress/Finished) et ordre strict
 * sauvegarde du coffre → téléchargement/installation → redémarrage.
 * Les plugins Tauri et l'IPC `backup_vault_before_update` sont mockés.
 */
const mocks = vi.hoisted(() => ({
  check: vi.fn(),
  getVersion: vi.fn(),
  relaunch: vi.fn(),
  backup: vi.fn(),
}));

vi.mock("@tauri-apps/plugin-updater", () => ({ check: mocks.check }));
vi.mock("@tauri-apps/api/app", () => ({ getVersion: mocks.getVersion }));
vi.mock("@tauri-apps/plugin-process", () => ({ relaunch: mocks.relaunch }));
vi.mock("./api", () => ({
  backupVaultBeforeUpdate: mocks.backup,
  errMsg: (e: unknown) => (e instanceof Error ? e.message : String(e)),
}));

import {
  FALLBACK_APP_VERSION,
  createDownloadTracker,
  fmtBytes,
  installAvailableUpdate,
  loadAppVersion,
  silentCheckForUpdate,
  type DownloadProgress,
} from "./updater";

function makeUpdate(events: DownloadEvent[]) {
  const downloadAndInstall = vi.fn(async (cb: (event: DownloadEvent) => void) => {
    for (const event of events) cb(event);
  });
  const update = { version: "1.2.0", body: "Notes v1.2.0", downloadAndInstall } as unknown as Update;
  return { update, downloadAndInstall };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("silentCheckForUpdate (vérification silencieuse au démarrage)", () => {
  it("retourne la mise à jour détectée par check()", async () => {
    const { update } = makeUpdate([]);
    mocks.check.mockResolvedValue(update);
    const result = await silentCheckForUpdate();
    expect(mocks.check).toHaveBeenCalledTimes(1);
    expect(result.update).toBe(update);
    expect(result.error).toBe("");
  });

  it("retourne update=null et le message d'erreur quand check() échoue (hors-ligne)", async () => {
    mocks.check.mockRejectedValue(new Error("network unreachable"));
    const result = await silentCheckForUpdate();
    expect(result.update).toBeNull();
    expect(result.error).toBe("network unreachable");
  });

  it("ne jette jamais, même si check() rejette une valeur non-Error", async () => {
    mocks.check.mockRejectedValue("endpoint injoignable");
    await expect(silentCheckForUpdate()).resolves.toEqual({ update: null, error: "endpoint injoignable" });
  });
});

describe("version installée dynamique (getVersion / repli package.json)", () => {
  it("FALLBACK_APP_VERSION = version de package.json (alignée bundle Tauri)", () => {
    expect(FALLBACK_APP_VERSION).toBe(packageJson.version);
    expect(FALLBACK_APP_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("loadAppVersion résout getVersion() une seule fois (promise mise en cache)", async () => {
    mocks.getVersion.mockResolvedValue("1.1.1");
    await expect(loadAppVersion()).resolves.toBe("1.1.1");
    await expect(loadAppVersion()).resolves.toBe("1.1.1");
    expect(mocks.getVersion).toHaveBeenCalledTimes(1);
  });
});

describe("createDownloadTracker (Started / Progress / Finished)", () => {
  it("accumule les chunks et calcule le pourcentage", () => {
    const tracker = createDownloadTracker();
    tracker.onEvent({ event: "Started", data: { contentLength: 1000 } });
    expect(tracker.snapshot()).toEqual({ downloaded: 0, contentLength: 1000, percent: 0 });
    tracker.onEvent({ event: "Progress", data: { chunkLength: 250 } });
    tracker.onEvent({ event: "Progress", data: { chunkLength: 250 } });
    expect(tracker.snapshot()).toEqual({ downloaded: 500, contentLength: 1000, percent: 50 });
    tracker.onEvent({ event: "Finished" });
    expect(tracker.snapshot()).toEqual({ downloaded: 1000, contentLength: 1000, percent: 100 });
  });

  it("pourcentage borné à 100 même si les chunks dépassent contentLength", () => {
    const tracker = createDownloadTracker();
    tracker.onEvent({ event: "Started", data: { contentLength: 100 } });
    tracker.onEvent({ event: "Progress", data: { chunkLength: 250 } });
    expect(tracker.snapshot().percent).toBe(100);
  });

  it("sans Started : pourcentage null, octets seuls suivis", () => {
    const tracker = createDownloadTracker();
    tracker.onEvent({ event: "Progress", data: { chunkLength: 100 } });
    expect(tracker.snapshot()).toEqual({ downloaded: 100, contentLength: null, percent: null });
    tracker.onEvent({ event: "Finished" });
    expect(tracker.snapshot()).toEqual({ downloaded: 100, contentLength: null, percent: null });
  });
});

describe("installAvailableUpdate (sauvegarde -> downloadAndInstall -> relaunch)", () => {
  it("mode Local : ordre strict backup -> téléchargement -> redémarrage, progression remontée", async () => {
    const order: string[] = [];
    const backupResult = {
      mode: "local",
      backupPath: "C:\\Users\\test\\AppData\\Roaming\\Nexus Fleet\\nexusfleet.nxdb.pre-update.bak",
      backedUp: true,
    };
    mocks.backup.mockImplementation(async () => {
      order.push("backup");
      return backupResult;
    });
    mocks.relaunch.mockImplementation(async () => {
      order.push("relaunch");
    });
    const { update, downloadAndInstall } = makeUpdate([
      { event: "Started", data: { contentLength: 200 } },
      { event: "Progress", data: { chunkLength: 100 } },
      { event: "Finished" },
    ]);
    const baseDownload = downloadAndInstall.getMockImplementation() as typeof downloadAndInstall;
    downloadAndInstall.mockImplementation(async (cb: (event: DownloadEvent) => void) => {
      order.push("download");
      await baseDownload(cb);
    });

    const progresses: DownloadProgress[] = [];
    const backups: unknown[] = [];
    const result = await installAvailableUpdate(update, "local", (p) => progresses.push(p), (b) => backups.push(b));

    expect(mocks.backup).toHaveBeenCalledWith("local");
    expect(order).toEqual(["backup", "download", "relaunch"]);
    expect(result).toEqual({ backup: backupResult, relaunched: true });
    expect(backups).toEqual([backupResult]);
    expect(progresses[progresses.length - 1]).toEqual({ downloaded: 200, contentLength: 200, percent: 100 });
  });

  it("mode PostgreSQL distant : statut propre sans blocage, l'installation continue", async () => {
    mocks.backup.mockResolvedValue({ mode: "postgres", backupPath: null, backedUp: false });
    mocks.relaunch.mockResolvedValue(undefined);
    const { update, downloadAndInstall } = makeUpdate([{ event: "Finished" }]);

    const result = await installAvailableUpdate(update, "postgres");

    expect(downloadAndInstall).toHaveBeenCalledTimes(1);
    expect(mocks.relaunch).toHaveBeenCalledTimes(1);
    expect(result.backup).toEqual({ mode: "postgres", backupPath: null, backedUp: false });
    expect(result.relaunched).toBe(true);
  });

  it("échec de la sauvegarde pré-update : installation abandonnée avant tout téléchargement", async () => {
    mocks.backup.mockRejectedValue(new Error("lecture coffre introuvable"));
    const { update, downloadAndInstall } = makeUpdate([]);

    await expect(installAvailableUpdate(update, "local")).rejects.toThrow("lecture coffre introuvable");
    expect(downloadAndInstall).not.toHaveBeenCalled();
    expect(mocks.relaunch).not.toHaveBeenCalled();
  });
});


describe("fmtBytes", () => {
  it("formate octets, Ko, Mo et borne les valeurs invalides", () => {
    expect(fmtBytes(0)).toBe("0 B");
    expect(fmtBytes(512)).toBe("512 B");
    expect(fmtBytes(1024)).toBe("1.0 KB");
    expect(fmtBytes(2.5 * 1024 * 1024)).toBe("2.5 MB");
    expect(fmtBytes(Number.NaN)).toBe("0 B");
    expect(fmtBytes(-1)).toBe("0 B");
  });
});
