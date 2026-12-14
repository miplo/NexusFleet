import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { UnifiedVehicle } from "../types/fleet";
import { BUDGETS, SERVICES } from "../lib/schemas";
import { cnilSuppressed, vehicleColor } from "../lib/business";
import { btnAdd, dot, fmtEur, btnGhost } from "./ui";
import { ADD_LABEL_KEYS } from "../lib/addLabels";
import { ChartsSection, KpiCards } from "./KpiCharts";

export function CnilPanel({ spec, suppressed }: { spec: UnifiedVehicle["specs"]; suppressed: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-3 text-sm">
      <p className={`rounded-lg px-3 py-2 ${suppressed ? "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200" : "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-100"}`} role="status">
        {suppressed ? t("cnil.suppressed") : t("cnil.visible")}
      </p>
      <dl className="grid gap-2 sm:grid-cols-2">
        <div><dt className="text-muted">{t("cnil.geoEnabled")}</dt><dd>{spec?.cnilGeoEnabled === false ? t("common.no") : spec?.cnilGeoEnabled ? t("common.yes") : "—"}</dd></div>
        <div><dt className="text-muted">{t("cnil.serviceHours")}</dt><dd>{spec?.serviceHoursStart ?? "—"} → {spec?.serviceHoursEnd ?? "—"}</dd></div>
        <div><dt className="text-muted">{t("cnil.obdId")}</dt><dd>{spec?.obdDeviceId ?? "—"}</dd></div>
      </dl>
      <p className="text-xs text-muted">{suppressed ? t("cnil.maskedHint") : `${t("cnil.visibleHint")} ${spec?.immat ?? ""}`}</p>
    </div>
  );
}

function Detail({ v, tab, setTab, onClose }: {
  v: UnifiedVehicle; tab: "fiche" | "cnil"; setTab: (tb: "fiche" | "cnil") => void; onClose: () => void;
}) {
  const { t } = useTranslation();
  const color = vehicleColor(v, [], []);
  const row = (label: string, val: string) => <div><dt className="text-muted">{label}</dt><dd>{val}</dd></div>;
  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-semibold">
          <span className={`h-3 w-3 rounded-full ${dot[color]}`} />
          {v.specs?.immat ?? v.specs?.titre ?? "—"} — {v.specs?.marque ?? ""} {v.specs?.version ?? ""}
        </h3>
        <button className={btnGhost} onClick={onClose}>{t("common.close")}</button>
      </div>
      <div className="mb-3 flex gap-2">
        {(["fiche", "cnil"] as const).map((tb) => (
          <button key={tb} onClick={() => setTab(tb)} className={`rounded-lg px-3 py-1.5 text-sm ${tab === tb ? "bg-accent text-white" : "border border-border"}`}>
            {tb === "fiche" ? t("fleet.tabSheet") : t("fleet.tabCnil")}
          </button>
        ))}
      </div>
      {tab === "fiche" ? (
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          {row(t("fleet.category"), v.specs?.categorie ?? "—")}
          {row(t("fleet.energy"), v.specs?.energie ?? "—")}
          {row(t("fleet.type"), v.specs?.typeVehicule ?? "—")}
          {row(t("fleet.firstRegistered"), v.specs?.miseEnCirc ?? "—")}
          {row(t("fleet.acquisition"), `${v.specs?.modeAcquisition ?? "—"} · ${v.specs?.dateAcquisition ?? ""}`)}
          {row(t("fleet.valueHt"), v.specs?.valeurHt != null ? fmtEur(v.specs.valeurHt) : "—")}
          {row(t("fleet.outlookAgenda"), v.specs?.agendaOutlook ?? "—")}
          {row(t("fleet.revision"), `${v.specs?.periodRevKm ?? "—"} km / ${v.specs?.periodRevMois ?? "—"} ${t("fleet.months")}`)}
          {row(t("fleet.comment"), v.specs?.commentaire ?? "—")}
        </dl>
      ) : <CnilPanel spec={v.specs} suppressed={cnilSuppressed(v.specs)} />}
    </div>
  );
}

