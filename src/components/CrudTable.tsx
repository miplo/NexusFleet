import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { FleetListKey } from "../types/fleet";
import type { FieldDef, ListDef } from "../lib/schemas";
import { errMsg, fleetDelete, fleetDeleteBatch, fleetList, fleetUpsert, roleCanWrite, type StoreCtx } from "../types/fleet-adapter";
import { BulkDeleteBar, RowCheckbox, SelectAllCheckbox } from "./BulkSelection";
import { BulkDeleteConfirmModal } from "./DeleteConfirmModal";
import { ADD_LABEL_KEYS } from "../lib/addLabels";
import { CrudForm } from "./CrudForm";
import ModalDialog from "./ModalDialog";
import { DeleteConfirmModal } from "./DeleteConfirmModal";
import { btnAdd, btnGhost, rowLabel, selectedRowClass, strVal } from "./ui";
import { FilterSelect, SortableColumnHeader, type SortState } from "./Sortable";
import { DEFAULT_REFERENCE_SORT, deadlineState, distinctFilterOptions, mergeFilterOptions, nextSortState, sortRows } from "../lib/tableSort";
import TablePagination, { loadPageSize, type PageSize } from "./TablePagination";

export type Row = Record<string, unknown>;
export type LookupResolver = (field: FieldDef, value: unknown) => string;

interface Props {
  ctx: StoreCtx;
  def: ListDef;
  lookupLabel?: LookupResolver;
  lookupOptions?: (field: FieldDef) => { id: string; label: string }[];
  filterExtra?: React.ReactNode;
  onChanged?: () => void;
  title?: string;
  readOnlyNote?: boolean;
  /** Si l'édition unitaire est déléguée au parent (modale dédiée au domaine), la modale n'est pas rendue ici. */
  onEditExternal?: (row: Row) => void;
  /** Si la création unitaire est déléguée au parent, le bouton « + Ajouter … » n'est pas rendu ici (évite les doublons). */
  externalAdd?: boolean;
}

