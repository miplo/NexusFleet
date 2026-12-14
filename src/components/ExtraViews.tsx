import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { UnifiedVehicle } from "../types/fleet";
import { consumptionsWithL100, isObsolete, lastKmFor } from "../lib/business";
import type { Row } from "./CrudTable";
import { btnAdd, btnGhost, btnPrimary, fmtEur, loadOrg, strVal, type OrgProfile } from "./ui";
import { ADD_LABEL_KEYS } from "../lib/addLabels";
import { CnilPanel } from "./VehicleFleet";
import { errMsg, htcUpsert, roleCanWrite, type StoreCtx } from "../types/fleet-adapter";

export function FuelView({ rows, vehicleLabel, canWrite, onEdit, onDelete, onAdd }: {
  rows: Row[];
  vehicleLabel: (id: unknown) => string;
  canWrite?: boolean;
  onEdit?: (row: Row) => void;
  onDelete?: (row: Row) => void;
  onAdd?: () => void;
}) {
  const { t } = useTranslation();
  const enriched = consumptionsWithL100(rows as never);
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">{t("fuel.title")}</h2>
      <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow">
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b border-border text-muted">
            <th className="px-3 py-2">{t("fleet.date")}</th><th className="px-3 py-2">{t("fleet.vehicle")}</th>
            <th className="px-3 py-2">{t("fuel.card")}</th><th className="px-3 py-2">{t("fuel.litres")}</th>
            <th className="px-3 py-2">{t("fuel.amount")}</th><th className="px-3 py-2">{t("fuel.km")}</th><th className="px-3 py-2">{t("fuel.consumption")}</th>
            <th className="px-3 py-2 text-right">{t("common.actions")}</th>
          </tr></thead>
          <tbody>
            {enriched.map((r) => (
              <tr key={r.id} className="border-t border-border">
                <td className="px-3 py-2">{strVal(r.date)}</td><td className="px-3 py-2 font-medium">{vehicleLabel(r.vehiculeCompteurId)}</td>
                <td className="px-3 py-2">{strVal(r.refCarteCarb)}</td><td className="px-3 py-2">{r.litres != null ? `${r.litres} L` : "—"}</td>
                <td className="px-3 py-2">{r.montant != null ? fmtEur(r.montant) : "—"}</td><td className="px-3 py-2">{r.kilometrage != null ? r.kilometrage.toLocaleString("fr-FR") : "—"}</td>
                <td className="px-3 py-2 font-medium">{r.l100 != null ? `${r.l100.toFixed(1)} L/100 km` : "—"}</td>
                <td className="whitespace-nowrap px-3 py-2 text-right">
                  <button className={btnGhost} disabled={!canWrite} onClick={() => onEdit?.(r as unknown as Row)}>✏️ {t("common.edit")}</button>{" "}
                  <button className={btnGhost} disabled={!canWrite} onClick={() => onDelete?.(r as unknown as Row)}>🗑 {t("common.delete")}</button>
                </td>
              </tr>
            ))}
            {enriched.length === 0 && <tr><td colSpan={8} className="px-3 py-6 text-center text-muted">{t("common.empty")}</td></tr>}
          </tbody>
        </table>
      </div>
      {onAdd && (
        <div>
          <button className={btnAdd} disabled={!canWrite} onClick={onAdd}>{t(ADD_LABEL_KEYS.consommationsCarb)}</button>
        </div>
      )}
    </section>
  );
}

