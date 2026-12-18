import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { AlertRecord, EmailPreview } from "../types/fleet";
import { bloc3Acknowledge, bloc3CanWrite, bloc3ListAlerts, bloc3PreviewEmails, bloc3RunCycle, errMsg, type StoreCtx } from "../types/fleet-adapter";
import { distinctFilterOptions, nextSortState, sortRows } from "../lib/tableSort";
import { FilterSelect, SortableColumnHeader, type SortState } from "./Sortable";
import ModalDialog from "./ModalDialog";
import { btnGhost, btnPrimary } from "./ui";
import InfoHelpButton from "./InfoHelpButton";
import TablePagination, { loadPageSize, type PageSize } from "./TablePagination";

const LEVELS = ["J-60", "J-30", "J-15", "J-7", "JourJ"];
const LEVEL_RANK: Record<string, number> = { "J-60": 0, "J-30": 1, "J-15": 2, "J-7": 3, JourJ: 4 };
const LEVEL_BADGE: Record<string, string> = {
  "J-60": "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200",
  "J-30": "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
  "J-15": "bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-200",
  "J-7": "bg-red-100 text-red-500 dark:bg-red-950 dark:text-red-300",
  JourJ: "bg-red-600 text-white dark:bg-red-700",
};
type Row = AlertRecord & { levelRank: number };
const cls = "rounded-lg border border-border bg-card px-2 py-2 text-sm";

