import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { UnifiedVehicle } from "../types/fleet";
import { CATEGORIES, ENERGIES, STATUTS_VEHICULE, TYPES_VEHICULE } from "../lib/schemas";
import type { Row } from "./CrudTable";
import { btnAdd, btnGhost, dot, selectedRowClass, strVal } from "./ui";
import { vehicleColor } from "../lib/business";
import { DEFAULT_REFERENCE_SORT, distinctFilterOptions, mergeFilterOptions } from "../lib/tableSort";
import TablePagination, { loadPageSize, type PageSize } from "./TablePagination";
import { FilterSelect, SortableColumnHeader, sortByKey, type SortState } from "./Sortable";
import { nextSortState } from "../lib/tableSort";
import SpecsDetail from "./SpecsDetail";
import InfoHelpButton from "./InfoHelpButton";
import { BulkDeleteBar, RowCheckbox, SelectAllCheckbox } from "./BulkSelection";
import { BulkDeleteConfirmModal } from "./DeleteConfirmModal";
import { rowLabel } from "./ui";

/** Page Parc vehicules (V0.4.1) : en-tête + boutons + filtres + tableau Specs uniquement (+ AJOUT VEHICULE).
 *  KPIs et graphiques : exclusivement sur le Tableau de bord (plus de doublon ici). */
