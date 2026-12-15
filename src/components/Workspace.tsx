import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { FleetListKey, UnifiedVehicle } from "../types/fleet";
import { LIST_DEFS, listDef, type FieldDef } from "../lib/schemas";
import { errMsg, fleetDelete, fleetList, fleetSyncStatus, fleetUpsert, saveExportFile, unifiedVehicles, type StoreCtx } from "../types/fleet-adapter";
import { ADD_LABEL_KEYS } from "../lib/addLabels";
import type { LookupProvider } from "../lib/tsv";
import CrudTable, { type Row } from "./CrudTable";
import PasteImport from "./PasteImport";
import Dashboard from "./Dashboard";
import VehicleSpecsPage from "./VehicleSpecsPage";
import CompteurPage from "./CompteurPage";
import { OrganizationView, RenewalLom, TelemetryView } from "./ExtraViews";
import VehicleSpecsModal from "./VehicleSpecsModal";
import CompteurModal from "./CompteurModal";
import ModalDialog from "./ModalDialog";
import { CrudForm } from "./CrudForm";
import { DeleteConfirmModal } from "./DeleteConfirmModal";
import Administration from "./Administration";
import ProfilPage from "./ProfilPage";
import ToastBanner from "./ToastBanner";
import { NavIcon } from "./NavIcons";
import { btnAdd } from "./ui";
import { bytesToBase64, toCsv, toPdf, toXlsx } from "../lib/exporters";
import { isAdminSession, roleCanWrite } from "../types/fleet-adapter";
import { buildNotifications, type FleetNotification } from "../lib/notifications";

export type ViewKey = "dashboard" | "parc" | "compteur" | "entretiens" | "echeances" | "carburant" | "conflits" | "telemetrie" | "lom" | "organisation" | "referentiels" | "administration" | "profil";

const NAV: { key: ViewKey; section: string }[] = [
  { key: "dashboard", section: "navFleet" },
  { key: "parc", section: "navFleet" },
  { key: "compteur", section: "navFleet" },
  { key: "entretiens", section: "navOps" },
  { key: "echeances", section: "navOps" },
  { key: "carburant", section: "navOps" },
  { key: "conflits", section: "navOps" },
  { key: "telemetrie", section: "navTech" },
  { key: "lom", section: "navTech" },
  { key: "referentiels", section: "navManage" },
  { key: "organisation", section: "navManage" },
];
const ALL_KEYS: FleetListKey[] = ["entretiens", "echeances", "relevesKm", "consommationsCarb", "cartesCarb", "sinistres", "equipementsSec", "conflitsOutlook", "agents", "fournisseurs", "compteur", "specs"];

