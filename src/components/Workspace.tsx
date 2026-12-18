import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { AppReferentials, FleetListKey, UnifiedVehicle } from "../types/fleet";
import { DEFAULT_APP_REFERENTIALS, LIST_DEFS, listDef, vehicleOptionLabel, type FieldDef } from "../lib/schemas";
import { errMsg, fleetDelete, fleetDeleteBatch, fleetList, fleetSyncStatus, fleetUpsert, getAppReferentials, getOrgConfig, saveExportFile, unifiedVehicles, type StoreCtx } from "../types/fleet-adapter";
import { ADD_LABEL_KEYS } from "../lib/addLabels";
import type { LookupProvider } from "../lib/tsv";
import CrudTable, { type Row } from "./CrudTable";
import CsvImportModal from "./CsvImportModal";
import Dashboard from "./Dashboard";
import VehicleSpecsPage from "./VehicleSpecsPage";
import CompteurPage from "./CompteurPage";
import { RenewalLom, TelemetryView } from "./ExtraViews";
import VehicleSpecsModal from "./VehicleSpecsModal";
import CompteurModal from "./CompteurModal";
import ModalDialog from "./ModalDialog";
import { CrudForm } from "./CrudForm";
import { DeleteConfirmModal } from "./DeleteConfirmModal";
import Administration from "./Administration";
import AlertsView from "./AlertsView";
import ProfilPage from "./ProfilPage";
import ToastBanner from "./ToastBanner";
import InfoHelpButton from "./InfoHelpButton";
import { NavIcon } from "./NavIcons";
import TablePagination, { loadPageSize, type PageSize } from "./TablePagination";
import { btnAdd, loadOrg } from "./ui";
import { bytesToBase64, toCsv, toPdf, toXlsx } from "../lib/exporters";
import { bloc3GetSettings, bloc3ListAlerts, isAdminSession, roleCanWrite } from "../types/fleet-adapter";
import { buildNotifications, isCriticalAlert, type FleetNotification } from "../lib/notifications";
import type { AlertRecord } from "../types/fleet";
import { computeDataIssues, type DataIssue } from "../lib/business";

export type ViewKey = "dashboard" | "parc" | "compteur" | "entretiens" | "echeances" | "carburant" | "conflits" | "alertes" | "telemetrie" | "lom" | "referentiels" | "qualite" | "administration" | "profil";

const NAV: { key: ViewKey; section: string }[] = [
  { key: "dashboard", section: "navFleet" },
  { key: "parc", section: "navFleet" },
  { key: "compteur", section: "navFleet" },
  { key: "entretiens", section: "navOps" },
  { key: "echeances", section: "navOps" },
  { key: "carburant", section: "navOps" },
  { key: "conflits", section: "navOps" },
  { key: "alertes", section: "navOps" },
  { key: "telemetrie", section: "navTech" },
  { key: "lom", section: "navTech" },
  { key: "referentiels", section: "navManage" },
  { key: "qualite", section: "navManage" },
];
// V0.4.2 : état replié de la barre latérale mémorisé dans localStorage (valeur "1" = replié).
const SIDEBAR_KEY = "nexus-fleet-sidebar-collapsed";
const ALL_KEYS: FleetListKey[] = ["entretiens", "echeances", "relevesKm", "consommationsCarb", "cartesCarb", "sinistres", "equipementsSec", "conflitsOutlook", "agents", "fournisseurs", "compteur", "specs"];