export function RenewalLom({ vehicles, releves }: { vehicles: UnifiedVehicle[]; releves: Row[] }) {
  const { t } = useTranslation();
  const [horizon, setHorizon] = useState(5);
  const rows = vehicles.filter((v) => v.specs).map((v) => {
    const km = v.specs ? lastKmFor(v.specs.id, releves as never) : null;
    return { v, km, obsolete: v.specs ? isObsolete(v.specs, km, 0) : false };
  });
  const obsolete = rows.filter((r) => r.obsolete);
  const avgValue = vehicles.length ? vehicles.reduce((s, v) => s + (v.specs?.valeurHt ?? 18000), 0) / vehicles.length : 18000;
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-sm">{t("lom.horizon")}
          <select className="ml-2 rounded-lg border border-border bg-card px-2 py-1.5" value={horizon} onChange={(e) => setHorizon(Number(e.target.value))}>
            {[3, 4, 5].map((n) => <option key={n} value={n}>{n} {t("lom.years")}</option>)}
          </select>
        </label>
        <span className="rounded-lg bg-surface px-3 py-2 text-sm">
          {t("lom.toReplace")}: <strong>{obsolete.length}</strong> · {t("lom.estimatedBudget")}: <strong>{fmtEur(obsolete.length * avgValue)}</strong> / {horizon} {t("lom.years")}
        </span>
      </div>
      <p className="text-sm text-muted">{t("lom.criteria")}</p>
      <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow">
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b border-border text-muted"><th className="px-3 py-2">{t("explorer.colImmat")}</th><th className="px-3 py-2">{t("fleet.firstRegistered")}</th><th className="px-3 py-2">{t("fleet.km")}</th><th className="px-3 py-2">{t("fleet.valueHt")}</th><th className="px-3 py-2">{t("lom.status")}</th></tr></thead>
          <tbody>
            {rows.map(({ v, km, obsolete: ob }, i) => (
              <tr key={i} className="border-t border-border">
                <td className="px-3 py-2 font-medium">{v.specs?.immat ?? v.specs?.titre ?? "—"}</td>
                <td className="px-3 py-2">{v.specs?.miseEnCirc ?? "—"}</td>
                <td className="px-3 py-2">{km != null ? km.toLocaleString("fr-FR") : "—"}</td>
                <td className="px-3 py-2">{v.specs?.valeurHt != null ? fmtEur(v.specs.valeurHt) : "—"}</td>
                <td className="px-3 py-2">{ob ? <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700 dark:bg-red-900 dark:text-red-100">{t("lom.toReplaceNow")}</span> : <span className="text-muted">{t("lom.keep")}</span>}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={5} className="px-3 py-6 text-center text-muted">{t("common.empty")}</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function TelemetryView({ ctx, vehicles, records }: { ctx: StoreCtx; vehicles: UnifiedVehicle[]; records: Row[] }) {
  const { t } = useTranslation();
  const [specId, setSpecId] = useState(vehicles.find((v) => v.specs)?.specs?.id ?? "");
  const [enabled, setEnabled] = useState(false);
  const [depot, setDepot] = useState("");
  const [msg, setMsg] = useState("");
  const spec = vehicles.find((v) => v.specs?.id === specId)?.specs ?? null;
  const suppressed = !spec || spec.cnilGeoEnabled === false ||
    (spec.serviceHoursStart && spec.serviceHoursEnd ? (() => {
      const now = new Date(); const cur = now.getHours() * 60 + now.getMinutes();
      const [sh, sm] = spec.serviceHoursStart.split(":").map(Number);
      const [eh, em] = spec.serviceHoursEnd.split(":").map(Number);
      const s = sh * 60 + sm, e = eh * 60 + em;
      return s <= e ? cur < s || cur > e : !(cur >= s || cur <= e);
    })() : false);
  const visible = records.filter((r) => r.vehiculeSpecId === specId && r.cnilSuppressed !== true && !suppressed);

  const checkin = async () => {
    if (!specId) return;
    try {
      await htcUpsert(ctx, "pointageDepot" as never, {
        vehiculeSpecId: specId, depot: depot || "Dépôt", checkedAt: new Date().toISOString(),
        method: "QR", direction: "arrivée",
      });
      setMsg(t("depot.done"));
    } catch (e) { setMsg(errMsg(e)); }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <select className="rounded-lg border border-border bg-card px-3 py-2 text-sm" value={specId} onChange={(e) => setSpecId(e.target.value)}>
          <option value="">{t("telemetry.noVehicle")}</option>
          {vehicles.filter((v) => v.specs).map((v) => <option key={v.specs!.id} value={v.specs!.id}>{v.specs!.immat ?? v.specs!.titre}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-[#62a6a7]" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          {t("depot.enabled")}
        </label>
        <input className="rounded-lg border border-border bg-card px-3 py-2 text-sm" placeholder={t("depot.name")} value={depot} onChange={(e) => setDepot(e.target.value)} />
        <button className={btnPrimary} disabled={!enabled || !canCheck(ctx)} onClick={() => void checkin()}>{t("depot.checkin")}</button>
      </div>
      {msg && <p className="rounded-lg border border-border bg-surface px-3 py-2 text-sm" role="status">{msg}</p>}
      <div className="grid gap-4 xl:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <h3 className="mb-3 font-semibold">{t("telemetry.title")}</h3>
          <CnilPanel spec={spec} suppressed={suppressed} />
          <div className="mt-3 space-y-1 text-sm">
            {visible.length === 0 ? <p className="text-muted">{suppressed ? t("telemetry.maskedOnly") : t("common.empty")}</p> :
              visible.slice(0, 10).map((r, i) => (
                <p key={i}>{strVal(r.recordedAt)} · {r.latitude != null && r.longitude != null ? `${r.latitude}, ${r.longitude}` : "—"} · {strVal(r.eventType)}</p>
              ))}
          </div>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <h3 className="mb-2 font-semibold">{t("depot.title")}</h3>
          <p className="text-sm text-muted">{t("depot.hint")}</p>
        </div>
      </div>
    </section>
  );
}
function canCheck(ctx: StoreCtx) { return roleCanWrite(ctx.session?.role, "pointageDepot"); }

const ORG_KEY = "nexus-fleet-org";
export function OrganizationView({ onSaved }: { onSaved?: () => void }) {
  const { t } = useTranslation();
  const [org, setOrg] = useState<OrgProfile>(() => loadOrg(ORG_KEY));
  const [msg, setMsg] = useState("");
  const set = (k: keyof OrgProfile) => (e: React.ChangeEvent<HTMLInputElement>) => setOrg((p) => ({ ...p, [k]: e.target.value }));
  const save = () => { localStorage.setItem(ORG_KEY, JSON.stringify(org)); setMsg(t("org.saved")); onSaved?.(); };
  const fields: [keyof OrgProfile, string][] = [
    ["name", "org.name"], ["dsi", "org.dsi"], ["dst", "org.dst"], ["dgs", "org.dgs"],
    ["rgpd", "org.rgpd"], ["cnil", "org.cnil"], ["retention", "org.retention"],
  ];
  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow">
      <h2 className="font-semibold">{t("org.title")}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map(([k, label]) => (
          <label key={k} className="block text-sm"><span className="mb-1 block text-xs font-medium text-muted">{t(label)}</span>
            <input className="w-full rounded-lg border border-border bg-transparent px-3 py-2" value={org[k]} onChange={set(k)} />
          </label>
        ))}
      </div>
      {msg && <p className="text-sm text-emerald-700 dark:text-emerald-300" role="status">{msg}</p>}
      <button className={btnPrimary} onClick={save}>{t("common.save")}</button>
      <button className={btnGhost} onClick={() => window.print()}>{t("common.print")}</button>
    </section>
  );
}
