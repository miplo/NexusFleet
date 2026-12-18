import { useTranslation } from "react-i18next";
import type { UnifiedVehicle } from "../types/fleet";
import { budgetByService, colorCounts, computeDataIssues, daysUntil, nextDeadlineFor, tcoForVehicle, vehicleColor, type VehicleColor } from "../lib/business";
import { btnGhost, dot, fmtEur, strVal } from "./ui";
import { ChartsSection, KpiCards } from "./KpiCharts";
import InfoHelpButton from "./InfoHelpButton";

export interface DashboardData {
  vehicles: UnifiedVehicle[];
  entretiens: Record<string, unknown>[];
  echeances: Record<string, unknown>[];
  releves: Record<string, unknown>[];
  consommations: Record<string, unknown>[];
  sinistres: Record<string, unknown>[];
  conflits: Record<string, unknown>[];
}

const big: Record<VehicleColor, string> = { green: "text-emerald-600", orange: "text-amber-600", red: "text-red-600", blue: "text-slate-500" };

export default function Dashboard({ data, onExport, onNavigate }: {
  data: DashboardData;
  onExport: (kind: "csv" | "xlsx" | "pdf") => void;
  onNavigate: (view: string) => void;
}) {
  const { t } = useTranslation();
  const ech = data.echeances as never; const rel = data.releves as never;
  const counts = colorCounts(data.vehicles, ech, rel);
  const incomplete = computeDataIssues(data.vehicles).length;
  const colors: VehicleColor[] = ["green", "orange", "red", "blue"];
  const openConflicts = data.conflits.filter((c) => c.statutConflit !== "Résolu");
  const urgent = data.vehicles
    .map((v) => {
      const dl = v.specs?.id ? nextDeadlineFor(v.specs.id, ech) : null;
      return { v, dl, days: dl ? daysUntil(dl.date) : null, color: vehicleColor(v, ech, rel) };
    })
    .filter((x) => x.dl && x.days !== null && x.days <= 30)
    .sort((a, b) => (a.days ?? 0) - (b.days ?? 0)).slice(0, 8);

  const tcoByService = new Map<string, number>();
  for (const v of data.vehicles) {
    const tco = tcoForVehicle(v.specs?.id ?? "", data.entretiens as never, data.consommations as never, data.sinistres as never, v.compteur?.id ?? null, v.specs?.valeurHt ?? null);
    const s = v.compteur?.service ?? "—";
    tcoByService.set(s, (tcoByService.get(s) ?? 0) + tco.total);
  }
  const tcoSorted = [...tcoByService.entries()].sort((a, b) => b[1] - a[1]);

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-widest text-muted">{t("dashboard.eyebrow")}</p>
          <h2 className="text-3xl font-extrabold tracking-tight">
            {data.vehicles.length} <span className="text-lg font-medium text-muted">{t("dashboard.vehiclesInPerimeter")}</span>
          </h2>
        </div>
        <div className="flex gap-2">
          <button className={btnGhost} onClick={() => onExport("csv")}>{t("export.csv")}</button>
          <button className={btnGhost} onClick={() => onExport("xlsx")}>{t("export.xlsx")}</button>
          <button className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-dark" onClick={() => onExport("pdf")}>{t("export.pdf")}</button>
        </div>
      </div>

      <KpiCards vehicles={data.vehicles} releves={data.releves} consommations={data.consommations} />
      <ChartsSection vehicles={data.vehicles} releves={data.releves} echeances={data.echeances} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {colors.map((c) => (
          <div key={c} className="rounded-2xl border border-border bg-card p-4 shadow-sm">
            <p className="flex items-center gap-2 text-xs font-semibold tracking-wide text-muted">
              <span className={`h-2.5 w-2.5 rounded-full ${dot[c]}`} />{t(`dashboard.${c}`).toUpperCase()}
            </p>
            <p className={`mt-1 text-3xl font-extrabold ${big[c]}`}>{counts[c]}</p>
            <p className="text-xs text-muted">{t(`dashboard.${c}Hint`)}</p>
          </div>
        ))}
      </div>
      <button type="button" onClick={() => onNavigate("qualite")}
        className="flex w-full items-center justify-between rounded-2xl border border-border bg-card p-4 text-left shadow-sm hover:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
        <span>
          <span className="flex items-center gap-2 text-xs font-semibold tracking-wide text-muted">
            <span className={`h-2.5 w-2.5 rounded-full ${dot.blue}`} />INCOMPLET
          </span>
          <span className="mt-1 block text-3xl font-extrabold text-slate-500">{incomplete}</span>
          <span className="block text-xs text-muted">{t("quality.cardHint")}</span>
        </span>
        <span className="text-sm font-medium text-accent-dark">{t("quality.open")} →</span>
      </button>
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm xl:col-span-2">
          <h3 className="mb-2 flex items-center gap-1.5 font-semibold">{t("dashboard.urgentDeadlines")}<InfoHelpButton helpKey="escalationSteps" /></h3>
          {urgent.length === 0 ? <p className="text-sm text-muted">{t("common.empty")}</p> : (
            <ul className="divide-y divide-border">
              {urgent.map(({ v, dl, days, color }, i) => (
                <li key={i} className="flex items-center justify-between py-2 text-sm">
                  <span className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${dot[color]}`} />
                    <strong>{v.specs?.immat ?? v.specs?.titre ?? "—"}</strong>
                    <span className="text-muted">{dl?.label} · {v.specs?.marque ?? ""}</span>
                  </span>
                  <span className={days !== null && days < 0 ? "font-semibold text-red-600" : "font-medium text-amber-600"}>
                    {days !== null && days < 0 ? t("dashboard.overdueDays", { n: -days }) : t("dashboard.inDays", { n: days ?? 0 })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 font-semibold">{t("dashboard.conflictsToHandle")}<InfoHelpButton helpKey="outlookConflicts" /></h3>
            <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700 dark:bg-red-900 dark:text-red-100">{openConflicts.length}</span>
          </div>
          {openConflicts.length === 0 ? <p className="mt-2 text-sm text-muted">{t("common.empty")}</p> : (
            <ul className="mt-2 divide-y divide-border text-sm">
              {openConflicts.slice(0, 6).map((c, i) => (
                <li key={i} className="py-2">
                  <span className="font-medium">{strVal(c.titre ?? c.origine)}</span>
                  <span className="block text-xs text-muted">{strVal(c.statutConflit)} · {strVal(c.debutConflit)}</span>
                </li>
              ))}
            </ul>
          )}
          <button className="mt-3 text-sm font-medium text-accent-dark hover:underline" onClick={() => onNavigate("conflits")}>{t("dashboard.viewConflicts")} →</button>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <h3 className="mb-3 flex items-center gap-1.5 font-semibold">{t("dashboard.tcoByService")}<InfoHelpButton helpKey="tco" /></h3>
          {tcoSorted.length === 0 ? <p className="text-sm text-muted">{t("common.empty")}</p> : (
            <ul className="space-y-2 text-sm">{tcoSorted.map(([s, val]) => (
              <li key={s} className="flex justify-between"><span>{s}</span><strong>{fmtEur(val)}</strong></li>))}
            </ul>
          )}
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <h3 className="mb-3 font-semibold">{t("dashboard.budgetByService")}</h3>
          <ul className="space-y-2 text-sm">
            {budgetByService(data.vehicles).map((b) => (
              <li key={b.service} className="flex items-center gap-2">
                <span className="w-40 truncate">{b.service}</span>
                <span className="h-2 flex-1 rounded bg-surface"><span className="block h-2 rounded bg-accent" style={{ width: `${data.vehicles.length ? Math.round((b.count / data.vehicles.length) * 100) : 0}%` }} /></span>
                <strong>{b.count}</strong>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">{t("dashboard.listsLoaded")} · {data.echeances.length} {t("dashboard.deadlines")}</p>
        </div>
      </div>
    </section>
  );
}