function DataQualityView({ issues, onEdit }: { issues: DataIssue[]; onEdit: (issue: DataIssue) => void }) {
  const { t } = useTranslation();
  const storageKey = "data-quality";
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(() => loadPageSize(storageKey));
  const onPageSizeChange = useCallback((size: PageSize) => { setPageSize(size); setPage(1); }, []);
  const pageRows = issues.slice((page - 1) * pageSize, page * pageSize);
  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">{t("quality.title")}</h2>
        <p className="text-sm text-muted">{t("quality.hint", { count: issues.length })}</p>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow">
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b border-border text-muted">
            <th className="px-3 py-2">{t("fleet.reference")}</th>
            <th className="px-3 py-2">{t("quality.name")}</th>
            <th className="px-3 py-2">{t("quality.missing")}</th>
            <th className="px-3 py-2 text-right">{t("common.actions")}</th>
          </tr></thead>
          <tbody>
            {pageRows.map((issue) => (
              <tr key={issue.id} className="border-t border-border hover:bg-surface">
                <td className="px-3 py-2 font-medium">{issue.reference || "—"}</td>
                <td className="px-3 py-2">{issue.name}</td>
                <td className="px-3 py-2">{issue.missing.map((key) => t(`quality.field.${key}`, key)).join(", ")}</td>
                <td className="whitespace-nowrap px-3 py-2 text-right">
                  <button type="button" className="rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-surface" onClick={() => onEdit(issue)}>{t("quality.fill")}</button>
                </td>
              </tr>
            ))}
            {issues.length === 0 && <tr><td colSpan={4} className="px-3 py-6 text-center text-muted">{t("quality.complete")}</td></tr>}
          </tbody>
        </table>
      </div>
      <TablePagination storageKey={storageKey} total={issues.length} page={page} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={onPageSizeChange} />
    </section>
  );
}

