import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Row } from "./CrudTable";
import { btnAdd, btnGhost, strVal } from "./ui";

/** Page dediee Compteur vehicules : recherche + tableau compteur uniquement (+ AJOUT COMPTEUR). */
export default function CompteurPage({ rows, canWrite, onAdd, onImport, onEdit, onDelete }: {
  rows: Row[]; canWrite: boolean;
  onAdd: () => void; onImport: () => void;
  onEdit: (r: Row) => void; onDelete: (r: Row) => void;
}) {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const q = search.trim().toLowerCase();
  const filtered = useMemo(() => rows.filter((r) =>
    !q || [r.refId, r.id, r.service, r.budget, r.siteRattachement].some((v) => String(v ?? "").toLowerCase().includes(q)),
  ), [rows, q]);
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input className="w-64 rounded-lg border border-border bg-card px-3 py-2 text-sm" placeholder={t("common.search")} value={search} onChange={(e) => setSearch(e.target.value)} />
        <span className="text-sm text-muted">{filtered.length} {t("common.records")}</span>
        <span className="ml-auto flex gap-2">
          <button className={btnAdd} disabled={!canWrite} onClick={onAdd}>{t("add.compteur")}</button>
          <button className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-dark" onClick={onImport}>{t("import.open")}</button>
        </span>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow">
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b border-border text-muted">
            <th className="px-3 py-2">Ref. ID</th><th className="px-3 py-2">{t("fleet.vehicle")}</th>
            <th className="px-3 py-2">Site</th><th className="px-3 py-2">Parking</th>
            <th className="px-3 py-2">Assurance</th><th className="px-3 py-2">Photo</th>
            <th className="px-3 py-2">{t("fleet.availability")}</th><th className="px-3 py-2">Service</th>
            <th className="px-3 py-2">{t("fleet.budget")}</th>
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
