import { useTranslation } from "react-i18next";
import type { UnifiedVehicle } from "../types/fleet";
import { consumptionsWithL100, lastKmFor, vehicleColor, type VehicleColor } from "../lib/business";
import { dot } from "./ui";
import InfoHelpButton from "./InfoHelpButton";

export interface FleetKpis { total: number; avgKm: number | null; disponibility: number | null; avgConsumption: number | null; }

// eslint-disable-next-line react-refresh/only-export-components -- shared KPI helper kept with its chart components
export function computeKpis(vehicles: UnifiedVehicle[], opts?: { releves?: Record<string, unknown>[]; consommations?: Record<string, unknown>[] }): FleetKpis {
  const lastKm = new Map<string, number>();
  for (const v of vehicles) {
    if (!v.specs) continue;
    const k = opts ? lastKmFor(v.specs.id, (opts.releves ?? []) as never) : null;
    if (k != null) lastBySet(lastKm, v.specs.id, k);
  }
  const vals = [...lastKm.values()];
  const disponible = vehicles.filter((v) => v.specs?.statut === "En circulation" || v.compteur?.disponible === true).length;
  const l100s = consumptionsWithL100((opts?.consommations ?? []) as never).map((r) => r.l100).filter((x): x is number => x != null && Number.isFinite(x));
  return {
    total: vehicles.length,
    avgKm: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null,
    disponibility: vehicles.length ? (disponible / vehicles.length) * 100 : null,
    avgConsumption: l100s.length ? l100s.reduce((a, b) => a + b, 0) / l100s.length : null,
  };
}
function lastBySet(m: Map<string, number>, k: string, v: number) { m.set(k, v); }
const fmt1 = (n: number | null, suffix = "") => (n == null || !Number.isFinite(n) ? "—" : `${n.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}${suffix}`);

export function KpiCards({ vehicles, releves, consommations }: { vehicles: UnifiedVehicle[]; releves?: Record<string, unknown>[]; consommations?: Record<string, unknown>[] }) {
  const { t } = useTranslation();
  const k = computeKpis(vehicles, { releves, consommations });
  const cards = [
    { label: t("dashboard.kpiTotal"), value: String(k.total), hint: t("dashboard.vehiclesInPerimeter"), helpKey: undefined as string | undefined },
    { label: t("dashboard.kpiAvgKm"), value: fmt1(k.avgKm, " km"), hint: t("fleet.km"), helpKey: "kmReading" },
    { label: t("dashboard.kpiAvailability"), value: fmt1(k.disponibility, " %"), hint: t("fleet.availability"), helpKey: "availability" },
    { label: t("dashboard.kpiConsumption"), value: fmt1(k.avgConsumption, " L/100 km"), hint: t("fuel.title"), helpKey: "consumptionKpi" },
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((c) => (
        <div key={c.label} className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted">{c.label.toUpperCase()}{c.helpKey && <InfoHelpButton helpKey={c.helpKey} />}</p>
          <p className="mt-1 text-3xl font-extrabold text-accent-dark">{c.value}</p>
          <p className="text-xs text-muted">{c.hint}</p>
        </div>
      ))}
    </div>
  );
}
const PALETTE = ["#62a6a7", "#0e2f44", "#f59e0b", "#ef4444", "#64748b", "#10b981", "#3b82f6", "#8b5cf6"];