export default function VehicleSpecsPage({ vehicles, specs, canWrite, onAdd, onImport, onEdit, onDelete, onBulkDelete }: {
  vehicles: UnifiedVehicle[]; specs: Row[];
  canWrite: boolean; onAdd: () => void; onImport: () => void; onEdit: (r: Row) => void; onDelete: (r: Row) => void;
  onBulkDelete?: (rows: Row[]) => void;
}) {
  const { t, i18n } = useTranslation();
  const [search, setSearch] = useState("");
  const [cat, setCat] = useState("");
  const [energy, setEnergy] = useState("");
  const [typeVeh, setTypeVeh] = useState("");
  const [statut, setStatut] = useState("");
  const [brand, setBrand] = useState("");
  const [sort, setSort] = useState<SortState | null>({ ...DEFAULT_REFERENCE_SORT });
  const onSort = (key: string) => setSort((cur) => nextSortState(cur, key));
  const storageKey = "vehicle-specs";
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(() => loadPageSize(storageKey));
  const onPageSizeChange = useCallback((size: PageSize) => { setPageSize(size); setPage(1); }, []);
  const [selected, setSelected] = useState<Row | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkOpen, setBulkOpen] = useState(false);
  const q = search.trim().toLowerCase();
  const filtered = useMemo(() => {
    const rows = specs.filter((s) =>
      (!cat || s.categorie === cat) && (!energy || s.energie === energy) &&
      (!typeVeh || s.typeVehicule === typeVeh) && (!statut || s.statut === statut) &&
      (!brand || s.marque === brand) &&
      (!q || [s.reference, s.titre, s.immat, s.marque, s.version, s.numSerie].some((v) => String(v ?? "").toLowerCase().includes(q))),
    );
    return sortByKey(rows, sort, i18n.language);
  }, [specs, cat, energy, typeVeh, statut, brand, q, sort, i18n.language]);
  const pageRows = useMemo(() => filtered.slice((page - 1) * pageSize, page * pageSize), [filtered, page, pageSize]);
  useEffect(() => { setPage(1); }, [cat, energy, typeVeh, statut, brand, search, sort]);
  const hasActiveFilter = search.trim() !== "" || cat !== "" || energy !== "" || typeVeh !== "" || statut !== "" || brand !== "";
  const resetFilters = () => { setSearch(""); setCat(""); setEnergy(""); setTypeVeh(""); setStatut(""); setBrand(""); };
  // V1.1.1 — sélection multiple (réinitialisée à chaque changement de vue/filtre).
  const visibleIds = pageRows.map((r) => String(r.id ?? ""));
  const allSel = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));
  const someSel = visibleIds.some((id) => selectedIds.has(id));
  const toggleAll = (checked: boolean) => setSelectedIds((p) => { const n = new Set(p); for (const id of visibleIds) { if (checked) n.add(id); else n.delete(id); } return n; });
  const toggleOne = (id: string, checked: boolean) => setSelectedIds((p) => { const n = new Set(p); if (checked) n.add(id); else n.delete(id); return n; });
  useEffect(() => { setSelectedIds(new Set()); setBulkOpen(false); }, [cat, energy, typeVeh, statut, brand, search]);
  const byId = new Map(vehicles.map((v) => [String(v.specs?.id ?? ""), v]));
  return (
    <section className="space-y-5">
      <div>
        <h2 className="flex items-center gap-1.5 text-lg font-semibold">{t("fleet.specsTitle")}<InfoHelpButton helpKey="specsVsCompteur" /></h2>
        <p className="text-sm text-muted">{t("fleet.specsHint")}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input className="w-72 rounded-lg border border-border bg-card px-3 py-2 text-sm" placeholder={t("filters.search")} value={search} onChange={(e) => setSearch(e.target.value)} aria-label={t("common.search")} />
        <FilterSelect label={t("filters.category")} value={cat} onChange={setCat} options={mergeFilterOptions([...CATEGORIES], distinctFilterOptions(specs, "categorie"))} allLabel={`${t("filters.all")} — ${t("filters.category")}`} />
        <FilterSelect label={t("filters.energy")} value={energy} onChange={setEnergy} options={mergeFilterOptions([...ENERGIES], distinctFilterOptions(specs, "energie"))} allLabel={`${t("filters.all")} — ${t("filters.energy")}`} />
        <FilterSelect label={t("filters.vehicleType")} value={typeVeh} onChange={setTypeVeh} options={mergeFilterOptions([...TYPES_VEHICULE], distinctFilterOptions(specs, "typeVehicule"))} allLabel={`${t("filters.all")} — ${t("filters.vehicleType")}`} />
        <FilterSelect label={t("filters.status")} value={statut} onChange={setStatut} options={mergeFilterOptions([...STATUTS_VEHICULE], distinctFilterOptions(specs, "statut"))} allLabel={`${t("filters.all")} — ${t("filters.status")}`} />
        <FilterSelect label={t("filters.brand")} value={brand} onChange={setBrand} options={distinctFilterOptions(specs, "marque")} allLabel={`${t("filters.all")} — ${t("filters.brand")}`} />
        {hasActiveFilter && (
          <button type="button" className={btnGhost} onClick={resetFilters}>{t("filters.reset")}</button>
        )}
        <span className="text-sm text-muted" role="status">{t("filters.vehiclesShown", { shown: filtered.length, total: specs.length })}</span>
        <span className="ml-auto flex gap-2">
          <button className={btnAdd} disabled={!canWrite} onClick={onAdd}>{t("add.specs")}</button>
          <button className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" onClick={onImport}>{t("import.open")}</button>
        </span>
      </div>
      {canWrite && <BulkDeleteBar count={selectedIds.size} onClear={() => setSelectedIds(new Set())} onDelete={() => setBulkOpen(true)} />}
      {bulkOpen && <BulkDeleteConfirmModal labels={specs.filter((r) => selectedIds.has(String(r.id ?? ""))).map(rowLabel)} onCancel={() => setBulkOpen(false)} onConfirm={() => { setBulkOpen(false); setSelectedIds(new Set()); onBulkDelete?.(specs.filter((r) => selectedIds.has(String(r.id ?? "")))); }} />}
      <SpecsTable rows={pageRows} byId={byId} canWrite={canWrite} onEdit={onEdit} onDelete={onDelete} onSelect={setSelected} sort={sort} onSort={onSort}
        selectedIds={selectedIds} allSelected={allSel} someSelected={someSel} onToggleAll={toggleAll} onToggleOne={toggleOne} />
      <TablePagination storageKey={storageKey} total={filtered.length} page={page} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={onPageSizeChange} />
      {selected && <SpecsDetail row={selected} onClose={() => setSelected(null)} />}
    </section>
  );
}

