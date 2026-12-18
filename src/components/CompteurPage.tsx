import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { AppReferentials } from "../types/fleet";
import type { Row } from "./CrudTable";
import { btnAdd, btnGhost, selectedRowClass, strVal } from "./ui";
import { BUDGETS, SERVICES } from "../lib/schemas";
import { DEFAULT_COMPTEUR_SORT, distinctFilterOptions, mergeFilterOptions, nextSortState } from "../lib/tableSort";
import { FilterSelect, SortableColumnHeader, sortByKey, type SortState } from "./Sortable";
import TablePagination, { loadPageSize, type PageSize } from "./TablePagination";
import InfoHelpButton from "./InfoHelpButton";
import { BulkDeleteBar, RowCheckbox, SelectAllCheckbox } from "./BulkSelection";
import { BulkDeleteConfirmModal } from "./DeleteConfirmModal";
import { rowLabel } from "./ui";

/** Page dediee Compteur vehicules : recherche + tableau compteur uniquement (+ AJOUT COMPTEUR). */
export default function CompteurPage({ rows, refs, vehicleLabel, canWrite, onAdd, onImport, onEdit, onDelete, onBulkDelete }: {
  rows: Row[]; refs?: AppReferentials; vehicleLabel?: (r: Row) => string; canWrite: boolean;
  onAdd: () => void; onImport: () => void;
  onEdit: (r: Row) => void; onDelete: (r: Row) => void;
  onBulkDelete?: (rows: Row[]) => void;
}) {
  const { t, i18n } = useTranslation();
  const [search, setSearch] = useState("");
  const [site, setSite] = useState("");
  const [parking, setParking] = useState("");
  const [service, setService] = useState("");
  const [budget, setBudget] = useState("");
  const [dispo, setDispo] = useState("");
  const [sort, setSort] = useState<SortState | null>({ ...DEFAULT_COMPTEUR_SORT });
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkOpen, setBulkOpen] = useState(false);
  const storageKey = "compteur-page";
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(() => loadPageSize(storageKey));
  const onPageSizeChange = useCallback((size: PageSize) => { setPageSize(size); setPage(1); }, []);
  const onSort = (key: string) => setSort((cur) => nextSortState(cur, key));
  const q = search.trim().toLowerCase();
  const filtered = useMemo(() => {
    const list = rows.filter((r) =>
      (!site || String(r.siteRattachement ?? "") === site) &&
      (!parking || String(r.parking ?? "") === parking) &&
      (!service || String(r.service ?? "") === service) &&
      (!budget || String(r.budget ?? "") === budget) &&
      (!dispo || (r.disponible === true) === (dispo === "true")) &&
      (!q || [r.reference, r.refId, r.id, r.service, r.budget, r.siteRattachement, r.parking, vehicleLabel?.(r)].some((v) => String(v ?? "").toLowerCase().includes(q))),
    );
    return sortByKey(list, sort, i18n.language);
  }, [rows, site, parking, service, budget, dispo, q, sort, i18n.language, vehicleLabel]);
  const pageRows = useMemo(() => filtered.slice((page - 1) * pageSize, page * pageSize), [filtered, page, pageSize]);
  useEffect(() => { setPage(1); }, [site, parking, service, budget, dispo, search, sort]);
  const hasActiveFilter = search.trim() !== "" || site !== "" || parking !== "" || service !== "" || budget !== "" || dispo !== "";
  const resetFilters = () => { setSearch(""); setSite(""); setParking(""); setService(""); setBudget(""); setDispo(""); };
  // V1.1.1 — sélection multiple (réinitialisée à chaque changement de filtre/vue).
  const visibleIds = pageRows.map((r) => String(r.id ?? ""));
  const allSel = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));
  const someSel = visibleIds.some((id) => selectedIds.has(id));
  const toggleAll = (checked: boolean) => setSelectedIds((p) => { const n = new Set(p); for (const id of visibleIds) { if (checked) n.add(id); else n.delete(id); } return n; });
  const toggleOne = (id: string, checked: boolean) => setSelectedIds((p) => { const n = new Set(p); if (checked) n.add(id); else n.delete(id); return n; });
  useEffect(() => { setSelectedIds(new Set()); setBulkOpen(false); }, [search, site, parking, service, budget, dispo]);
  return (
    <section className="space-y-4">
      <div>
        <h2 className="flex items-center gap-1.5 text-lg font-semibold">{t("fleet.compteurTitle")}<InfoHelpButton helpKey="specsVsCompteur" /></h2>
        <p className="text-sm text-muted">{t("fleet.compteurHint")}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input className="w-64 rounded-lg border border-border bg-card px-3 py-2 text-sm" placeholder={t("common.search")} value={search} onChange={(e) => setSearch(e.target.value)} aria-label={t("common.search")} />
        <FilterSelect label={t("filters.site")} value={site} onChange={setSite} options={mergeFilterOptions(refs?.sitesRattachement ?? [], distinctFilterOptions(rows, "siteRattachement"))} allLabel={`${t("filters.all")} — ${t("filters.site")}`} />
        <FilterSelect label={t("quality.field.parking")} value={parking} onChange={setParking} options={mergeFilterOptions(refs?.parkings ?? [], distinctFilterOptions(rows, "parking"))} allLabel={`${t("filters.all")} — ${t("quality.field.parking")}`} />
        <FilterSelect label={t("filters.service")} value={service} onChange={setService} options={mergeFilterOptions(refs?.services ?? [...SERVICES], distinctFilterOptions(rows, "service"))} allLabel={`${t("filters.all")} — ${t("filters.service")}`} />
        <FilterSelect label={t("filters.budget")} value={budget} onChange={setBudget} options={mergeFilterOptions(refs?.budgets ?? [...BUDGETS], distinctFilterOptions(rows, "budget"))} allLabel={`${t("filters.all")} — ${t("filters.budget")}`} />
        <FilterSelect label={t("filters.availability")} value={dispo} onChange={setDispo} options={[{ value: "true", label: t("filters.available") }, { value: "false", label: t("filters.unavailable") }]} allLabel={`${t("filters.all")} — ${t("filters.availability")}`} />
        {hasActiveFilter && (
          <button type="button" className={btnGhost} onClick={resetFilters}>{t("filters.reset")}</button>
        )}
        <span className="text-sm text-muted" role="status">{t("filters.recordsShown", { shown: filtered.length, total: rows.length })}</span>
        <span className="ml-auto flex gap-2">
          <button className={btnAdd} disabled={!canWrite} onClick={onAdd}>{t("add.compteur")}</button>
          <button className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" onClick={onImport}>{t("import.open")}</button>
        </span>
      </div>
      {canWrite && <BulkDeleteBar count={selectedIds.size} onClear={() => setSelectedIds(new Set())} onDelete={() => setBulkOpen(true)} />}
      {bulkOpen && <BulkDeleteConfirmModal labels={rows.filter((r) => selectedIds.has(String(r.id ?? ""))).map(rowLabel)} onCancel={() => setBulkOpen(false)} onConfirm={() => { const sel = rows.filter((r) => selectedIds.has(String(r.id ?? ""))); setBulkOpen(false); setSelectedIds(new Set()); onBulkDelete?.(sel); }} />}
      <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow">
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b border-border text-muted">
            <th className="w-10 px-3 py-2"><SelectAllCheckbox checked={allSel} indeterminate={!allSel && someSel} onChange={toggleAll} label={t("bulk.selectAll")} /></th>
            <SortableColumnHeader label="Ref. ID" fieldKey="refId" sort={sort} onSort={onSort} />
            <SortableColumnHeader label={t("fleet.vehicle")} labelText={t("fleet.vehicle")} fieldKey="vehiculeSpecId" sort={sort} onSort={onSort} />
            <SortableColumnHeader label={t("filters.site")} fieldKey="siteRattachement" sort={sort} onSort={onSort} />
            <SortableColumnHeader label="Parking" fieldKey="parking" sort={sort} onSort={onSort} />
            <SortableColumnHeader label="Assurance" fieldKey="assurance" sort={sort} onSort={onSort} />
            <SortableColumnHeader label="Photo" fieldKey="photoUrl" sort={sort} onSort={onSort} />
            <SortableColumnHeader label={t("fleet.availability")} labelText={t("filters.availability")} fieldKey="disponible" sort={sort} onSort={onSort} helpKey="availability" />
            <SortableColumnHeader label="Service" fieldKey="service" sort={sort} onSort={onSort} />
            <SortableColumnHeader label={t("fleet.budget")} labelText={t("filters.budget")} fieldKey="budget" sort={sort} onSort={onSort} />
            <th className="px-3 py-2 text-right">{t("common.actions")}</th>
          </tr></thead>
          <tbody>
            {pageRows.map((r, i) => (
              <tr key={String(r.id ?? i)} className={`border-t border-border hover:bg-surface ${selectedRowClass(selectedIds.has(String(r.id ?? "")))}`}>
                <td className="px-3 py-2"><RowCheckbox checked={selectedIds.has(String(r.id ?? ""))} label={rowLabel(r)} onChange={(v) => toggleOne(String(r.id ?? ""), v)} /></td>
                <td className="px-3 py-2 font-medium">{strVal(r.reference ?? r.refId ?? r.id)}</td>
                <td className="px-3 py-2">{vehicleLabel?.(r) ?? strVal(r.vehiculeSpecId)}</td>
                <td className="px-3 py-2">{strVal(r.siteRattachement)}</td>
                <td className="px-3 py-2">{strVal(r.parking)}</td>
                <td className="px-3 py-2">{strVal(r.assurance)}</td>
                <td className="max-w-[180px] truncate px-3 py-2">{strVal(r.photoUrl)}</td>
                <td className="px-3 py-2">{r.disponible === true ? t("common.yes").toUpperCase() : r.disponible === false ? t("common.no").toUpperCase() : "—"}</td>
                <td className="px-3 py-2">{strVal(r.service)}</td>
                <td className="px-3 py-2">{strVal(r.budget)}</td>
                <td className="whitespace-nowrap px-3 py-2 text-right">
                  <button className={btnGhost} disabled={!canWrite} onClick={() => onEdit(r)}>✏️ {t("common.edit")}</button>{" "}
                  <button className={btnGhost} disabled={!canWrite} onClick={() => onDelete(r)}>🗑 {t("common.delete")}</button>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && <tr><td colSpan={11} className="px-3 py-6 text-center text-muted">{t("common.empty")}</td></tr>}
          </tbody>
          </table>
        </div>
      <TablePagination storageKey={storageKey} total={filtered.length} page={page} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={onPageSizeChange} />
    </section>
  );
}