export function VehicleFleet({ vehicles, releves = [], consommations = [], echeances = [], canWrite, onEdit, onDelete, onAddVehicle }: {
  vehicles: UnifiedVehicle[];
  releves?: Record<string, unknown>[];
  consommations?: Record<string, unknown>[];
  echeances?: Record<string, unknown>[];
  canWrite?: boolean;
  onEdit?: (v: UnifiedVehicle) => void;
  onDelete?: (v: UnifiedVehicle) => void;
  onAddVehicle?: () => void;
}) {
  const { t } = useTranslation();
  const [service, setService] = useState("");
  const [budget, setBudget] = useState("");
  const [cat, setCat] = useState("");
  const [statut, setStatut] = useState("");
  const [dispo, setDispo] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<UnifiedVehicle | null>(null);
  const [tab, setTab] = useState<"fiche" | "cnil">("fiche");
  const sel = "rounded-lg border border-border bg-card px-2 py-1.5 text-sm";
  const q = search.toLowerCase();

  const filtered = vehicles.filter((v) =>
    (!service || v.compteur?.service === service) &&
    (!budget || v.compteur?.budget === budget) &&
    (!cat || v.specs?.categorie === cat) &&
    (!statut || v.specs?.statut === statut) &&
    (!dispo || (dispo === "oui" ? v.compteur?.disponible === true : v.compteur?.disponible === false)) &&
    (!q || JSON.stringify(v).toLowerCase().includes(q)),
  );

  return (
    <section className="space-y-4">
      <KpiCards vehicles={vehicles} releves={releves} consommations={consommations} />
      <ChartsSection vehicles={vehicles} releves={releves} echeances={echeances} />
      <div className="flex flex-wrap items-center gap-2">
        <input className="w-56 rounded-lg border border-border bg-card px-3 py-2 text-sm" placeholder={t("common.search")} value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className={sel} value={service} onChange={(e) => setService(e.target.value)}><option value="">{t("fleet.allServices")}</option>{SERVICES.map((s) => <option key={s} value={s}>{s}</option>)}</select>
        <select className={sel} value={budget} onChange={(e) => setBudget(e.target.value)}><option value="">{t("fleet.allBudgets")}</option>{BUDGETS.map((b) => <option key={b} value={b}>{b}</option>)}</select>
        <input className="w-48 rounded-lg border border-border bg-card px-3 py-2 text-sm" placeholder={t("fleet.category")} value={cat} onChange={(e) => setCat(e.target.value)} />
        <input className="w-40 rounded-lg border border-border bg-card px-3 py-2 text-sm" placeholder={t("explorer.colStatus")} value={statut} onChange={(e) => setStatut(e.target.value)} />
        <select className={sel} value={dispo} onChange={(e) => setDispo(e.target.value)}><option value="">{t("fleet.availability")}</option><option value="oui">{t("common.yes")}</option><option value="non">{t("common.no")}</option></select>
        <span className="text-sm text-muted">{filtered.length} {t("common.records")}</span>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow">
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b border-border text-muted">
            <th className="px-3 py-2">{t("fleet.state")}</th><th className="px-3 py-2">{t("explorer.colImmat")}</th>
            <th className="px-3 py-2">{t("explorer.colBrand")}</th><th className="px-3 py-2">{t("fleet.category")}</th>
            <th className="px-3 py-2">{t("explorer.colStatus")}</th><th className="px-3 py-2">{t("explorer.colService")}</th><th className="px-3 py-2">{t("fleet.budget")}</th>
            <th className="px-3 py-2 text-right">{t("common.actions")}</th>
          </tr></thead>
          <tbody>
            {filtered.map((v, i) => {
              const c = vehicleColor(v, [], []);
              return (
                <tr key={i} className="cursor-pointer border-t border-border hover:bg-surface" onClick={() => setSelected(v)}>
                  <td className="px-3 py-2"><span className={`inline-block h-2.5 w-2.5 rounded-full ${dot[c]}`} /></td>
                  <td className="px-3 py-2 font-medium">{v.specs?.immat ?? v.specs?.titre ?? "—"}</td>
                  <td className="px-3 py-2">{v.specs?.marque ?? "—"} {v.specs?.version ?? ""}</td>
                  <td className="px-3 py-2">{v.specs?.categorie ?? "—"}</td>
                  <td className="px-3 py-2">{v.specs?.statut ?? "—"}</td>
                  <td className="px-3 py-2">{v.compteur?.service ?? "—"}</td>
                  <td className="px-3 py-2">{v.compteur?.budget ?? "—"}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                    <button className={btnGhost} disabled={!canWrite} onClick={() => onEdit?.(v)}>✏️ {t("common.edit")}</button>{" "}
                    <button className={btnGhost} disabled={!canWrite} onClick={() => onDelete?.(v)}>🗑 {t("common.delete")}</button>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && <tr><td colSpan={8} className="px-3 py-6 text-center text-muted">{t("common.empty")}</td></tr>}
          </tbody>
        </table>
      </div>
      {onAddVehicle && (
        <div>
          <button className={btnAdd} disabled={!canWrite} onClick={onAddVehicle}>{t(ADD_LABEL_KEYS.compteur)}</button>
        </div>
      )}
      {selected && <Detail v={selected} tab={tab} setTab={setTab} onClose={() => setSelected(null)} />}
    </section>
  );
}