function SpecsTable({ rows, byId, canWrite, onEdit, onDelete, onSelect, sort, onSort, selectedIds, allSelected, someSelected, onToggleAll, onToggleOne }: {
  rows: Row[]; byId: Map<string, UnifiedVehicle>; canWrite: boolean;
  onEdit: (r: Row) => void; onDelete: (r: Row) => void; onSelect: (r: Row) => void;
  sort: SortState | null; onSort: (key: string) => void;
  selectedIds: Set<string>; allSelected: boolean; someSelected: boolean;
  onToggleAll: (checked: boolean) => void; onToggleOne: (id: string, checked: boolean) => void;
}) {
  const { t } = useTranslation();
  const th = "px-3 py-2";
  // Tri de la colonne État sur la couleur calculée (vert → orange → rouge → bleu).
  const sorted = useMemo(() => {
    if (!sort || sort.key !== "__state") return rows;
    const rank: Record<string, number> = { green: 0, orange: 1, red: 2, blue: 3 };
    const dir = sort.direction === "asc" ? 1 : -1;
    return rows
      .map((s, i) => ({
        s, i,
        c: vehicleColor(byId.get(String(s.id ?? "")) ?? { specs: s as never, compteur: null }, [], []),
      }))
      .sort((a, b) => (rank[a.c] - rank[b.c]) * dir || a.i - b.i)
      .map((x) => x.s);
  }, [rows, sort, byId]);
  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow">
      <table className="w-full text-left text-sm">
        <thead><tr className="border-b border-border text-muted">
          <th className="w-10 px-3 py-2"><SelectAllCheckbox checked={allSelected} indeterminate={!allSelected && someSelected} onChange={onToggleAll} label={t("bulk.selectAll")} /></th>
          <SortableColumnHeader label={t("fleet.reference")} labelText={t("fleet.reference")} fieldKey="reference" sort={sort} onSort={onSort} className={th} />
          <SortableColumnHeader label={t("fleet.state")} labelText={t("fleet.state")} fieldKey="__state" sort={sort} onSort={onSort} className={th} helpKey="compliance" />
          <SortableColumnHeader label={t("explorer.colImmat")} labelText={t("explorer.colImmat")} fieldKey="immat" sort={sort} onSort={onSort} className={th} />
          <SortableColumnHeader label="Titre / ID" fieldKey="titre" sort={sort} onSort={onSort} className={th} />
          <SortableColumnHeader label={t("fleet.category")} labelText={t("filters.category")} fieldKey="categorie" sort={sort} onSort={onSort} className={th} />
          <SortableColumnHeader label={t("explorer.colBrand")} labelText={t("filters.brand")} fieldKey="marque" sort={sort} onSort={onSort} className={th} />
          <SortableColumnHeader label={t("explorer.colStatus")} labelText={t("filters.status")} fieldKey="statut" sort={sort} onSort={onSort} className={th} helpKey="vehicleStatus" />
          <SortableColumnHeader label={t("fleet.energy")} labelText={t("filters.energy")} fieldKey="energie" sort={sort} onSort={onSort} className={th} helpKey="energy" />
          <SortableColumnHeader label={t("fleet.type")} labelText={t("filters.vehicleType")} fieldKey="typeVehicule" sort={sort} onSort={onSort} className={th} helpKey="vehicleType" />
          <SortableColumnHeader label={t("fleet.valueHt")} labelText={t("fleet.valueHt")} fieldKey="valeurHt" sort={sort} onSort={onSort} className={th} align="right" helpKey="valueHt" />
          <th className="px-3 py-2 text-right">{t("common.actions")}</th>
        </tr></thead>
        <tbody>
          {sorted.map((s, i) => {
            const v = byId.get(String(s.id ?? ""));
            const c = vehicleColor(v ?? { specs: s as never, compteur: null }, [], []);
            return (
              <tr key={String(s.id ?? i)} className={`cursor-pointer border-t border-border hover:bg-surface ${selectedRowClass(selectedIds.has(String(s.id ?? "")))}`} onClick={() => onSelect(s)}>
                <td className={th}><RowCheckbox checked={selectedIds.has(String(s.id ?? ""))} label={rowLabel(s)} onChange={(v) => onToggleOne(String(s.id ?? ""), v)} /></td>
                <td className={th}>{strVal(s.reference ?? "")}</td>
                <td className={th}><span className={`inline-block h-2.5 w-2.5 rounded-full ${dot[c]}`} /></td>
                <td className="px-3 py-2 font-medium">{strVal(s.immat ?? s.titre)}</td>
                <td className={th}>{strVal(s.titre ?? s.id)}</td>
                <td className={th}>{strVal(s.categorie)}</td>
                <td className={th}>{strVal(s.marque)} {strVal(s.version) === "—" ? "" : strVal(s.version)}</td>
                <td className={th}>{strVal(s.statut)}</td><td className={th}>{strVal(s.energie)}</td><td className={th}>{strVal(s.typeVehicule)}</td>
                <td className={`${th} text-right tabular-nums`}>{typeof s.valeurHt === "number" ? s.valeurHt.toLocaleString("fr-FR") : strVal(s.valeurHt)}</td>
                <td className="whitespace-nowrap px-3 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                  <button className={btnGhost} disabled={!canWrite} onClick={() => onEdit(s)}>✏️ {t("common.edit")}</button>{" "}
                  <button className={btnGhost} disabled={!canWrite} onClick={() => onDelete(s)}>🗑 {t("common.delete")}</button>
                </td>
              </tr>
            );
          })}
          {sorted.length === 0 && <tr><td colSpan={12} className="px-3 py-6 text-center text-muted">{t("common.empty")}</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
