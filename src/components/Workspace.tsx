import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { HtcListKey, UnifiedVehicle } from "../types/fleet";
import { LIST_DEFS, listDef, type FieldDef } from "../lib/schemas";
import { errMsg, htcList, htcSyncStatus, saveExportFile, unifiedVehicles, type StoreCtx } from "../types/fleet-adapter";
import type { LookupProvider } from "../lib/tsv";
import CrudTable, { type Row } from "./CrudTable";
import PasteImport from "./PasteImport";
import Dashboard from "./Dashboard";
import { VehicleFleet } from "./VehicleFleet";
import { FuelView, OrganizationView, RenewalLom, TelemetryView } from "./ExtraViews";
import VehicleModal from "./VehicleModal";
import { bytesToBase64, toCsv, toPdf, toXlsx } from "../lib/exporters";
import { roleCanWrite } from "../types/fleet-adapter";

export type ViewKey = "dashboard" | "parc" | "entretiens" | "echeances" | "carburant" | "conflits" | "telemetrie" | "lom" | "organisation" | "referentiels" | "administration";

const NAV: { key: ViewKey; icon: string; section: string }[] = [
  { key: "dashboard", icon: "▦", section: "navFleet" },
  { key: "parc", icon: "🚗", section: "navFleet" },
  { key: "entretiens", icon: "🔧", section: "navOps" },
  { key: "echeances", icon: "🛡", section: "navOps" },
  { key: "carburant", icon: "⛽", section: "navOps" },
  { key: "conflits", icon: "⚠", section: "navOps" },
  { key: "telemetrie", icon: "📡", section: "navTech" },
  { key: "lom", icon: "♻", section: "navTech" },
  { key: "referentiels", icon: "👥", section: "navManage" },
  { key: "organisation", icon: "🏢", section: "navManage" },
  { key: "administration", icon: "⚙", section: "navManage" },
];
const ALL_KEYS: HtcListKey[] = ["entretiens", "echeances", "relevesKm", "consommationsCarb", "cartesCarb", "sinistres", "equipementsSec", "conflitsOutlook", "agents", "fournisseurs", "compteur", "specs"];

