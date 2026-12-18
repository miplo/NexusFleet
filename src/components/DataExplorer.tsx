import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { fleetSyncStatus, unifiedVehicles, errMsg, type ListSyncStatus, type UnifiedVehicle } from "../types/fleet-adapter";
import type { ConnectionProfile } from "../lib/api";
import { SortableColumnHeader, type SortState } from "./Sortable";
import { compareCellValues, nextSortState } from "../lib/tableSort";
import TablePagination, { loadPageSize, type PageSize } from "./TablePagination";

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
  // V0.3.9 — tri chevrons du tableau parc unifié.
  const [sort, setSort] = useState<SortState | null>({ key: "ref", direction: "asc" });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(() => loadPageSize("data-explorer"));
  const onPageSizeChange = useCallback((size: PageSize) => { setPageSize(size); setPage(1); }, []);
  const onSort = (key: string) => setSort((cur) => nextSortState(cur, key));
  const sorted = useMemo(() => {
    if (!sort) return vehicles;
    const dir = sort.direction === "asc" ? 1 : -1;
    const val = (v: UnifiedVehicle): unknown => {
      switch (sort.key) {
        case "ref": return v.compteur?.refId ?? v.compteur?.id ?? "";
        case "immat": return v.specs?.immat ?? "";
        case "marque": return v.specs?.marque ?? "";
        case "statut": return v.specs?.statut ?? "";
        case "service": return v.compteur?.service ?? "";
        default: return "";
      }
    };
    return vehicles
      .map((v, i) => ({ v, i }))
      .sort((a, b) => compareCellValues(val(a.v), val(b.v)) * dir || a.i - b.i)
      .map((x) => x.v);
  }, [vehicles, sort]);
  const pageRows = sorted.slice((page - 1) * pageSize, page * pageSize);
  useEffect(() => { setPage(1); }, [sort]);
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
            <thead><tr className="text-muted">
              <SortableColumnHeader label={t("explorer.colRef")} labelText={t("explorer.colRef")} fieldKey="ref" sort={sort} onSort={onSort} className="py-1 pr-3" />
              <SortableColumnHeader label={t("explorer.colImmat")} labelText={t("explorer.colImmat")} fieldKey="immat" sort={sort} onSort={onSort} className="py-1 pr-3" />
              <SortableColumnHeader label={t("explorer.colBrand")} labelText={t("filters.brand")} fieldKey="marque" sort={sort} onSort={onSort} className="py-1 pr-3" />
              <SortableColumnHeader label={t("explorer.colStatus")} labelText={t("filters.status")} fieldKey="statut" sort={sort} onSort={onSort} className="py-1 pr-3" />
              <SortableColumnHeader label={t("explorer.colService")} labelText={t("filters.service")} fieldKey="service" sort={sort} onSort={onSort} className="py-1" />
            </tr></thead>
            <tbody>{pageRows.map((v, i) => (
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
        <TablePagination storageKey="data-explorer" total={sorted.length} page={page} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={onPageSizeChange} />
      </div>
    </section>
  );
}