export default function CrudTable({ ctx, def, lookupLabel, lookupOptions, filterExtra, onChanged, title, onEditExternal, externalAdd }: Props) {
  const { t, i18n } = useTranslation();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortState | null>({ ...DEFAULT_REFERENCE_SORT });
  const [filters, setFilters] = useState<Record<string, string>>({});
  const storageKey = `crud-${def.key}`;
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(() => loadPageSize(`crud-${def.key}`));
  const onSort = (key: string) => setSort((cur) => nextSortState(cur, key));
  const onPageSizeChange = useCallback((size: PageSize) => { setPageSize(size); setPage(1); }, []);
  const [editing, setEditing] = useState<Row | null>(null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toDelete, setToDelete] = useState<Row | null>(null);
  const [notice, setNotice] = useState("");
  // V1.1.1 — sélection multiple (cases à cocher) pour suppression groupée confirmée.
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false);

  const canWrite = roleCanWrite(ctx.session?.role, def.key);
  const load = async () => {
    setLoading(true);
    try {
      const data = await fleetList(ctx, def.key as FleetListKey);
      setRows(data);
      setError("");
    } catch (e) { setError(errMsg(e)); } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, [def.key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setSelectedIds(new Set()); setBulkConfirmOpen(false); }, [def.key]);
  useEffect(() => { setPageSize(loadPageSize(storageKey)); setPage(1); }, [storageKey]);
  useEffect(() => { setPage(1); }, [search, filters, sort, def.key]);

  // V0.3.9 — affichage d'une cellule (lookup résolu, entier booléen toléré).
  const cellText = (r: Row, f: FieldDef): string => {
    if (f.kind === "lookup" && lookupLabel) return lookupLabel(f, r[f.key]);
    const v = r[f.key];
    if (typeof v === "boolean") return v ? t("common.yes") : t("common.no");
    return strVal(v);
  };
  // Filtres pertinents par liste, alimentés dynamiquement par les valeurs présentes.
  const filterDefs = useMemo(() => {
    const dyn = (key: string, label: string, labelOf?: (r: Row) => string) => ({
      key, label, options: distinctFilterOptions(rows, key, labelOf),
    });
    const select = (key: string) => def.fields.find((f) => f.key === key);
    const withEnum = (key: string, label: string, labelOf?: (r: Row) => string) => {
      const f = select(key);
      return { key, label, options: mergeFilterOptions(f?.options ?? [], distinctFilterOptions(rows, key, labelOf)) };
    };
    const lookupLabelOf = (key: string) => (r: Row) => {
      const f = select(key);
      return f && lookupLabel ? lookupLabel(f, r[key]) : String(r[key] ?? "");
    };
    switch (def.key as string) {
      case "entretiens":
        return [
          withEnum("typeIntervention", t("filters.interventionType")),
          dyn("prestataireId", t("filters.provider"), lookupLabelOf("prestataireId")),
        ];
      case "echeances":
        return [
          withEnum("typeControle", t("filters.controlType")),
          {
            key: "__deadlineState", label: t("filters.deadlineState"),
            options: [
              { value: "overdue", label: t("filters.overdue") },
              { value: "soon", label: t("filters.soon") },
              { value: "ok", label: t("filters.ok") },
              { value: "none", label: t("filters.none") },
            ],
          },
          dyn("prestataireId", t("filters.provider"), lookupLabelOf("prestataireId")),
        ];
      case "relevesKm":
        return [withEnum("source", t("filters.state"))];
      case "consommationsCarb":
        return [dyn("typeCarteCarb", t("filters.state"))];
      case "cartesCarb":
        return [withEnum("typesCarb", t("filters.state")), dyn("nomFourn", t("filters.provider"))];
      case "sinistres":
        return [withEnum("statutDossier", t("filters.status"))];
      case "equipementsSec":
        return [{
          key: "conforme", label: t("filters.state"),
          options: [
            { value: "true", label: t("common.yes") },
            { value: "false", label: t("common.no") },
          ],
        }];
      case "conflitsOutlook":
        return [
          withEnum("origine", t("filters.state")),
          withEnum("statutConflit", t("filters.status")),
        ];
      case "agents":
        return [dyn("sitePrincipal", t("filters.site")), dyn("pole", t("filters.state"))];
      case "fournisseurs":
        return [
          dyn("typeFournis", t("filters.supplierType")),
          {
            key: "actif", label: t("filters.state"),
            options: [
              { value: "true", label: t("filters.active") },
              { value: "false", label: t("filters.inactive") },
            ],
          },
        ];
      case "compteur":
        return [
          dyn("siteRattachement", t("filters.site")),
          withEnum("service", t("filters.service")),
          withEnum("budget", t("filters.budget")),
          {
            key: "disponible", label: t("filters.availability"),
            options: [
              { value: "true", label: t("filters.available") },
              { value: "false", label: t("filters.unavailable") },
            ],
          },
        ];
      default:
        return [];
    }
  }, [def.key, def.fields, rows, lookupLabel, t]);

  const hasActiveFilter = search.trim() !== "" || Object.values(filters).some((v) => v !== "");
  const resetFilters = () => { setSearch(""); setFilters({}); };

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const active = Object.entries(filters).filter(([, v]) => v !== "");
    const filtered = rows.filter((r) => {
      if (q && !def.fields.some((f) => cellText(r, f).toLowerCase().includes(q))) return false;
      for (const [key, val] of active) {
        if (key === "__deadlineState") {
          if (deadlineState(r.dateCont) !== val) return false;
        } else if (key === "disponible" || key === "actif" || key === "conforme") {
          const want = val === "true";
          if ((r[key] === true) !== want) return false;
        } else if (key === "prestataireId") {
          if (String(r[key] ?? "") !== val) return false;
        } else if (Array.isArray(r[key])) {
          if (!r[key].some((v) => String(v) === val)) return false;
        } else if (String(r[key] ?? "") !== val) return false;
      }
      return true;
    });
    // Tri sur le libellé affiché pour les lookups (résolus), sinon valeur brute typée
    // (numérique réelle, dates ISO chronologiques, booléens, chaînes naturelles).
    return sortRows(filtered, (r, k) => {
      const f = def.fields.find((x) => x.key === k);
      if (f?.kind === "lookup" && lookupLabel) return lookupLabel(f, r[k]);
      return r[k];
    }, sort, i18n.language);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, search, filters, def.fields, sort, i18n.language]);

  const pageRows = useMemo(() => visible.slice((page - 1) * pageSize, page * pageSize), [visible, page, pageSize]);

  const save = async (value: Row) => {
    setBusy(true);
    try {
      await fleetUpsert(ctx, def.key as FleetListKey, value);
      setCreating(false); setEditing(null);
      setNotice(t("common.saved"));
      await load();
      onChanged?.();
    } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  };
  const toggleSelect = (id: string, checked: boolean) => {
    setSelectedIds((prev) => { const next = new Set(prev); if (checked) next.add(id); else next.delete(id); return next; });
  };
  const visibleIds = pageRows.map((r) => String(r.id ?? ""));
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));
  const someVisibleSelected = visibleIds.some((id) => selectedIds.has(id));
  const toggleSelectAll = (checked: boolean) => {
    setSelectedIds((prev) => { const next = new Set(prev); for (const id of visibleIds) { if (checked) next.add(id); else next.delete(id); } return next; });
  };
  const selectedRows = rows.filter((r) => selectedIds.has(String(r.id ?? "")));
  const confirmBulkDelete = async () => {
    setBusy(true);
    try {
      await fleetDeleteBatch(ctx, def.key as FleetListKey, [...selectedIds]);
      setBulkConfirmOpen(false); setSelectedIds(new Set());
      setNotice(t("bulk.deleted", { count: selectedRows.length }));
      await load(); onChanged?.();
    } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  };
  const del = async (r: Row) => {
    setBusy(true);
    try {
      await fleetDelete(ctx, def.key as FleetListKey, String(r.id ?? ""));
      setToDelete(null);
      setNotice(t("common.deleted"));
      await load();
      onChanged?.();
    } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{title ?? def.title}</h2>
          <p className="text-sm text-muted">{rows.length} {t("common.records")}{canWrite ? ` · ${t("common.writable")}` : ""}</p>
        </div>
        {canWrite && !externalAdd && <button className={btnAdd} disabled={!canWrite} onClick={() => setCreating(true)}>{t(ADD_LABEL_KEYS[def.key as FleetListKey])}</button>}
      </div>
      {error && <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200" role="alert">{error}</div>}
      {notice && <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" role="status">{notice}</div>}
      {canWrite && <BulkDeleteBar count={selectedIds.size} busy={busy} onClear={() => setSelectedIds(new Set())} onDelete={() => setBulkConfirmOpen(true)} />}
      {bulkConfirmOpen && (
        <BulkDeleteConfirmModal labels={selectedRows.map(rowLabel)} busy={busy}
          onCancel={() => setBulkConfirmOpen(false)} onConfirm={() => void confirmBulkDelete()} />
      )}
      {toDelete && (
        <DeleteConfirmModal label={rowLabel(toDelete)} busy={busy}
          onCancel={() => setToDelete(null)} onConfirm={() => void del(toDelete)} />
      )}
      {!onEditExternal && (creating || editing) && (
        <ModalDialog wide title={`${editing ? t("common.edit") : t(ADD_LABEL_KEYS[def.key as FleetListKey])} — ${def.title}`}
          onClose={() => { setCreating(false); setEditing(null); }}>
          <CrudForm embedded def={def} initial={editing ?? {}} lookupOptions={lookupOptions}
            existingRefs={rows.map((r) => String(r.reference ?? r.refId ?? "")).filter(Boolean)}
            onCancel={() => { setCreating(false); setEditing(null); }} onSave={(v) => void save(v)} busy={busy} />
        </ModalDialog>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <input className="w-64 rounded-lg border border-border bg-card px-3 py-2 text-sm" placeholder={t("common.search")} value={search} onChange={(e) => setSearch(e.target.value)} aria-label={t("common.search")} />
        {filterDefs.map((fd) => (
          <FilterSelect
            key={fd.key}
            label={fd.label}
            value={filters[fd.key] ?? ""}
            onChange={(v) => setFilters((p) => ({ ...p, [fd.key]: v }))}
            options={fd.options}
            allLabel={`${t("filters.all")} — ${fd.label}`}
          />
        ))}
        {filterExtra}
        {hasActiveFilter && (
          <button type="button" className={btnGhost} onClick={resetFilters}>{t("filters.reset")}</button>
        )}
        <span className="text-sm text-muted" role="status">{t("filters.recordsShown", { shown: visible.length, total: rows.length })}</span>
        <button className={btnGhost} onClick={() => void load()}>{t("common.refresh")}</button>
      </div>
      {loading ? <p className="text-sm text-muted">{t("common.loading")}</p> : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border text-muted">
                <th className="w-10 px-3 py-2"><SelectAllCheckbox checked={allVisibleSelected} indeterminate={!allVisibleSelected && someVisibleSelected} onChange={toggleSelectAll} label={t("bulk.selectAll")} /></th>
                {def.fields.slice(0, 8).map((f) => (
                  <SortableColumnHeader key={f.key} label={f.label} labelText={f.label} fieldKey={f.key} sort={sort} onSort={onSort} className="px-3 py-2 font-medium" helpKey={f.helpKey} />
                ))}
                <th className="px-3 py-2 text-right">{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((r, i) => (
                <tr key={String(r.id ?? i)} className={`border-t border-border hover:bg-surface ${selectedRowClass(selectedIds.has(String(r.id ?? "")))}`}>
                  <td className="w-10 px-3 py-2"><RowCheckbox checked={selectedIds.has(String(r.id ?? ""))} label={rowLabel(r)} onChange={(v) => toggleSelect(String(r.id ?? ""), v)} /></td>
                  {def.fields.slice(0, 8).map((f) => (
                    <td key={f.key} className="max-w-[220px] truncate px-3 py-2">
                      {cellText(r, f)}
                    </td>
                  ))}
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    <button className={btnGhost} disabled={!canWrite}
                      onClick={() => (onEditExternal ? onEditExternal(r) : setEditing(r))}>✏️ {t("common.edit")}</button>{" "}
                    <button className={btnGhost} disabled={!canWrite || busy} onClick={() => setToDelete(r)}>🗑 {t("common.delete")}</button>
                  </td>
                </tr>
              ))}
              {visible.length === 0 && <tr><td colSpan={10} className="px-3 py-6 text-center text-muted">{t("common.empty")}</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      <TablePagination storageKey={storageKey} total={visible.length} page={page} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={onPageSizeChange} />
      {canWrite && !externalAdd && (
        <div>
          <button className={btnAdd} disabled={!canWrite} onClick={() => setCreating(true)}>{t(ADD_LABEL_KEYS[def.key as FleetListKey])}</button>
        </div>
      )}
    </section>
  );
}