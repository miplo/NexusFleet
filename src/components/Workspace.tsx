import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { HtcListKey, UnifiedVehicle } from "../types/fleet";
import { LIST_DEFS, listDef, type FieldDef } from "../lib/schemas";
import { errMsg, htcDelete, htcList, htcSyncStatus, htcUpsert, saveExportFile, unifiedVehicles, type StoreCtx } from "../types/fleet-adapter";
import { ADD_LABEL_KEYS } from "../lib/addLabels";
import type { LookupProvider } from "../lib/tsv";
import CrudTable, { type Row } from "./CrudTable";
import PasteImport from "./PasteImport";
import Dashboard from "./Dashboard";
import { VehicleFleet } from "./VehicleFleet";
import { FuelView, OrganizationView, RenewalLom, TelemetryView } from "./ExtraViews";
import VehicleModal from "./VehicleModal";
import ModalDialog from "./ModalDialog";
import { CrudForm } from "./CrudForm";
import { DeleteConfirmModal } from "./DeleteConfirmModal";
import { btnAdd, rowLabel } from "./ui";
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
  // Onglet actif par vue (indépendant) : évite d'afficher une liste d'une autre vue.
  const [tabs, setTabs] = useState<Record<string, HtcListKey>>({
    parc: "compteur", entretiens: "entretiens", echeances: "echeances", carburant: "cartesCarb", referentiels: "agents",
  });
  const tab = tabs[view] ?? "agents";
  const [vehicles, setVehicles] = useState<UnifiedVehicle[]>([]);
  const [docs, setDocs] = useState<Record<string, Row[]>>({});
  const [importList, setImportList] = useState<HtcListKey | null>(null);
  const [vehicleEdit, setVehicleEdit] = useState<{ compteur: Row | null; specs: Row | null } | null>(null);
  const [fuelEdit, setFuelEdit] = useState<Row | null>(null);
  const [fuelBusy, setFuelBusy] = useState(false);
  const [genericCreate, setGenericCreate] = useState<HtcListKey | null>(null);
  const [genericBusy, setGenericBusy] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{ label: string; run: () => Promise<void> } | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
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
  const canWriteFor = (key: HtcListKey) => roleCanWrite(ctx.session?.role, key);
  const canWrite = canWriteFor("specs");
  const isUnifiedVehicleList = (key: HtcListKey) => key === "compteur" || key === "specs";

  const openUnifiedEdit = (row: Row, key: HtcListKey) => {
    if (key === "specs") {
      const linked = (docs.compteur ?? []).find((c) => String(c.vehiculeSpecId ?? "") === String(row.id)) ?? null;
      setVehicleEdit({ specs: row, compteur: linked });
    } else {
      const linkedSpecId = row.vehiculeSpecId ? String(row.vehiculeSpecId) : "";
      const linked = linkedSpecId ? (docs.specs ?? []).find((s) => String(s.id) === linkedSpecId) ?? null : null;
      setVehicleEdit({ compteur: row, specs: linked });
    }
  };

  const askDelete = (label: string, run: () => Promise<void>) => setPendingDelete({ label, run });
  const confirmPendingDelete = async () => {
    if (!pendingDelete) return;
    setDeleteBusy(true);
    try {
      await pendingDelete.run();
      setPendingDelete(null);
      setInfo(t("common.deleted"));
      changed();
    } catch (e) { setError(errMsg(e)); } finally { setDeleteBusy(false); }
  };
  const deleteRow = (key: HtcListKey, row: Row) =>
    askDelete(rowLabel(row), async () => { await htcDelete(ctx, key, String(row.id ?? "")); });

  // Barre d'outils unitaire : bouton « + AJOUT … » visible (selon l'onglet actif) à côté de « Importer (coller) ».
  // Pour COMPTEUR/SPECS, l'ajout ouvre la fiche unifiée (création conjointe SPECS + COMPTEUR liée).
  const listToolbar = (key: HtcListKey) => (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <span />
      <div className="flex flex-wrap gap-2">
        <button
          className={btnAdd}
          disabled={!canWriteFor(key)}
          onClick={() => (isUnifiedVehicleList(key) ? setVehicleEdit({ compteur: null, specs: null }) : setGenericCreate(key))}
        >
          {t(ADD_LABEL_KEYS[key])}
        </button>
        <button type="button" className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-dark focus-visible:ring-2 focus-visible:ring-accent" onClick={() => setImportList(key)}>
          📋 {t("import.open")}
        </button>
      </div>
    </div>
  );

  const renderList = (key: HtcListKey) => (
    <div className="space-y-3">
      {listToolbar(key)}
      <CrudTable
        ctx={ctx}
        def={listDef(key)}
        lookupLabel={lookupLabel}
        lookupOptions={lookupOptions}
        onChanged={changed}
        externalAdd
        onEditExternal={isUnifiedVehicleList(key) ? (row: Row) => openUnifiedEdit(row, key) : undefined}
      />
      <div>
        <button className={btnAdd} disabled={!canWriteFor(key)}
          onClick={() => (isUnifiedVehicleList(key) ? setVehicleEdit({ compteur: null, specs: null }) : setGenericCreate(key))}>
          {t(ADD_LABEL_KEYS[key])}
        </button>
      </div>
    </div>
  );

  const tabsFor = (keys: HtcListKey[], active: HtcListKey) => (
    <div className="mb-4 flex flex-wrap gap-2">
      {keys.map((k) => (
        <button key={k} onClick={() => setTabs((p) => ({ ...p, [view]: k }))} className={`rounded-lg px-3 py-1.5 text-sm focus-visible:ring-2 focus-visible:ring-accent ${active === k ? "bg-accent text-white hover:bg-accent-dark" : "border border-border bg-card"}`}>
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
      </aside>

      <main className="min-w-0 flex-1 overflow-y-auto p-6">
        {error && <div className="mb-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200" role="alert">{error}</div>}
        {info && <div className="mb-4 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" role="status">{info}</div>}
        {renderView()}
        {importList && (
          <PasteImport ctx={ctx} def={listDef(importList)} lookups={lookups} onClose={() => setImportList(null)} onDone={changed} />
        )}
        {vehicleEdit && (
          <VehicleModal ctx={ctx} compteur={vehicleEdit.compteur} specs={vehicleEdit.specs} lookupOptions={lookupOptions}
            onClose={() => setVehicleEdit(null)} onSaved={() => { setInfo(t("common.saved")); changed(); }} />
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
                  await htcUpsert(ctx, genericCreate, v);
                  setGenericCreate(null);
                  setInfo(`${t("common.saved")} — ${t(ADD_LABEL_KEYS[genericCreate])}`);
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
        {fuelEdit && (
          <ModalDialog wide onClose={() => setFuelEdit(null)} title={`✏️ ${t("common.edit")} — ${t("fuel.title")}`}>
            <CrudForm
              embedded
              def={listDef("consommationsCarb")}
              initial={fuelEdit}
              lookupOptions={lookupOptions}
              busy={fuelBusy}
              onCancel={() => setFuelEdit(null)}
              onSave={async (v) => {
                setFuelBusy(true);
                try {
                  await htcUpsert(ctx, "consommationsCarb", v);
                  setFuelEdit(null);
                  setInfo(t("common.saved"));
                  changed();
                } catch (e) { setError(errMsg(e)); } finally { setFuelBusy(false); }
              }}
            />
          </ModalDialog>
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
          <VehicleFleet
            vehicles={vehicles}
            releves={docs.relevesKm ?? []}
            consommations={docs.consommationsCarb ?? []}
            echeances={docs.echeances ?? []}
            canWrite={canWrite}
            onEdit={(v) => setVehicleEdit({ compteur: (v.compteur as unknown as Row | null) ?? null, specs: (v.specs as unknown as Row | null) ?? null })}
            onAddVehicle={() => setVehicleEdit({ compteur: null, specs: null })}
            onDelete={(v) => {
              const label = v.specs?.immat ?? v.specs?.titre ?? v.compteur?.refId ?? v.compteur?.id ?? "—";
              askDelete(String(label), async () => {
                if (v.specs?.id) await htcDelete(ctx, "specs", String(v.specs.id));
                if (v.compteur?.id) await htcDelete(ctx, "compteur", String(v.compteur.id));
              });
            }}
          />
          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              {tabsFor(["compteur", "specs"], tab)}
              {listToolbar(tab)}
            </div>
            <CrudTable
              ctx={ctx}
              def={listDef(tab)}
              lookupLabel={lookupLabel}
              lookupOptions={lookupOptions}
              onChanged={changed}
              externalAdd
              onEditExternal={(row) => openUnifiedEdit(row, tab)}
            />
            <div className="mt-3">
              <button className={btnAdd} disabled={!canWriteFor(tab)}
                onClick={() => setVehicleEdit({ compteur: null, specs: null })}>
                {t(ADD_LABEL_KEYS[tab])}
              </button>
            </div>
          </div>
        </section>
      );
    }
    if (view === "entretiens") return <>{tabsFor(["entretiens", "fournisseurs"], tab)}{renderList(tab)}</>;
    if (view === "echeances") return <>{tabsFor(["echeances", "equipementsSec"], tab)}{renderList(tab)}</>;
    if (view === "carburant") {
      return (
        <section className="space-y-6">
          <FuelView
            rows={docs.consommationsCarb ?? []}
            vehicleLabel={(id) => lookupLabel({ key: "vehiculeCompteurId", label: "", kind: "lookup", lookupList: "compteurByRef", aliases: [] }, id)}
            canWrite={canWriteFor("consommationsCarb")}
            onAdd={() => setGenericCreate("consommationsCarb")}
            onEdit={(row) => setFuelEdit(row)}
            onDelete={(row) => deleteRow("consommationsCarb", row)}
          />
          <div>{tabsFor(["cartesCarb", "relevesKm", "sinistres", "consommationsCarb"], tab)}{renderList(tab)}</div>
        </section>
      );
    }
    if (view === "conflits") return renderList("conflitsOutlook");
    if (view === "telemetrie") return <TelemetryView ctx={ctx} vehicles={vehicles} records={[]} />;
    if (view === "lom") return <RenewalLom vehicles={vehicles} releves={docs.relevesKm ?? []} />;
    if (view === "referentiels") return <>{tabsFor(["agents", "fournisseurs"], tab)}{renderList(tab === "agents" || tab === "fournisseurs" ? tab : "agents")}</>;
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