export default function Workspace({ ctx, onNotifications, onNavigateRequest, onProfileSaved, refreshNonce }: {
  ctx: StoreCtx;
  onNotifications?: (items: FleetNotification[]) => void;
  onNavigateRequest?: { view: string; nonce: number } | null;
  onProfileSaved?: (displayName: string) => void;
  refreshNonce?: number;
}) {
  const { t } = useTranslation();
  const navLabel = (key: ViewKey) => key === "qualite" ? t("quality.nav") : t(`nav.${key}`);
  const [view, setView] = useState<ViewKey>("dashboard");
  // V0.4.2 : menu latéral repliable — état restauré au montage, mémorisé à chaque bascule.
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try { return localStorage.getItem(SIDEBAR_KEY) === "1"; } catch { return false; }
  });
  useEffect(() => {
    try { localStorage.setItem(SIDEBAR_KEY, collapsed ? "1" : "0"); } catch { /* stockage indisponible */ }
  }, [collapsed]);
  // Onglet actif par vue (indépendant) : évite d'afficher une liste d'une autre vue.
  const [tabs, setTabs] = useState<Record<string, FleetListKey>>({
    entretiens: "entretiens", echeances: "echeances", carburant: "cartesCarb", referentiels: "agents",
  });
  const tab = tabs[view] ?? "agents";
  const [vehicles, setVehicles] = useState<UnifiedVehicle[]>([]);
  const [docs, setDocs] = useState<Record<string, Row[]>>({});
  const [refs, setRefs] = useState<AppReferentials>(DEFAULT_APP_REFERENTIALS);
  const [importList, setImportList] = useState<FleetListKey | null>(null);
  const [specsEdit, setSpecsEdit] = useState<Row | null>(null);
  const [specsCreate, setSpecsCreate] = useState(false);
  const [compteurEdit, setCompteurEdit] = useState<Row | null>(null);
  const [compteurCreate, setCompteurCreate] = useState(false);
  const [genericCreate, setGenericCreate] = useState<FleetListKey | null>(null);
  const [genericBusy, setGenericBusy] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{ label: string; run: () => Promise<void> } | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [infoFilePath, setInfoFilePath] = useState<string | null>(null);
  const [sync, setSync] = useState<{ listKey: string; title: string; count: number; loaded: boolean; message?: string | null }[]>([]);
  const [tick, setTick] = useState(0);
  // Bloc 3 v1.0.0 : alertes persistées (cloche + toasts bureau critiques J-7/Jour J/OBD).
  const [bloc3Alerts, setBloc3Alerts] = useState<AlertRecord[]>([]);
  const [bloc3Cycle, setBloc3Cycle] = useState(0);
  const notifiedRef = useRef<Set<string>>(new Set());
  // Bloc 3 v1.0.0 : interrupteur « Notifications bureau » (réglages d'escalade) branché sur les toasts critiques.
  const bloc3NotifRef = useRef<boolean | null>(null);

  const reload = useCallback(async () => {
    try {
      const [u, s] = await Promise.all([
        unifiedVehicles(ctx.mode, ctx.profile),
        fleetSyncStatus(ctx.mode, ctx.profile).catch(() => []),
      ]);
      setVehicles(u); setSync(s);
      const loaded: Record<string, Row[]> = {};
      for (const k of ALL_KEYS) loaded[k] = await fleetList(ctx, k).catch(() => [] as Row[]);
      setDocs(loaded); setError("");
    } catch (e) { setError(errMsg(e)); }
  }, [ctx]);

  useEffect(() => { void reload(); }, [reload, tick, refreshNonce]);

  // V1.1.1 — synchronise le cache org local (préfixe/digits références) avec la config backend
  // (source de vérité appSettings) pour que formulaires/import CSV prévisualisent la bonne référence.
  useEffect(() => {
    let cancelled = false;
    getOrgConfig(ctx).then((c) => {
      if (cancelled) return;
      try {
        const cur = loadOrg();
        localStorage.setItem("nexus-fleet-org", JSON.stringify({ ...cur, referencePrefix: c.referencePrefix, referenceDigits: c.referenceDigits }));
      } catch { /* stockage indisponible */ }
    }).catch(() => undefined);
    getAppReferentials(ctx).then((c) => {
      if (!cancelled) setRefs(c);
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [ctx]);

  const appDef = (key: FleetListKey) => listDef(key, refs);
  const specById = useMemo(() => new Map((docs.specs ?? []).map((s) => [String(s.id), s])), [docs.specs]);
  const specLabel = (s: Row): string => vehicleOptionLabel(s);
  const fournisseurById = useMemo(() => new Map((docs.fournisseurs ?? []).map((s) => [String(s.id), s])), [docs.fournisseurs]);
  const agentById = useMemo(() => new Map((docs.agents ?? []).map((s) => [String(s.id), s])), [docs.agents]);
  const compteurById = useMemo(() => new Map((docs.compteur ?? []).map((s) => [String(s.id), s])), [docs.compteur]);
  const lookups: LookupProvider = useMemo(() => {
    const byLabel = (map: Map<string, Row>, fields: string[]) => (label: string) => {
      const l = label.trim().toLowerCase();
      for (const row of map.values()) if (fields.some((f) => String(row[f] ?? "").toLowerCase() === l)) return String(row.id);
      return null;
    };
    const norm = (s: string) => s.replace(/[\s-]/g, "").toLowerCase();
    return {
      specsByImmat: (label) => {
        const l = norm(label);
        for (const row of specById.values()) if (norm(String(row.immat ?? "")) === l || norm(String(row.titre ?? "")) === l || norm(String(row.reference ?? "")) === l) return String(row.id);
        return null;
      },
      // V1.1.1 — compteur résolu par référence auto-générée (reference), alias historique refId, ou id.
      compteurByRef: (label) => byLabel(compteurById, ["reference", "refId", "id"])(label),
      byList: (list, label) => {
        if (list === "fournisseurs") return byLabel(fournisseurById, ["reference", "nomFournis", "titre"])(label);
        if (list === "agents") return byLabel(agentById, ["reference", "agentNom", "titre", "referenceAgent"])(label);
        if (list === "specs") return byLabel(specById, ["reference", "immat", "titre"])(label);
        if (list === "compteur") return byLabel(compteurById, ["reference", "refId", "id"])(label);
        return null;
      },
    };
  }, [specById, fournisseurById, agentById, compteurById]);

  const lookupLabel = (field: FieldDef, value: unknown): string => {
    if (value == null || value === "") return "—";
    const id = String(value);
    if (field.lookupList === "specsByImmat" || field.lookupList === "specs") { const s = specById.get(id); return s ? specLabel(s) : id; }
    if (field.lookupList === "compteurByRef" || field.lookupList === "compteur") {
      const s = compteurById.get(id);
      if (!s) return id;
      const spec = specById.get(String(s.vehiculeSpecId ?? ""));
      return spec ? vehicleOptionLabel(spec) : vehicleOptionLabel(s);
    }
    if (field.lookupList === "fournisseurs") { const s = fournisseurById.get(id); return s ? String(s.nomFournis ?? s.titre ?? id) : id; }
    if (field.lookupList === "agents") { const s = agentById.get(id); return s ? String(s.agentNom ?? s.titre ?? id) : id; }
    return id;
  };
  const localeOpts = (options: { id: string; label: string }[]) =>
    options.slice().sort((a, b) => a.label.localeCompare(b.label, "fr", { sensitivity: "base" }));

  const lookupOptions = (field: FieldDef): { id: string; label: string }[] => {
    const list = field.lookupList as string | undefined;
    if (list === "specsByImmat" || list === "specs") return localeOpts([...specById.values()].map((s) => ({ id: String(s.id), label: specLabel(s) })));
    if (list === "compteurByRef" || list === "compteur") return localeOpts([...compteurById.values()].map((s) => {
      const spec = specById.get(String(s.vehiculeSpecId ?? ""));
      return { id: String(s.id), label: spec ? vehicleOptionLabel(spec) : vehicleOptionLabel(s) };
    }));
    if (list === "fournisseurs") return localeOpts([...fournisseurById.values()].map((s) => ({ id: String(s.id), label: String(s.nomFournis ?? s.titre ?? s.id) })));
    if (list === "agents") return localeOpts([...agentById.values()].map((s) => ({ id: String(s.id), label: String(s.agentNom ?? s.titre ?? s.id) })));
    return [];
  };

  const compteurVehicleLabel = (row: Row) => {
    const spec = specById.get(String(row.vehiculeSpecId ?? ""));
    return spec ? vehicleOptionLabel(spec) : vehicleOptionLabel(row);
  };
  const issues = useMemo(() => computeDataIssues(vehicles), [vehicles]);
  const openIssue = (issue: DataIssue) => {
    if (issue.listKey === "specs") setSpecsEdit(issue.row);
    else setCompteurEdit(issue.row);
  };

  const exportKind = async (kind: "csv" | "xlsx" | "pdf") => {
    try {
      const headers = ["Immatriculation", "Marque", "Version", "Categorie", "Statut", "Service", "Budget", "Energie", "Type"];
      const rows: unknown[][] = vehicles.map((v) => [
        v.specs?.immat ?? v.specs?.titre ?? "", v.specs?.marque ?? "", v.specs?.version ?? "",
        v.specs?.categorie ?? "", v.specs?.statut ?? "", v.compteur?.service ?? "", v.compteur?.budget ?? "",
        v.specs?.energie ?? "", v.specs?.typeVehicule ?? "",
      ]);
      const stamp = new Date().toISOString().slice(0, 10);
      let path = "";
      if (kind === "csv") path = await saveExportFile(`nexus-fleet-parc-${stamp}.csv`, bytesToBase64(new TextEncoder().encode(toCsv(headers, rows))));
      else if (kind === "xlsx") path = await saveExportFile(`nexus-fleet-parc-${stamp}.xlsx`, bytesToBase64(toXlsx(headers, rows, "Parc vehicules")));
      else path = await saveExportFile(`nexus-fleet-parc-${stamp}.pdf`, bytesToBase64(toPdf(`Nexus Fleet - ${t("export.fleetReport")}`, rows.length ? rows.map((r) => r.join(" · ")) : [t("common.empty")])));
      setInfo(t("export.saved", { path }));
      setInfoFilePath(path);
    } catch (e) { setError(errMsg(e)); }
  };

  const changed = useCallback(() => { setTick((n) => n + 1); setBloc3Cycle((n) => n + 1); }, []);
  const canWriteFor = (key: FleetListKey) => roleCanWrite(ctx.session?.role, key);
  const setToast = (msg: string, filePath: string | null = null) => { setInfo(msg); setInfoFilePath(filePath); };
  const saved = () => { setToast(t("common.saved")); changed(); };

  const askDelete = (label: string, run: () => Promise<void>) => setPendingDelete({ label, run });
  const confirmPendingDelete = async () => {
    if (!pendingDelete) return;
    setDeleteBusy(true);
    try {
      await pendingDelete.run();
      setPendingDelete(null);
      setToast(t("common.deleted"));
      changed();
    } catch (e) { setError(errMsg(e)); } finally { setDeleteBusy(false); }
  };

  // V1.1.1 — références existantes d'une liste (génération max+1 côté formulaire/import CSV).
  const refsOf = (key: FleetListKey): string[] =>
    (docs[key] ?? []).flatMap((r) => [r.reference, r.refId, r.referenceAgent].map((v) => String(v ?? "").trim()).filter(Boolean));
  // V1.1.1 — suppression multiple après confirmation (les pages rendent BulkDeleteConfirmModal).
  const bulkDeleteFor = (key: FleetListKey) => async (rows: Row[]) => {
    const ids = rows.map((r) => String(r.id ?? "")).filter(Boolean);
    if (!ids.length) return;
    try {
      const n = await fleetDeleteBatch(ctx, key, ids);
      setToast(t("bulk.deleted", { count: n }));
      changed();
    } catch (e) { setError(errMsg(e)); }
  };

  // Barre d'outils unitaire : un seul bouton « + AJOUT … » (domaine de la vue) + « Importer (CSV) ».
  const listToolbar = (key: FleetListKey) => (
    <div className="mb-3 flex flex-wrap items-center justify-end gap-2">
      <button className={btnAdd} disabled={!canWriteFor(key)} onClick={() => setGenericCreate(key)}>
        {t(ADD_LABEL_KEYS[key])}
      </button>
      <button type="button" className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-dark focus-visible:ring-2 focus-visible:ring-accent" onClick={() => setImportList(key)}>
        📥 {t("import.open")}
      </button>
    </div>
  );

  const renderList = (key: FleetListKey) => (
    <div className="space-y-3">
      {listToolbar(key)}
      <CrudTable ctx={ctx} def={appDef(key)} lookupLabel={lookupLabel} lookupOptions={lookupOptions} onChanged={changed} externalAdd />
    </div>
  );

  // V1.0.1 — aide contextuelle de l'onglet courant dans les vues multi-listes.
  const TAB_HELP: Partial<Record<FleetListKey, string>> = {
    entretiens: "downtime", fournisseurs: "supplier", echeances: "controlTypes",
    equipementsSec: "safetyEquipment", relevesKm: "kmReading", consommationsCarb: "consumption",
    sinistres: "claim", conflitsOutlook: "outlookConflicts", cartesCarb: "supplier",
  };
  const tabsFor = (keys: FleetListKey[], active: FleetListKey) => (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      {keys.map((k) => (
        <button key={k} onClick={() => setTabs((p) => ({ ...p, [view]: k }))} className={`rounded-lg px-3 py-1.5 text-sm focus-visible:ring-2 focus-visible:ring-accent ${active === k ? "bg-accent text-white hover:bg-accent-dark" : "border border-border bg-card"}`}>
          {appDef(k).title}
        </button>
      ))}
      {TAB_HELP[active] && <InfoHelpButton helpKey={TAB_HELP[active]} />}
    </div>
  );
  const openConflicts = (docs.conflitsOutlook ?? []).filter((c) => c.statutConflit !== "Résolu").length;

  // Bloc 3 v1.0.0 : chargement des alertes persistées (échec silencieux → cloche inchangée).
  useEffect(() => {
    let cancelled = false;
    bloc3ListAlerts(ctx).then((a) => { if (!cancelled) setBloc3Alerts(a); }).catch(() => undefined);
    // Réglages d'escalade : seul l'interrupteur « Notifications bureau » est lu ici (échec silencieux → toasts inchangés).
    bloc3GetSettings(ctx).then((s) => { if (!cancelled) bloc3NotifRef.current = s.notificationsEnabled; }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [ctx, bloc3Cycle, tick, refreshNonce]);

  // V0.4.0 : notifications temps réel remontées à App (cloche) + navigation pilotée par la cloche.
  const notifications = useMemo(
    () => buildNotifications({
      vehicles,
      echeances: (docs.echeances ?? []) as never,
      releves: (docs.relevesKm ?? []) as never,
      conflits: docs.conflitsOutlook ?? [],
      specLabel: (v) => v.specs?.reference || v.specs?.immat || v.specs?.titre || v.compteur?.refId || "—",
      bloc3Alerts,
    }),
    [vehicles, docs.echeances, docs.relevesKm, docs.conflitsOutlook, bloc3Alerts],
  );
  // Bloc 3 v1.0.0 : toasts bureau immédiats pour les alertes critiques nouvellement actives.
  useEffect(() => {
    const fresh = bloc3Alerts.filter((a) => a.status !== "acknowledged" && isCriticalAlert(a) && !notifiedRef.current.has(a.id));
    if (fresh.length === 0) return;
    fresh.forEach((a) => notifiedRef.current.add(a.id));
    // Interrupteur « Notifications bureau » désactivé → pas de toast (les entrées de la cloche restent visibles).
    if (bloc3NotifRef.current === false) return;
    setToast(t("alerts.desktopToast", { label: fresh[0].vehicleLabel, count: fresh.length }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bloc3Alerts]);
  useEffect(() => { onNotifications?.(notifications); }, [notifications, onNotifications]);
  useEffect(() => {
    if (onNavigateRequest) setView(onNavigateRequest.view as ViewKey);
  }, [onNavigateRequest]);

  const closeToast = useCallback(() => { setInfo(""); setInfoFilePath(null); }, []);

  return (
    <div className="flex h-full min-h-0 w-full min-w-0 flex-1 overflow-hidden">
      <aside className={`no-print flex h-full shrink-0 flex-col overflow-y-auto bg-sidebar text-white transition-all duration-200 ${collapsed ? "w-16" : "w-64"}`}>
        <div className="flex min-h-full flex-col">
        {/* V0.4.2 : bouton discret de repli/dépli en tête de colonne latérale, état mémorisé. */}
        <div className={`flex px-3 pb-1 pt-3 ${collapsed ? "justify-center" : "justify-end"}`}>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? t("sidebar.expand") : t("sidebar.collapse")}
            aria-expanded={!collapsed}
            title={collapsed ? t("sidebar.expand") : t("sidebar.collapse")}
            className="flex h-7 w-7 items-center justify-center rounded-full text-lg font-bold leading-none text-white/90 hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white"
          >
            <span aria-hidden>{collapsed ? "›" : "‹"}</span>
          </button>
        </div>
        <nav className={`flex-1 space-y-5 py-4 ${collapsed ? "px-2" : "px-3"}`}>
          {["navFleet", "navOps", "navTech", "navManage"].map((sec) => (
            <div key={sec}>
              {!collapsed && (
                <p className="border-b border-white/20 px-2 pb-1 text-[11px] font-semibold uppercase tracking-widest text-white/80">{t(`nav.${sec}`)}</p>
              )}
              {NAV.filter((n) => n.section === sec).map((n) => (
                <button
                  key={n.key}
                  onClick={() => setView(n.key)}
                  title={collapsed ? navLabel(n.key) : undefined}
                  aria-label={collapsed ? navLabel(n.key) : undefined}
                  className={`relative mt-1 flex w-full items-center rounded-lg border-l-4 text-sm text-white focus-visible:ring-2 focus-visible:ring-white ${collapsed ? "justify-center px-2 py-2" : "gap-2 px-3 py-2 text-left"} ${view === n.key ? "border-white bg-slate-900/25 font-semibold" : "border-transparent hover:bg-white/20"}`}
                >
                  <NavIcon name={n.key} />
                  {!collapsed && <span className="truncate">{navLabel(n.key)}</span>}
                  {n.key === "conflits" && openConflicts > 0 && (
                    collapsed ? (
                      <span className="absolute right-1 top-1 rounded-full bg-red-500 px-1.5 py-px text-[10px] font-bold leading-tight text-white">{openConflicts}</span>
                    ) : (
                      <span className="ml-auto rounded-full bg-red-500 px-2 py-0.5 text-[11px] font-bold text-white">{openConflicts}</span>
                    )
                  )}
                </button>
              ))}
            </div>
          ))}
        </nav>
        {/* V0.4.2 : pied de sidebar — Administration (Admin) + Profil seul ; la déconnexion passe à « Quitter ✕ » en barre supérieure. */}
        <div className={`mt-auto border-t border-white/25 pb-4 pt-3 ${collapsed ? "px-2" : "px-3"}`}>
          {isAdminSession(ctx) && (
            <button
              onClick={() => setView("administration")}
              title={collapsed ? t("nav.administration") : undefined}
              aria-label={collapsed ? t("nav.administration") : undefined}
              className={`flex w-full items-center rounded-lg border-l-4 text-sm text-white focus-visible:ring-2 focus-visible:ring-white ${collapsed ? "justify-center px-2 py-2" : "gap-2 px-3 py-2 text-left"} ${view === "administration" ? "border-white bg-slate-900/25 font-semibold" : "border-transparent hover:bg-white/20"}`}
            >
              <NavIcon name="administration" />
              {!collapsed && <span className="truncate">{t("nav.administration")}</span>}
            </button>
          )}
          <button
            onClick={() => setView("profil")}
            title={collapsed ? t("nav.profil") : undefined}
            aria-label={collapsed ? t("nav.profil") : undefined}
            className={`mt-1 flex w-full items-center rounded-lg border-l-4 text-sm text-white focus-visible:ring-2 focus-visible:ring-white ${collapsed ? "justify-center px-2 py-2" : "gap-2 px-3 py-2 text-left"} ${view === "profil" ? "border-white bg-slate-900/25 font-semibold" : "border-transparent hover:bg-white/20"}`}
          >
            <NavIcon name="profil" />
            {!collapsed && (
              <span className="min-w-0 flex-1">
                <span className="block truncate">{t("nav.profil")}</span>
                <span className="block truncate text-[11px] text-white/80">{ctx.session?.username ?? ""}</span>
              </span>
            )}
          </button>
        </div>
        </div>
      </aside>

      <main className="h-full min-w-0 flex-1 overflow-y-auto p-6">
        {error && (
          <div className="mb-4 flex items-start gap-3 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200" role="alert">
            <span className="min-w-0 flex-1">{error}</span>
            <button type="button" aria-label={t("toast.close")} title={t("toast.close")} onClick={() => setError("")} className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-lg font-bold leading-none hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 dark:hover:bg-red-900">×</button>
          </div>
        )}
        {info && (
          <ToastBanner
            message={info}
            filePath={infoFilePath}
            onClose={closeToast}
            onReveal={(p) => { void import("@tauri-apps/plugin-opener").then((m) => m.revealItemInDir(p)).catch(() => undefined); }}
          />
        )}
        {renderView()}
        {importList && (
          <CsvImportModal ctx={ctx} listKey={importList} refs={refs} lookups={lookups} existingRefs={refsOf(importList)} onClose={() => setImportList(null)} onDone={changed} />
        )}
        {(specsCreate || specsEdit) && (
          <VehicleSpecsModal ctx={ctx} specs={specsEdit} refs={refs} lookupOptions={lookupOptions} existingRefs={refsOf("specs")}
            onClose={() => { setSpecsCreate(false); setSpecsEdit(null); }} onSaved={saved} />
        )}
        {(compteurCreate || compteurEdit) && (
          <CompteurModal ctx={ctx} compteur={compteurEdit} refs={refs} lookupOptions={lookupOptions} existingRefs={refsOf("compteur")}
            onClose={() => { setCompteurCreate(false); setCompteurEdit(null); }} onSaved={saved} />
        )}
        {genericCreate && (
          <ModalDialog wide onClose={() => setGenericCreate(null)} title={`${t(ADD_LABEL_KEYS[genericCreate])} — ${appDef(genericCreate).title}`}>
            <CrudForm
              embedded
              def={appDef(genericCreate)}
              initial={{}}
              lookupOptions={lookupOptions}
              existingRefs={refsOf(genericCreate)}
              busy={genericBusy}
              onCancel={() => setGenericCreate(null)}
              onSave={async (v) => {
                setGenericBusy(true);
                try {
                  await fleetUpsert(ctx, genericCreate, v);
                  setGenericCreate(null);
                  setToast(`${t("common.saved")} — ${t(ADD_LABEL_KEYS[genericCreate])}`);
                  changed();
                } catch (e) { setError(errMsg(e)); } finally { setGenericBusy(false); }
              }}
            />
          </ModalDialog>
        )}
        {pendingDelete && (
          <DeleteConfirmModal label={pendingDelete.label} busy={deleteBusy}
            onCancel={() => setPendingDelete(null)} onConfirm={() => void confirmPendingDelete()} />
        )}
      </main>
    </div>
  );
  function renderView() {
    if (view === "dashboard") {
      return (
        <Dashboard
          data={{
            vehicles, entretiens: docs.entretiens ?? [], echeances: docs.echeances ?? [], releves: docs.relevesKm ?? [],
            consommations: docs.consommationsCarb ?? [], sinistres: docs.sinistres ?? [], conflits: docs.conflitsOutlook ?? [],
          }}
          onExport={(k) => void exportKind(k)}
          onNavigate={(v) => setView(v as ViewKey)}
        />
      );
    }
    if (view === "parc") {
      return (
        <VehicleSpecsPage
          vehicles={vehicles}
          specs={docs.specs ?? []}
          canWrite={canWriteFor("specs")}
          onAdd={() => setSpecsCreate(true)}
          onImport={() => setImportList("specs")}
          onEdit={(row) => setSpecsEdit(row)}
          onDelete={(row) => askDelete(specLabel(row), () => fleetDelete(ctx, "specs", String(row.id ?? "")))}
          onBulkDelete={(rows) => void bulkDeleteFor("specs")(rows)}
        />
      );
    }
    if (view === "compteur") {
      return (
        <CompteurPage
          rows={docs.compteur ?? []}
          refs={refs}
          vehicleLabel={compteurVehicleLabel}
          canWrite={canWriteFor("compteur")}
          onAdd={() => setCompteurCreate(true)}
          onImport={() => setImportList("compteur")}
          onEdit={(row) => setCompteurEdit(row)}
          onDelete={(row) => askDelete(String(row.reference ?? row.refId ?? row.id ?? "—"), () => fleetDelete(ctx, "compteur", String(row.id ?? "")))}
          onBulkDelete={(rows) => void bulkDeleteFor("compteur")(rows)}
        />
      );
    }
    if (view === "entretiens") return <>{tabsFor(["entretiens", "fournisseurs"], tab)}{renderList(tab)}</>;
    if (view === "echeances") return <>{tabsFor(["echeances", "equipementsSec"], tab)}{renderList(tab)}</>;
    if (view === "carburant") {
      // Onglets pilules en haut, puis tableau unique de l'onglet actif (aucun tableau doublon au-dessus).
      return <>{tabsFor(["cartesCarb", "relevesKm", "sinistres", "consommationsCarb"], tab)}{renderList(tab)}</>;
    }
    if (view === "conflits") return <><div className="mb-3 flex items-center gap-1.5"><InfoHelpButton helpKey="outlookConflicts" /></div>{renderList("conflitsOutlook")}</>;
    if (view === "alertes") return <AlertsView ctx={ctx} onChanged={changed} onNotify={(m) => setToast(m)} />;
    if (view === "telemetrie") return <TelemetryView ctx={ctx} vehicles={vehicles} records={[]} />;
    if (view === "lom") return <RenewalLom vehicles={vehicles} releves={docs.relevesKm ?? []} />;
    if (view === "referentiels") return <>{tabsFor(["agents", "fournisseurs"], tab)}{renderList(tab === "agents" || tab === "fournisseurs" ? tab : "agents")}</>;
    if (view === "qualite") return <DataQualityView issues={issues} onEdit={openIssue} />;
    // V0.4.2 : « organisation » (ancien lien sidebar) reste reconnue en rétro-compatibilité et ouvre Administration sur l'onglet Organisation & Identité.
    if ((view as string) === "organisation") return isAdminSession(ctx) ? <Administration ctx={ctx} initialTab="organisation" /> : <p className="text-sm text-muted">{t("admin.adminRequired")}</p>;
    if (view === "administration") return isAdminSession(ctx) ? <Administration ctx={ctx} /> : <p className="text-sm text-muted">{t("admin.adminRequired")}</p>;
    if (view === "profil") return <ProfilPage ctx={ctx} onProfileSaved={(profile) => onProfileSaved?.(profile.displayName)} />;
    return (
      <section className="space-y-6">
        <div className="rounded-2xl border border-border bg-card p-5 shadow">
          <h2 className="mb-3 font-semibold">{t("explorer.title")}</h2>
          <ul className="divide-y divide-border text-sm">
            {(sync.length ? sync : LIST_DEFS.map((l) => ({ listKey: l.key, title: l.title, count: (docs[l.key] ?? []).length, loaded: true, message: null as string | null }))).map((s) => (
              <li key={s.listKey} className="flex justify-between py-2">
                <span>{s.title}</span><span className="text-muted">{s.loaded ? s.count : t("explorer.notLoaded")}{s.message ? ` · ${s.message}` : ""}</span>
              </li>
            ))}
          </ul>
        </div>
        {renderList("agents")}
        {renderList("fournisseurs")}
      </section>
    );
  }
}