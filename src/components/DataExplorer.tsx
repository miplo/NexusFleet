import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { fleetSyncStatus, unifiedVehicles, errMsg, type ListSyncStatus, type UnifiedVehicle } from "../types/fleet-adapter";
import type { ConnectionProfile } from "../lib/api";

export default function DataExplorer({ mode, profile }: { mode: string; profile: ConnectionProfile | null }) {
  const { t } = useTranslation();
  const [status, setStatus] = useState<ListSyncStatus[]>([]);
  const [vehicles, setVehicles] = useState<UnifiedVehicle[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [s, v] = await Promise.all([fleetSyncStatus(mode, profile), unifiedVehicles(mode, profile)]);
      setStatus(s); setVehicles(v);
    } catch (e) { setError(errMsg(e)); } finally { setLoading(false); }
  }, [mode, profile]);
  useEffect(() => { void load(); }, [load]);
  const str = (v: unknown) => (typeof v === "string" && v ? v : "—");
  return (
    <section className="space-y-6">
      <div className="rounded-2xl border border-border bg-card p-5 shadow">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{t("explorer.title")}</h2>
          <button onClick={() => void load()} className="rounded-lg border border-border px-3 py-1 text-sm">{t("explorer.refresh")}</button>
        </div>
        {error && <div className="mb-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-red-800 dark:bg-red-950 dark:text-red-200" role="alert">{error}</div>}
        {loading ? <p className="text-sm text-muted">{t("common.loading")}</p> : (
          <ul className="divide-y divide-border">
            {status.map((s) => (
              <li key={s.listKey} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="font-medium">{s.title}</span>
                <span className="text-sm text-muted">{s.loaded ? `${s.count}` : t("explorer.notLoaded")}{s.message ? ` · ${s.message}` : ""}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="rounded-2xl border border-border bg-card p-5 shadow">
        <h2 className="mb-4 text-lg font-semibold">{t("explorer.vehicles")}</h2>
        {vehicles.length === 0 && !loading ? <p className="text-sm text-muted">{t("explorer.empty")}</p> : (
          <div className="overflow-x-auto"><table className="w-full text-left text-sm">
            <thead><tr className="text-muted"><th className="py-1 pr-3">{t("explorer.colRef")}</th><th className="py-1 pr-3">{t("explorer.colImmat")}</th><th className="py-1 pr-3">{t("explorer.colBrand")}</th><th className="py-1 pr-3">{t("explorer.colStatus")}</th><th className="py-1">{t("explorer.colService")}</th></tr></thead>
            <tbody>{vehicles.map((v, i) => (
              <tr key={i} className="border-t border-border">
                <td className="py-1 pr-3">{str(v.compteur?.refId ?? v.compteur?.id)}</td>
                <td className="py-1 pr-3">{str(v.specs?.immat)}</td>
                <td className="py-1 pr-3">{str(v.specs?.marque)}</td>
                <td className="py-1 pr-3">{str(v.specs?.statut)}</td>
                <td className="py-1">{str(v.compteur?.service)}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </div>
    </section>
  );
}
