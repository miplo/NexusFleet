import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { UnifiedVehicle } from "../types/fleet";
import { CATEGORIES } from "../lib/schemas";
import { ChartsSection, KpiCards } from "./KpiCharts";
import type { Row } from "./CrudTable";
import { btnAdd, btnGhost, dot, strVal } from "./ui";
import { vehicleColor } from "../lib/business";
import SpecsDetail from "./SpecsDetail";

/** Page Parc vehicules : KPIs/graphiques + specs uniquement (+ AJOUT VEHICULE). */
export default function VehicleSpecsPage({ vehicles, specs, releves, consommations, echeances, canWrite, onAdd, onImport, onEdit, onDelete }: {
  vehicles: UnifiedVehicle[]; specs: Row[]; releves: Row[]; consommations: Row[]; echeances: Row[];
  canWrite: boolean; onAdd: () => void; onImport: () => void; onEdit: (r: Row) => void; onDelete: (r: Row) => void;
}) {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const [cat, setCat] = useState("");
  const [statut, setStatut] = useState("");
  const [selected, setSelected] = useState<Row | null>(null);
  const q = search.trim().toLowerCase();
  const filtered = useMemo(() => specs.filter((s) =>
    (!cat || s.categorie === cat) && (!statut || s.statut === statut) &&
    (!q || [s.reference, s.titre, s.immat, s.marque, s.version, s.numSerie].some((v) => String(v ?? "").toLowerCase().includes(q))),
  ), [specs, cat, statut, q]);
  const sel = "rounded-lg border border-border bg-card px-2 py-1.5 text-sm";
  const byId = new Map(vehicles.map((v) => [String(v.specs?.id ?? ""), v]));
  return (
    <section className="space-y-5">
      <KpiCards vehicles={vehicles} releves={releves} consommations={consommations} />
      <ChartsSection vehicles={vehicles} releves={releves} echeances={echeances} />
      <div className="flex flex-wrap items-center gap-2">
        <input className="w-56 rounded-lg border border-border bg-card px-3 py-2 text-sm" placeholder={t("common.search")} value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className={sel} value={cat} onChange={(e) => setCat(e.target.value)}><option value="">{t("fleet.category")}</option>{CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</select>
        <input className="w-40 rounded-lg border border-border bg-card px-3 py-2 text-sm" placeholder={t("explorer.colStatus")} value={statut} onChange={(e) => setStatut(e.target.value)} />
        <span className="text-sm text-muted">{filtered.length} {t("common.records")}</span>
        <span className="ml-auto flex gap-2">
          <button className={btnAdd} disabled={!canWrite} onClick={onAdd}>{t("add.specs")}</button>
          <button className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-dark" onClick={onImport}>{t("import.open")}</button>
        </span>
      </div>
      <SpecsTable rows={filtered} byId={byId} canWrite={canWrite} onEdit={onEdit} onDelete={onDelete} onSelect={setSelected} />
      {selected && <SpecsDetail row={selected} onClose={() => setSelected(null)} />}
    </section>
  );
}

function SpecsTable({ rows, byId, canWrite, onEdit, onDelete, onSelect }: {
  rows: Row[]; byId: Map<string, UnifiedVehicle>; canWrite: boolean;
  onEdit: (r: Row) => void; onDelete: (r: Row) => void; onSelect: (r: Row) => void;
}) {
  const { t } = useTranslation();
  const th = "px-3 py-2";
  return (
    <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow">
      <table className="w-full text-left text-sm">
        <thead><tr className="border-b border-border text-muted">
          <th>{t("fleet.reference")}</th><th className={th}>{t("fleet.state")}</th><th className={th}>{t("explorer.colImmat")}</th>
          <th className={th}>Titre / ID</th><th className={th}>{t("fleet.category")}</th>
          <th className={th}>{t("explorer.colBrand")}</th><th className={th}>{t("explorer.colStatus")}</th>
          <th className={th}>{t("fleet.energy")}</th><th className={th}>{t("fleet.type")}</th>
          <th className="px-3 py-2 text-right">{t("common.actions")}</th>
        </tr></thead>
        <tbody>
          {rows.map((s, i) => {
            const v = byId.get(String(s.id ?? ""));
            const c = vehicleColor(v ?? { specs: s as never, compteur: null }, [], []);
            return (
              <tr key={String(s.id ?? i)} className="cursor-pointer border-t border-border hover:bg-surface" onClick={() => onSelect(s)}>
                <td className={th}>{strVal(s.reference ?? "")}</td>
                <td className={th}><span className={`inline-block h-2.5 w-2.5 rounded-full ${dot[c]}`} /></td>
                <td className="px-3 py-2 font-medium">{strVal(s.immat ?? s.titre)}</td>
                <td className={th}>{strVal(s.titre ?? s.id)}</td>
                <td className={th}>{strVal(s.categorie)}</td>
                <td className={th}>{strVal(s.marque)} {strVal(s.version) === "—" ? "" : strVal(s.version)}</td>
                <td className={th}>{strVal(s.statut)}</td><td className={th}>{strVal(s.energie)}</td><td className={th}>{strVal(s.typeVehicule)}</td>
                <td className="whitespace-nowrap px-3 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                  <button className={btnGhost} disabled={!canWrite} onClick={() => onEdit(s)}>✏️ {t("common.edit")}</button>{" "}
                  <button className={btnGhost} disabled={!canWrite} onClick={() => onDelete(s)}>🗑 {t("common.delete")}</button>
                </td>
              </tr>
            );
          })}
          {rows.length === 0 && <tr><td colSpan={10} className="px-3 py-6 text-center text-muted">{t("common.empty")}</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