export function ChartsSection({ vehicles, releves, echeances }: { vehicles: UnifiedVehicle[]; releves: Record<string, unknown>[]; echeances: Record<string, unknown>[] }) {
  const { t } = useTranslation();
  const colors: VehicleColor[] = ["green", "orange", "red", "blue"];
  const colorMap = new Map<VehicleColor, number>(colors.map((c) => [c, 0]));
  for (const v of vehicles) { const c = vehicleColor(v, echeances as never, releves as never); colorMap.set(c, (colorMap.get(c) ?? 0) + 1); }
  const maxColor = Math.max(1, ...colorMap.values());
  const catMap = new Map<string, number>();
  for (const v of vehicles) { const c = v.specs?.categorie ?? "—"; catMap.set(c, (catMap.get(c) ?? 0) + 1); }
  const cats = [...catMap.entries()].sort((a, b) => b[1] - a[1]);
  const totalCat = cats.reduce((a, [, n]) => a + n, 0) || 1;
  const radius = 62, stroke = 22, circ = 2 * Math.PI * radius;
  let acc = 0;
  const donut = cats.map(([label, n], i) => { const frac = n / totalCat; const item = { label, n, frac, dash: frac * circ, offset: -acc * circ, color: PALETTE[i % PALETTE.length] }; acc += frac; return item; });
  const siteKm = new Map<string, number>();
  for (const v of vehicles) { if (!v.specs) continue; const site = v.compteur?.siteRattachement ?? v.compteur?.service ?? "—"; const km = lastKmFor(v.specs.id, releves as never) ?? 0; siteKm.set(site, (siteKm.get(site) ?? 0) + km); }
  const sites = [...siteKm.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  const maxSite = Math.max(1, ...sites.map(([, n]) => n));
  const card = "rounded-2xl border border-border bg-card p-4 shadow-sm";
  return (
    <div className="grid gap-4 xl:grid-cols-3">
      <div className={card}>
        <h3 className="mb-3 flex items-center gap-1.5 font-semibold">{t("dashboard.chartStatus")}<InfoHelpButton helpKey="compliance" /></h3>
        {vehicles.length === 0 ? <p className="text-sm text-muted">{t("common.empty")}</p> : (
          <ul className="space-y-2 text-sm">{colors.map((c) => (
            <li key={c} className="flex items-center gap-2">
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dot[c]}`} />
              <span className="w-28 truncate">{t(`dashboard.${c}`)}</span>
              <span className="h-2.5 flex-1 overflow-hidden rounded bg-surface"><span className={`block h-full ${dot[c]}`} style={{ width: `${((colorMap.get(c) ?? 0) / maxColor) * 100}%` }} /></span>
              <strong className="w-8 text-right">{colorMap.get(c) ?? 0}</strong>
            </li>))}</ul>
        )}
      </div>
      <div className={card}>
        <h3 className="mb-3 font-semibold">{t("dashboard.chartCategory")}</h3>
        {cats.length === 0 ? <p className="text-sm text-muted">{t("common.empty")}</p> : (
          <div className="flex flex-wrap items-center gap-4">
            <svg width="160" height="160" viewBox="0 0 160 160" role="img" aria-label={t("dashboard.chartCategory")} className="shrink-0">
              <circle cx="80" cy="80" r={radius} fill="none" strokeWidth={stroke} className="stroke-surface" />
              {donut.map((d) => <circle key={d.label} cx="80" cy="80" r={radius} fill="none" stroke={d.color} strokeWidth={stroke} strokeDasharray={`${Math.max(0, d.dash - 2)} ${circ}`} strokeDashoffset={d.offset} transform="rotate(-90 80 80)" />)}
              <text x="80" y="76" textAnchor="middle" className="fill-fg text-xl font-bold">{totalCat}</text>
              <text x="80" y="94" textAnchor="middle" className="fill-muted text-[10px]">{t("dashboard.kpiTotal")}</text>
            </svg>
            <ul className="min-w-40 flex-1 space-y-1.5 text-sm">{donut.map((d) => (
              <li key={d.label} className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: d.color }} />
                <span className="flex-1 truncate" title={d.label}>{d.label}</span>
                <strong>{d.n}</strong><span className="w-12 text-right text-muted">{(d.frac * 100).toFixed(1)} %</span>
              </li>))}</ul>
          </div>
        )}
      </div>
      <div className={card}>
        <h3 className="mb-3 font-semibold">{t("dashboard.chartSiteKm")}</h3>
        {sites.length === 0 ? <p className="text-sm text-muted">{t("common.empty")}</p> : (
          <ul className="space-y-2 text-sm">{sites.map(([site, km]) => (
            <li key={site} className="flex items-center gap-2">
              <span className="w-32 truncate" title={site}>{site}</span>
              <span className="h-2.5 flex-1 overflow-hidden rounded bg-surface"><span className="block h-full bg-accent" style={{ width: `${(km / maxSite) * 100}%` }} /></span>
              <strong className="w-24 text-right">{km.toLocaleString("fr-FR")} km</strong>
            </li>))}</ul>
        )}
      </div>
    </div>
  );
}