/** Bloc 3 v1.0.0 — « Alertes & Escalade » : historique gradué J-60→Jour J, cycle, acquittement, simulation e-mail. */
export default function AlertsView({ ctx, onChanged, onNotify }: {
  ctx: StoreCtx;
  onChanged?: () => void;
  onNotify?: (msg: string) => void;
}) {
  const { t } = useTranslation();
  const canWrite = bloc3CanWrite(ctx);
  const [alerts, setAlerts] = useState<AlertRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [levelFilter, setLevelFilter] = useState("");
  const [kindFilter, setKindFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [serviceFilter, setServiceFilter] = useState("");
  const [sort, setSort] = useState<SortState | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(() => loadPageSize("alerts"));
  const onPageSizeChange = useCallback((size: PageSize) => { setPageSize(size); setPage(1); }, []);
  const onSort = (key: string) => setSort((cur) => nextSortState(cur, key));
  const [ackTarget, setAckTarget] = useState<AlertRecord | null>(null);
  const [justification, setJustification] = useState("");
  const [previews, setPreviews] = useState<EmailPreview[] | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    try { setAlerts(await bloc3ListAlerts(ctx)); setError(""); }
    catch (e) { setError(errMsg(e)); } finally { setLoading(false); }
  }, [ctx]);
  useEffect(() => { void reload(); }, [reload]);

  const services = useMemo(() => distinctFilterOptions(alerts, "service"), [alerts]);
  const rows = useMemo<Row[]>(() => {
    const q = search.trim().toLowerCase();
    const filtered = alerts.filter((a) => {
      if (levelFilter && a.level !== levelFilter) return false;
      if (kindFilter && a.kind !== kindFilter) return false;
      if (statusFilter && a.status !== statusFilter) return false;
      if (serviceFilter && a.service !== serviceFilter) return false;
      if (!q) return true;
      return [a.vehicleLabel, a.immat ?? "", a.checkType, a.message, a.service ?? ""].some((s) => s.toLowerCase().includes(q));
    }).map((a) => ({ ...a, levelRank: LEVEL_RANK[a.level] ?? -1 }));
    return sortRows(filtered, (r, k) => r[k as keyof Row], sort);
  }, [alerts, search, levelFilter, kindFilter, statusFilter, serviceFilter, sort]);
  const pageRows = rows.slice((page - 1) * pageSize, page * pageSize);
  useEffect(() => { setPage(1); }, [search, levelFilter, kindFilter, statusFilter, serviceFilter, sort]);

  const runCycle = async () => {
    setBusy(true); setError("");
    try {
      const res = await bloc3RunCycle(ctx);
      setAlerts(res.alerts);
      onNotify?.(`${t("alerts.cycleDone", { generated: res.generated, sent: res.sent })}${res.dryRun ? ` — ${t("alerts.dryRun")}` : ""}`);
      onChanged?.();
    } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  };
  const openPreviews = async () => {
    setBusy(true); setError("");
    try { setPreviews(await bloc3PreviewEmails(ctx)); }
    catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  };
  const confirmAck = async () => {
    if (!ackTarget) return;
    setBusy(true); setError("");
    try {
      await bloc3Acknowledge(ctx, ackTarget.id, ctx.session?.username ?? ctx.session?.userId ?? "", justification.trim() || null);
      setAckTarget(null); setJustification("");
      onNotify?.(t("alerts.ackDone"));
      await reload(); onChanged?.();
    } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  };
  const closeAck = useCallback(() => setAckTarget(null), []);
  const closePreviews = useCallback(() => setPreviews(null), []);
  const hasFilters = search.trim() !== "" || levelFilter !== "" || kindFilter !== "" || statusFilter !== "" || serviceFilter !== "";
  const resetFilters = () => { setSearch(""); setLevelFilter(""); setKindFilter(""); setStatusFilter(""); setServiceFilter(""); };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-1.5 text-lg font-semibold">🚨 {t("alerts.title")}<InfoHelpButton helpKey="escalationSteps" /></h2>
          <p className="text-sm text-muted">{t("alerts.hint")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className={btnPrimary} disabled={busy || !canWrite} title={canWrite ? undefined : t("common.readOnly")} onClick={() => void runCycle()}>▶ {t("alerts.runCycle")}</button>
          <button className={btnGhost} disabled={busy} onClick={() => void openPreviews()}>✉️ {t("alerts.simulateEmails")}</button>
          <InfoHelpButton helpKey="dryRun" />
        </div>
      </div>
      {error && <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200" role="alert">{error}</div>}
      <div className="flex flex-wrap items-center gap-2">
        <input className="w-72 rounded-lg border border-border bg-card px-3 py-2 text-sm" placeholder={t("alerts.search")} value={search} onChange={(e) => setSearch(e.target.value)} />
        <FilterSelect label={t("alerts.colLevel")} value={levelFilter} onChange={setLevelFilter} options={LEVELS.map((l) => ({ value: l, label: t(`alerts.level${l}`) }))} />
        <FilterSelect label={t("alerts.kindLabel")} value={kindFilter} onChange={setKindFilter} options={[
          { value: "reglementaire", label: t("alerts.kind.reglementaire") },
          { value: "anti_vol_obd", label: t("alerts.kind.anti_vol_obd") },
        ]} />
        <FilterSelect label={t("alerts.colStatus")} value={statusFilter} onChange={setStatusFilter} options={["active", "escalated", "acknowledged"].map((s) => ({ value: s, label: t(`alerts.status.${s}`) }))} />
        <FilterSelect label={t("filters.service")} value={serviceFilter} onChange={setServiceFilter} options={services} />
        {hasFilters && <button type="button" className={btnGhost} onClick={resetFilters}>{t("filters.reset")}</button>}
        <span className="text-sm text-muted" role="status">{t("filters.recordsShown", { shown: rows.length, total: alerts.length })}</span>
        <button className={btnGhost} disabled={busy} onClick={() => void reload()}>{t("common.refresh")}</button>
      </div>
      {loading && alerts.length === 0 ? <p className="text-sm text-muted">{t("common.loading")}</p> : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow">
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b border-border text-muted">
              <SortableColumnHeader label={t("alerts.colLevel")} labelText={t("alerts.colLevel")} fieldKey="levelRank" sort={sort} onSort={onSort} helpKey="escalationSteps" />
              <SortableColumnHeader label={t("alerts.colVehicle")} labelText={t("alerts.colVehicle")} fieldKey="vehicleLabel" sort={sort} onSort={onSort} />
              <SortableColumnHeader label={t("alerts.colCheck")} labelText={t("alerts.colCheck")} fieldKey="checkType" sort={sort} onSort={onSort} helpKey="controlTypes" />
              <SortableColumnHeader label={t("alerts.colDue")} labelText={t("alerts.colDue")} fieldKey="dueDate" sort={sort} onSort={onSort} />
              <SortableColumnHeader label={t("alerts.colRemaining")} labelText={t("alerts.colRemaining")} fieldKey="daysLeft" sort={sort} onSort={onSort} align="right" />
              <SortableColumnHeader label={t("filters.service")} labelText={t("filters.service")} fieldKey="service" sort={sort} onSort={onSort} />
              <SortableColumnHeader label={t("alerts.colStatus")} labelText={t("alerts.colStatus")} fieldKey="status" sort={sort} onSort={onSort} />
              <SortableColumnHeader label={t("alerts.colGenerated")} labelText={t("alerts.colGenerated")} fieldKey="generatedAt" sort={sort} onSort={onSort} />
              <th className="px-3 py-2 text-right">{t("common.actions")}</th>
            </tr></thead>
            <tbody>
              {pageRows.map((a) => (
                <tr key={a.id} className="border-t border-border hover:bg-surface">
                  <td className="px-3 py-2"><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${LEVEL_BADGE[a.level] ?? LEVEL_BADGE["J-60"]}`}>{t(`alerts.level${a.level}`)}</span></td>
                  <td className="px-3 py-2 font-medium" title={a.message}>{a.vehicleLabel}{a.immat ? <span className="text-muted"> · {a.immat}</span> : null}</td>
                  <td className="px-3 py-2">{t(`alerts.kind.${a.kind}`)} — {a.checkType}</td>
                  <td className="px-3 py-2">{a.dueDate ?? "—"}</td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">{a.daysLeft != null ? `${a.daysLeft} j` : "—"}{a.kmLeft != null ? ` · ${Math.round(a.kmLeft).toLocaleString("fr-FR")} km` : ""}</td>
                  <td className="px-3 py-2">{a.service ?? "—"}</td>
                  <td className="px-3 py-2"><span className="rounded-full bg-surface px-2 py-0.5 text-xs font-semibold">{t(`alerts.status.${a.status}`)}</span>{a.acknowledgedBy ? <span className="block text-xs text-muted">{a.acknowledgedBy}</span> : null}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{a.generatedAt}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    {a.status !== "acknowledged" && (
                      <button className={btnGhost} disabled={!canWrite || busy} title={canWrite ? undefined : t("common.readOnly")}
                        onClick={() => { setAckTarget(a); setJustification(""); }}>✔ {t("alerts.acknowledge")}</button>
                    )}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={9} className="px-3 py-6 text-center text-muted">{t("alerts.empty")}</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      <TablePagination storageKey="alerts" total={rows.length} page={page} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={onPageSizeChange} />
      <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted">{t("alerts.routingHint")}<InfoHelpButton helpKey="mailSettings" /></p>

      {ackTarget && (
        <ModalDialog title={`${t("alerts.acknowledge")} — ${ackTarget.vehicleLabel}`} onClose={closeAck}>
          <div className="space-y-4">
            <p className="text-sm" title={ackTarget.message}>{ackTarget.message}</p>
            <label className="block text-sm">{t("alerts.justification")}
              <textarea className={`${cls} mt-1 w-full`} rows={3} value={justification} placeholder={t("alerts.justificationPlaceholder")} onChange={(e) => setJustification(e.target.value)} />
            </label>
            <div className="flex flex-wrap gap-2">
              <button className={btnPrimary} disabled={busy} onClick={() => void confirmAck()}>✔ {t("alerts.confirmAck")}</button>
              <button className={btnGhost} disabled={busy} onClick={closeAck}>{t("common.cancel")}</button>
            </div>
          </div>
        </ModalDialog>
      )}

      {previews !== null && (
        <ModalDialog wide title={t("alerts.simulateEmails")} onClose={closePreviews}>
          <div className="space-y-4">
            {previews.length === 0 && <p className="text-sm text-muted">{t("alerts.empty")}</p>}
            {previews.map((p, i) => (
              <article key={i} className="rounded-xl border border-border bg-surface p-4">
                <p className="font-semibold">{p.subject}</p>
                <p className="text-xs text-muted">{t("alerts.mailTo")}: {p.to.join(", ") || "—"} · {p.provider}{p.dryRun ? ` · ${t("alerts.dryRun")}` : ""}</p>
                <pre className="mt-2 whitespace-pre-wrap text-sm">{p.textBody}</pre>
                <p className="mt-2 text-sm"><a className="text-accent-dark underline dark:text-accent" href={p.mailtoUrl}>{t("alerts.openMailto")}</a></p>
              </article>
            ))}
            <button className={btnGhost} onClick={closePreviews}>{t("common.close")}</button>
          </div>
        </ModalDialog>
      )}
    </section>
  );
}