export default function Workspace({ ctx }: { ctx: StoreCtx }) {
  const { t } = useTranslation();
  const [view, setView] = useState<ViewKey>("dashboard");
  const [tab, setTab] = useState<HtcListKey>("compteur");
  const [vehicles, setVehicles] = useState<UnifiedVehicle[]>([]);
  const [docs, setDocs] = useState<Record<string, Row[]>>({});
  const [importList, setImportList] = useState<HtcListKey | null>(null);
  const [vehicleEdit, setVehicleEdit] = useState<{ compteur: Row | null; specs: Row | null } | null>(null);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [sync, setSync] = useState<{ listKey: string; title: string; count: number; loaded: boolean; message?: string | null }[]>([]);
  const [tick, setTick] = useState(0);

  const reload = useCallback(async () => {
    try {
      const [u, s] = await Promise.all([
        unifiedVehicles(ctx.mode, ctx.profile),
        htcSyncStatus(ctx.mode, ctx.profile).catch(() => []),
      ]);
      setVehicles(u); setSync(s);
      const loaded: Record<string, Row[]> = {};
      for (const k of ALL_KEYS) loaded[k] = await htcList(ctx, k).catch(() => [] as Row[]);
      setDocs(loaded); setError("");
    } catch (e) { setError(errMsg(e)); }
  }, [ctx]);

  useEffect(() => { void reload(); }, [reload, tick]);

  const specById = useMemo(() => new Map((docs.specs ?? []).map((s) => [String(s.id), s])), [docs.specs]);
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
        for (const row of specById.values()) if (norm(String(row.immat ?? "")) === l || norm(String(row.titre ?? "")) === l) return String(row.id);
        return null;
      },
      compteurByRef: (label) => byLabel(compteurById, ["refId", "id"])(label),
      byList: (list, label) => {
        if (list === "fournisseurs") return byLabel(fournisseurById, ["nomFournis", "titre"])(label);
        if (list === "agents") return byLabel(agentById, ["agentNom", "titre", "referenceAgent"])(label);
        if (list === "specs") return byLabel(specById, ["immat", "titre"])(label);
        if (list === "compteur") return byLabel(compteurById, ["refId", "id"])(label);
        return null;
      },
    };
  }, [specById, fournisseurById, agentById, compteurById]);

  const lookupLabel = (field: FieldDef, value: unknown): string => {
    if (value == null || value === "") return "—";
    const id = String(value);
    if (field.lookupList === "specsByImmat" || field.lookupList === "specs") { const s = specById.get(id); return s ? String(s.immat ?? s.titre ?? id) : id; }
    if (field.lookupList === "compteurByRef" || field.lookupList === "compteur") { const s = compteurById.get(id); return s ? String(s.refId ?? s.id) : id; }
    if (field.lookupList === "fournisseurs") { const s = fournisseurById.get(id); return s ? String(s.nomFournis ?? s.titre ?? id) : id; }
    if (field.lookupList === "agents") { const s = agentById.get(id); return s ? String(s.agentNom ?? s.titre ?? id) : id; }
    return id;
  };
  const lookupOptions = (field: FieldDef): { id: string; label: string }[] => {
    const list = field.lookupList as string | undefined;
    if (list === "specsByImmat" || list === "specs") return [...specById.values()].map((s) => ({ id: String(s.id), label: String(s.immat ?? s.titre ?? s.id) }));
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
    } catch (e) { setError(errMsg(e)); }
  };

  const changed = () => setTick((n) => n + 1);
  const canWrite = roleCanWrite(ctx.session?.role, "specs");
  const renderList = (key: HtcListKey) => (
    <div className="space-y-3">
      <div className="flex flex-wrap justify-end gap-2">
        {canWrite && (key === "compteur" || key === "specs") && (
          <button className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-dark focus-visible:ring-2 focus-visible:ring-accent" onClick={() => setVehicleEdit({ compteur: null, specs: null })}>
            + {t("fleet.addVehicle")}
          </button>
        )}
        <button className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-dark focus-visible:ring-2 focus-visible:ring-accent" onClick={() => setImportList(key)}>
          📋 {t("import.open")}
        </button>
      </div>
      <CrudTable ctx={ctx} def={listDef(key)} lookupLabel={lookupLabel} lookupOptions={lookupOptions} onChanged={changed} />
    </div>
  );
  const tabsFor = (keys: HtcListKey[]) => (
    <div className="mb-4 flex flex-wrap gap-2">
      {keys.map((k) => (
        <button key={k} onClick={() => setTab(k)} className={`rounded-lg px-3 py-1.5 text-sm focus-visible:ring-2 focus-visible:ring-accent ${tab === k ? "bg-accent text-white hover:bg-accent-dark" : "border border-border bg-card"}`}>
          {listDef(k).title}
        </button>
      ))}
    </div>
  );
  const openConflicts = (docs.conflitsOutlook ?? []).filter((c) => c.statutConflit !== "Résolu").length;

  return (
    <div className="flex w-full min-w-0 flex-1">
      <aside className="no-print flex w-64 shrink-0 flex-col bg-sidebar text-white">
        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {["navFleet", "navOps", "navTech", "navManage"].map((sec) => (
            <div key={sec}>
              <p className="border-b border-white/20 px-2 pb-1 text-[11px] font-semibold uppercase tracking-widest text-white/80">{t(`nav.${sec}`)}</p>
              {NAV.filter((n) => n.section === sec).map((n) => (
                <button
                  key={n.key}
                  onClick={() => setView(n.key)}
                  className={`mt-1 flex w-full items-center gap-2 rounded-lg border-l-4 px-3 py-2 text-left text-sm text-white focus-visible:ring-2 focus-visible:ring-white ${view === n.key ? "border-white bg-slate-900/25 font-semibold" : "border-transparent hover:bg-white/20"}`}
                >
                  <span aria-hidden>{n.icon}</span>{t(`nav.${n.key}`)}
                  {n.key === "conflits" && openConflicts > 0 && (
                    <span className="ml-auto rounded-full bg-red-500 px-2 py-0.5 text-[11px] font-bold text-white">{openConflicts}</span>
                  )}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="border-t border-white/20 px-5 py-3 text-xs text-white/80">
          {ctx.session ? `${t("session.welcome")} ${ctx.session.username}` : ctx.mode} · v0.3.1
        </div>
      </aside>

      <main className="min-w-0 flex-1 overflow-y-auto p-6">
        {error && <div className="mb-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200" role="alert">{error}</div>}
        {info && <div className="mb-4 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" role="status">{info}</div>}
        {renderView()}
        {importList && (
          <PasteImport ctx={ctx} def={listDef(importList)} lookups={lookups} onClose={() => setImportList(null)} onDone={changed} />
        )}
        {vehicleEdit && (
          <VehicleModal ctx={ctx} compteur={vehicleEdit.compteur} specs={vehicleEdit.specs} lookupOptions={lookupOptions} onClose={() => setVehicleEdit(null)} onChanged={changed} />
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
        <section className="space-y-5">
          <VehicleFleet vehicles={vehicles} releves={docs.relevesKm ?? []} consommations={docs.consommationsCarb ?? []} echeances={docs.echeances ?? []} />
          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              {tabsFor(["compteur", "specs"])}
              <div className="flex flex-wrap gap-2">
                {canWrite && (
                  <button className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-dark focus-visible:ring-2 focus-visible:ring-accent" onClick={() => setVehicleEdit({ compteur: null, specs: null })}>
                    + {t("fleet.addVehicle")}
                  </button>
                )}
                <button className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-dark focus-visible:ring-2 focus-visible:ring-accent" onClick={() => setImportList(tab)}>📋 {t("import.open")}</button>
              </div>
            </div>
            <CrudTable ctx={ctx} def={listDef(tab)} lookupLabel={lookupLabel} lookupOptions={lookupOptions} onChanged={changed} />
          </div>
        </section>
      );
    }
    if (view === "entretiens") return <>{tabsFor(["entretiens", "fournisseurs"])}{renderList(tab)}</>;
    if (view === "echeances") return <>{tabsFor(["echeances", "equipementsSec"])}{renderList(tab)}</>;
    if (view === "carburant") {
      return (
        <section className="space-y-6">
          <FuelView rows={docs.consommationsCarb ?? []} vehicleLabel={(id) => lookupLabel({ key: "vehiculeCompteurId", label: "", kind: "lookup", lookupList: "compteurByRef", aliases: [] }, id)} />
          <div>{tabsFor(["cartesCarb", "relevesKm", "sinistres", "consommationsCarb"])}{renderList(tab)}</div>
        </section>
      );
    }
    if (view === "conflits") return renderList("conflitsOutlook");
    if (view === "telemetrie") return <TelemetryView ctx={ctx} vehicles={vehicles} records={[]} />;
    if (view === "lom") return <RenewalLom vehicles={vehicles} releves={docs.relevesKm ?? []} />;
    if (view === "referentiels") return <>{tabsFor(["agents", "fournisseurs"])}{renderList(tab === "agents" || tab === "fournisseurs" ? tab : "agents")}</>;
    if (view === "organisation") return <OrganizationView />;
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