export default function Workspace({ ctx, onNotifications, onNavigateRequest, onProfileSaved, onLogout, refreshNonce }: {
  ctx: StoreCtx;
  onNotifications?: (items: FleetNotification[]) => void;
  onNavigateRequest?: { view: string; nonce: number } | null;
  onProfileSaved?: (displayName: string) => void;
  onLogout?: () => void;
  refreshNonce?: number;
}) {
  const { t } = useTranslation();
  const [view, setView] = useState<ViewKey>("dashboard");
  // Onglet actif par vue (indépendant) : évite d'afficher une liste d'une autre vue.
  const [tabs, setTabs] = useState<Record<string, FleetListKey>>({
    entretiens: "entretiens", echeances: "echeances", carburant: "cartesCarb", referentiels: "agents",
  });
  const tab = tabs[view] ?? "agents";
  const [vehicles, setVehicles] = useState<UnifiedVehicle[]>([]);
  const [docs, setDocs] = useState<Record<string, Row[]>>({});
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

  const specById = useMemo(() => new Map((docs.specs ?? []).map((s) => [String(s.id), s])), [docs.specs]);
  // Libellé véhicule « Référence — Titre (Immat.) » (V0.3.7, modale Compteur + tableaux).
  const specLabel = (s: Row): string => {
    const ref = String(s.reference ?? "").trim();
    const titre = String(s.titre ?? "").trim();
    const immat = String(s.immat ?? "").trim();
    if (ref && titre && immat) return `${ref} — ${titre} (${immat})`;
    if (ref && titre) return `${ref} — ${titre}`;
    return ref || titre || immat || String(s.id ?? "—");
  };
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
      compteurByRef: (label) => byLabel(compteurById, ["refId", "id"])(label),
      byList: (list, label) => {
        if (list === "fournisseurs") return byLabel(fournisseurById, ["nomFournis", "titre"])(label);
        if (list === "agents") return byLabel(agentById, ["agentNom", "titre", "referenceAgent"])(label);
        if (list === "specs") return byLabel(specById, ["reference", "immat", "titre"])(label);
        if (list === "compteur") return byLabel(compteurById, ["refId", "id"])(label);
        return null;
      },
    };
  }, [specById, fournisseurById, agentById, compteurById]);

  const lookupLabel = (field: FieldDef, value: unknown): string => {
    if (value == null || value === "") return "—";
    const id = String(value);
    if (field.lookupList === "specsByImmat" || field.lookupList === "specs") { const s = specById.get(id); return s ? specLabel(s) : id; }
    if (field.lookupList === "compteurByRef" || field.lookupList === "compteur") { const s = compteurById.get(id); return s ? String(s.refId ?? s.id) : id; }
    if (field.lookupList === "fournisseurs") { const s = fournisseurById.get(id); return s ? String(s.nomFournis ?? s.titre ?? id) : id; }
    if (field.lookupList === "agents") { const s = agentById.get(id); return s ? String(s.agentNom ?? s.titre ?? id) : id; }
    return id;
  };
  const lookupOptions = (field: FieldDef): { id: string; label: string }[] => {
    const list = field.lookupList as string | undefined;
    if (list === "specsByImmat" || list === "specs") return [...specById.values()].map((s) => ({ id: String(s.id), label: specLabel(s) }));
    if (list === "compteurByRef" || list === "compteur") return [...compteurById.values()].map((s) => ({ id: String(s.id), label: String(s.refId ?? s.id) }));
    if (list === "fournisseurs") return [...fournisseurById.values()].map((s) => ({ id: String(s.id), label: String(s.nomFournis ?? s.titre ?? s.id) }));
    if (list === "agents") return [...agentById.values()].map((s) => ({ id: String(s.id), label: String(s.agentNom ?? s.titre ?? s.id) }));
    return [];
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

  const changed = useCallback(() => setTick((n) => n + 1), []);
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

  // Barre d'outils unitaire : un seul bouton « + AJOUT … » (domaine de la vue) + « Importer (coller) ».
  const listToolbar = (key: FleetListKey) => (
    <div className="mb-3 flex flex-wrap items-center justify-end gap-2">
      <button className={btnAdd} disabled={!canWriteFor(key)} onClick={() => setGenericCreate(key)}>
        {t(ADD_LABEL_KEYS[key])}
      </button>
      <button type="button" className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-dark focus-visible:ring-2 focus-visible:ring-accent" onClick={() => setImportList(key)}>
        📋 {t("import.open")}
      </button>
    </div>
  );

  const renderList = (key: FleetListKey) => (
    <div className="space-y-3">
      {listToolbar(key)}
      <CrudTable ctx={ctx} def={listDef(key)} lookupLabel={lookupLabel} lookupOptions={lookupOptions} onChanged={changed} externalAdd />
    </div>
  );

  const tabsFor = (keys: FleetListKey[], active: FleetListKey) => (
    <div className="mb-4 flex flex-wrap gap-2">
      {keys.map((k) => (
        <button key={k} onClick={() => setTabs((p) => ({ ...p, [view]: k }))} className={`rounded-lg px-3 py-1.5 text-sm focus-visible:ring-2 focus-visible:ring-accent ${active === k ? "bg-accent text-white hover:bg-accent-dark" : "border border-border bg-card"}`}>
          {listDef(k).title}
        </button>
      ))}
    </div>
  );
  const openConflicts = (docs.conflitsOutlook ?? []).filter((c) => c.statutConflit !== "Résolu").length;

  // V0.4.0 : notifications temps réel remontées à App (cloche) + navigation pilotée par la cloche.
  const notifications = useMemo(
    () => buildNotifications({
      vehicles,
      echeances: (docs.echeances ?? []) as never,
      releves: (docs.relevesKm ?? []) as never,
      conflits: docs.conflitsOutlook ?? [],
      specLabel: (v) => v.specs?.reference || v.specs?.immat || v.specs?.titre || v.compteur?.refId || "—",
    }),
    [vehicles, docs.echeances, docs.relevesKm, docs.conflitsOutlook],
  );
  useEffect(() => { onNotifications?.(notifications); }, [notifications, onNotifications]);
  useEffect(() => {
    if (onNavigateRequest) setView(onNavigateRequest.view as ViewKey);
  }, [onNavigateRequest]);

  const closeToast = useCallback(() => { setInfo(""); setInfoFilePath(null); }, []);

  return (
    <div className="flex h-full min-h-0 w-full min-w-0 flex-1 overflow-hidden">
      <aside className="no-print flex h-full w-64 shrink-0 flex-col overflow-y-auto bg-sidebar text-white">
        <div className="flex min-h-full flex-col">
        <nav className="flex-1 space-y-5 px-3 py-4">
          {["navFleet", "navOps", "navTech", "navManage"].map((sec) => (
            <div key={sec}>
              <p className="border-b border-white/20 px-2 pb-1 text-[11px] font-semibold uppercase tracking-widest text-white/80">{t(`nav.${sec}`)}</p>
              {NAV.filter((n) => n.section === sec).map((n) => (
                <button
                  key={n.key}
                  onClick={() => setView(n.key)}
                  className={`mt-1 flex w-full items-center gap-2 rounded-lg border-l-4 px-3 py-2 text-left text-sm text-white focus-visible:ring-2 focus-visible:ring-white ${view === n.key ? "border-white bg-slate-900/25 font-semibold" : "border-transparent hover:bg-white/20"}`}
                >
                  <NavIcon name={n.key} /><span className="truncate">{t(`nav.${n.key}`)}</span>
                  {n.key === "conflits" && openConflicts > 0 && (
                    <span className="ml-auto rounded-full bg-red-500 px-2 py-0.5 text-[11px] font-bold text-white">{openConflicts}</span>
                  )}
                </button>
              ))}
            </div>
          ))}
        </nav>
        {/* V0.4.0 : pied de sidebar — Administration (Admin), Profil + Se déconnecter (tous rôles). */}
        <div className="mt-auto border-t border-white/25 px-3 pb-4 pt-3">
          {isAdminSession(ctx) && (
            <button
              onClick={() => setView("administration")}
              className={`flex w-full items-center gap-2 rounded-lg border-l-4 px-3 py-2 text-left text-sm text-white focus-visible:ring-2 focus-visible:ring-white ${view === "administration" ? "border-white bg-slate-900/25 font-semibold" : "border-transparent hover:bg-white/20"}`}
            >
              <NavIcon name="administration" /><span className="truncate">{t("nav.administration")}</span>
            </button>
          )}
          <button
            onClick={() => setView("profil")}
            className={`mt-1 flex w-full items-center gap-2 rounded-lg border-l-4 px-3 py-2 text-left text-sm text-white focus-visible:ring-2 focus-visible:ring-white ${view === "profil" ? "border-white bg-slate-900/25 font-semibold" : "border-transparent hover:bg-white/20"}`}
          >
            <NavIcon name="profil" />
            <span className="min-w-0 flex-1">
              <span className="block truncate">{t("nav.profil")}</span>
              <span className="block truncate text-[11px] text-white/80">{ctx.session?.username ?? ""}</span>
            </span>
          </button>
          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="mt-1 flex w-full items-center gap-2 rounded-lg border-l-4 border-transparent px-3 py-2 text-left text-sm text-white hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white"
            >
              <span aria-hidden className="inline-flex h-7 w-7 shrink-0 items-center justify-center bg-transparent"><svg viewBox="0 0 24 24" width="20" height="20" focusable="false"><path d="M10 5 4 11l6 6M4 11h9a5 5 0 0 1 5 5" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
              <span className="truncate">{t("common.logout")}</span>
            </button>
          )}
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
          <PasteImport ctx={ctx} def={listDef(importList)} lookups={lookups} onClose={() => setImportList(null)} onDone={changed} />
        )}
        {(specsCreate || specsEdit) && (
          <VehicleSpecsModal ctx={ctx} specs={specsEdit} lookupOptions={lookupOptions}
            onClose={() => { setSpecsCreate(false); setSpecsEdit(null); }} onSaved={saved} />
        )}
        {(compteurCreate || compteurEdit) && (
          <CompteurModal ctx={ctx} compteur={compteurEdit} lookupOptions={lookupOptions}
            onClose={() => { setCompteurCreate(false); setCompteurEdit(null); }} onSaved={saved} />
        )}
        {genericCreate && (
          <ModalDialog wide onClose={() => setGenericCreate(null)} title={`${t(ADD_LABEL_KEYS[genericCreate])} — ${listDef(genericCreate).title}`}>
            <CrudForm
              embedded
              def={listDef(genericCreate)}
              initial={{}}
              lookupOptions={lookupOptions}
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
        />
      );
    }
    if (view === "compteur") {
      return (
        <CompteurPage
          rows={docs.compteur ?? []}
          canWrite={canWriteFor("compteur")}
          onAdd={() => setCompteurCreate(true)}
          onImport={() => setImportList("compteur")}
          onEdit={(row) => setCompteurEdit(row)}
          onDelete={(row) => askDelete(String(row.refId ?? row.id ?? "—"), () => fleetDelete(ctx, "compteur", String(row.id ?? "")))}
        />
      );
    }
    if (view === "entretiens") return <>{tabsFor(["entretiens", "fournisseurs"], tab)}{renderList(tab)}</>;
    if (view === "echeances") return <>{tabsFor(["echeances", "equipementsSec"], tab)}{renderList(tab)}</>;
    if (view === "carburant") {
      // Onglets pilules en haut, puis tableau unique de l'onglet actif (aucun tableau doublon au-dessus).
      return <>{tabsFor(["cartesCarb", "relevesKm", "sinistres", "consommationsCarb"], tab)}{renderList(tab)}</>;
    }
    if (view === "conflits") return renderList("conflitsOutlook");
    if (view === "telemetrie") return <TelemetryView ctx={ctx} vehicles={vehicles} records={[]} />;
    if (view === "lom") return <RenewalLom vehicles={vehicles} releves={docs.relevesKm ?? []} />;
    if (view === "referentiels") return <>{tabsFor(["agents", "fournisseurs"], tab)}{renderList(tab === "agents" || tab === "fournisseurs" ? tab : "agents")}</>;
    if (view === "organisation") return <OrganizationView />;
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