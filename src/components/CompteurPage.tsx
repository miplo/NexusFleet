import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Row } from "./CrudTable";
import { btnAdd, btnGhost, strVal } from "./ui";
import { BUDGETS, SERVICES } from "../lib/schemas";
import { distinctFilterOptions, mergeFilterOptions, nextSortState } from "../lib/tableSort";
import { FilterSelect, SortableColumnHeader, sortByKey, type SortState } from "./Sortable";
import InfoHelpButton from "./InfoHelpButton";

/** Page dediee Compteur vehicules : recherche + tableau compteur uniquement (+ AJOUT COMPTEUR). */
export default function CompteurPage({ rows, canWrite, onAdd, onImport, onEdit, onDelete }: {
  rows: Row[]; canWrite: boolean;
  onAdd: () => void; onImport: () => void;
  onEdit: (r: Row) => void; onDelete: (r: Row) => void;
}) {
  const { t, i18n } = useTranslation();
  const [search, setSearch] = useState("");
  const [site, setSite] = useState("");
  const [service, setService] = useState("");
  const [budget, setBudget] = useState("");
  const [dispo, setDispo] = useState("");
  const [sort, setSort] = useState<SortState | null>(null);
  const onSort = (key: string) => setSort((cur) => nextSortState(cur, key));
  const q = search.trim().toLowerCase();
  const filtered = useMemo(() => {
    const list = rows.filter((r) =>
      (!site || String(r.siteRattachement ?? "") === site) &&
      (!service || String(r.service ?? "") === service) &&
      (!budget || String(r.budget ?? "") === budget) &&
      (!dispo || (r.disponible === true) === (dispo === "true")) &&
      (!q || [r.refId, r.id, r.service, r.budget, r.siteRattachement, r.parking].some((v) => String(v ?? "").toLowerCase().includes(q))),
    );
    return sortByKey(list, sort, i18n.language);
  }, [rows, site, service, budget, dispo, q, sort, i18n.language]);
  // V1.0.1 — le Compteur est l'affectation opérationnelle (cf. aide specsVsCompteur), pas la fiche technique.
  const hasActiveFilter = search.trim() !== "" || site !== "" || service !== "" || budget !== "" || dispo !== "";
  const resetFilters = () => { setSearch(""); setSite(""); setService(""); setBudget(""); setDispo(""); };
  return (
    <section className="space-y-4">
      <div>
        <h2 className="flex items-center gap-1.5 text-lg font-semibold">{t("fleet.compteurTitle")}<InfoHelpButton helpKey="specsVsCompteur" /></h2>
        <p className="text-sm text-muted">{t("fleet.compteurHint")}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input className="w-64 rounded-lg border border-border bg-card px-3 py-2 text-sm" placeholder={t("common.search")} value={search} onChange={(e) => setSearch(e.target.value)} aria-label={t("common.search")} />
        <FilterSelect label={t("filters.site")} value={site} onChange={setSite} options={distinctFilterOptions(rows, "siteRattachement")} allLabel={`${t("filters.all")} — ${t("filters.site")}`} />
        <FilterSelect label={t("filters.service")} value={service} onChange={setService} options={mergeFilterOptions([...SERVICES], distinctFilterOptions(rows, "service"))} allLabel={`${t("filters.all")} — ${t("filters.service")}`} />
        <FilterSelect label={t("filters.budget")} value={budget} onChange={setBudget} options={mergeFilterOptions([...BUDGETS], distinctFilterOptions(rows, "budget"))} allLabel={`${t("filters.all")} — ${t("filters.budget")}`} />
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
      <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow">
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b border-border text-muted">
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
            {filtered.map((r, i) => (
              <tr key={String(r.id ?? i)} className="border-t border-border hover:bg-surface">
                <td className="px-3 py-2 font-medium">{strVal(r.refId ?? r.id)}</td>
                <td className="px-3 py-2">{strVal(r.vehiculeSpecId)}</td>
                <td className="px-3 py-2">{strVal(r.siteRattachement)}</td>
                <td className="px-3 py-2">{strVal(r.parking)}</td>
                <td className="px-3 py-2">{strVal(r.assurance)}</td>
                <td className="max-w-[180px] truncate px-3 py-2">{strVal(r.photoUrl)}</td>
                <td className="px-3 py-2">{r.disponible === true ? t("common.yes") : r.disponible === false ? t("common.no") : "—"}</td>
                <td className="px-3 py-2">{strVal(r.service)}</td>
                <td className="px-3 py-2">{strVal(r.budget)}</td>
                <td className="whitespace-nowrap px-3 py-2 text-right">
                  <button className={btnGhost} disabled={!canWrite} onClick={() => onEdit(r)}>✏️ {t("common.edit")}</button>{" "}
                  <button className={btnGhost} disabled={!canWrite} onClick={() => onDelete(r)}>🗑 {t("common.delete")}</button>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && <tr><td colSpan={10} className="px-3 py-6 text-center text-muted">{t("common.empty")}</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
