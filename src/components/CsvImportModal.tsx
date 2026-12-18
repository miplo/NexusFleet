import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { AppReferentials, FleetListKey } from "../types/fleet";
import { listDef } from "../lib/schemas";
import { buildCsvTemplate, cleanCsvCell, downloadCsvTemplate, matchCsvHeaders, parseCsv, parseCsvMultiCell } from "../lib/csv";
import { errMsg, fleetImport, type StoreCtx } from "../types/fleet-adapter";
import ModalDialog from "./ModalDialog";
import { btnGhost, btnPrimary, loadOrg } from "./ui";
import { normalizeReferenceDigits, normalizeReferencePrefix, generateNextReference, REFERENCE_CONTEXTS } from "../lib/references";

type Row = Record<string, unknown>;
interface PreviewRow { index: number; data: Row; errors: string[] }
interface ImportState { headerMode: boolean }
const SENTINELS = [";", "-", "N/C", "NON", "Inconnu", "N/A"];
type Lookups = { specsByImmat: (l: string) => string | null; compteurByRef: (l: string) => string | null; byList: (list: FleetListKey, l: string) => string | null };

/** V1.1.1 — import CSV fichier (remplace le presse-papiers). Référence vide auto-générée, fournie unique conservée. */
export default function CsvImportModal({ ctx, listKey, refs, lookups, existingRefs, onClose, onDone }: {
  ctx: StoreCtx; listKey: FleetListKey; refs?: AppReferentials; lookups?: Lookups;
  existingRefs?: string[]; onClose: () => void; onDone?: () => void;
}) {
  const { t } = useTranslation();
  const def = listDef(listKey, refs);
  const [busy, setBusy] = useState(false);
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<PreviewRow[]>([]);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [drag, setDrag] = useState(false);
  const [importState, setImportState] = useState<ImportState>({ headerMode: false });
  const inputRef = useRef<HTMLInputElement>(null);
  const validCount = rows.filter((r) => r.errors.length === 0).length;
  return (
    <ModalDialog wide onClose={onClose} title={`📥 ${t("import.title")} — ${def.title}`}>
      <Body {...{ def, listKey, refs, lookups, existingRefs, busy, setBusy, fileName, setFileName, rows, setRows, notice, setNotice, error, setError, drag, setDrag, inputRef, validCount, onClose, onDone, ctx, importState, setImportState }} />
    </ModalDialog>
  );
}

function Body(p: {
  def: ReturnType<typeof listDef>; listKey: FleetListKey; refs?: AppReferentials; lookups?: Lookups; existingRefs?: string[];
  busy: boolean; setBusy: (v: boolean) => void; fileName: string; setFileName: (v: string) => void;
  rows: PreviewRow[]; setRows: (v: PreviewRow[]) => void; notice: string; setNotice: (v: string) => void;
  error: string; setError: (v: string) => void; drag: boolean; setDrag: (v: boolean) => void;
  inputRef: React.RefObject<HTMLInputElement | null>; importState: ImportState; setImportState: (v: ImportState) => void; validCount: number; onClose: () => void; onDone?: () => void; ctx: StoreCtx;
}) {
  const { t } = useTranslation();
  const { def, listKey } = p;
  const handleFile = async (file: File) => {
    p.setError(""); p.setNotice("");
    try {
      const grid = parseCsv(await file.text());
      if (!grid.length) { p.setError(t("csvImport.emptyFile")); p.setRows([]); return; }
      const org = loadOrg();
      const prefix = normalizeReferencePrefix(org.referencePrefix);
      const digits = normalizeReferenceDigits(org.referenceDigits);
      const code = REFERENCE_CONTEXTS[listKey];
      const seen = [...(p.existingRefs ?? [])];
      // V1.1.1 — mapping par en-tête si la 1re ligne y ressemble (sinon positionnel sur toutes les lignes).
      const mapping = matchCsvHeaders(grid[0], listKey, p.refs);
      const byHeader = mapping.usedHeader;
      p.setImportState({ headerMode: byHeader });
      const start = byHeader ? 1 : 0;
      const preview: PreviewRow[] = [];
      const inFileRefs = new Map<string, number>();
      for (let i = start; i < grid.length; i++) {
        const data: Row = {}; const errors: string[] = [];
        def.fields.forEach((f, fi) => {
          const colIdx = byHeader ? mapping.colForField[fi] : fi;
          const raw = colIdx >= 0 ? cleanCsvCell(grid[i][colIdx] ?? "") : "";
          if (f.kind === "reference") {
            data[f.key] = raw === "" ? (code ? generateNextReference(prefix, code, digits, seen) : "") : raw.toUpperCase();
            if (data[f.key]) seen.push(String(data[f.key]));
            return;
          }
          if (raw === "" || SENTINELS.includes(raw)) { data[f.key] = null; return; }
          if (f.kind === "multi") { data[f.key] = parseCsvMultiCell(raw); return; }
          if (f.kind === "number" || f.kind === "money") {
            const n = Number(raw.replace(/\s/g, "").replace(",", "."));
            if (Number.isNaN(n)) errors.push(f.label); else data[f.key] = n;
            return;
          }
          if (f.kind === "bool") { data[f.key] = ["true", "oui", "1", "yes"].includes(raw.toLowerCase()); return; }
          if (f.kind === "date" || f.kind === "datetime") {
            const m = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
            data[f.key] = m ? `${m[3]}-${m[2]}-${m[1]}` : raw; return;
          }
          if (f.kind === "lookup" || f.lookupList) {
            const r = f.lookupList === "specsByImmat" ? p.lookups?.specsByImmat(raw)
              : f.lookupList === "compteurByRef" ? p.lookups?.compteurByRef(raw)
              : p.lookups?.byList(f.lookupList as FleetListKey, raw);
            data[f.key] = r ?? (raw || null);
            if (!r && raw) errors.push(`${f.label} : ${raw}`);
            return;
          }
          data[f.key] = raw;
        });
        const ref = String(data.reference ?? "");
        if (ref && (p.existingRefs ?? []).some((e) => e.toUpperCase() === ref.toUpperCase())) errors.push(t("csvImport.duplicateReference"));
        if (ref) {
          const key = ref.toUpperCase();
          if (inFileRefs.has(key)) errors.push(t("csvImport.duplicateReference"));
          else inFileRefs.set(key, i + 1);
        }
        if (listKey === "compteur" && ref) data.refId = ref;
        if (listKey === "agents" && ref) data.referenceAgent = ref;
        for (const req of def.requiredFields) if (data[req] == null || String(data[req]).trim() === "") errors.push(`${req} *`);
        preview.push({ index: i + 1, data, errors });
      }
      p.setFileName(file.name); p.setRows(preview);
    } catch (e) { p.setError(errMsg(e)); }
  };

  const doImport = async () => {
    const valid = p.rows.filter((r) => r.errors.length === 0).map((r) => r.data);
    if (!valid.length) return;
    p.setBusy(true); p.setError("");
    try {
      const res = await fleetImport(p.ctx, listKey, valid);
      const imported = (res as unknown as { imported?: number })?.imported ?? valid.length;
      p.setNotice(t("csvImport.imported", { count: imported })); p.onDone?.(); p.onClose();
    } catch (e) { p.setError(errMsg(e)); } finally { p.setBusy(false); }
  };
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">{t("csvImport.hint")}</p>
      {p.importState.headerMode && <p className="text-xs text-muted" role="status">{t("csvImport.headerDetected")}</p>}
      <div className="rounded-xl border border-border bg-surface p-3 text-sm">
        <p className="mb-1 font-semibold">{t("csvImport.expectedColumns")}</p>
        <p className="break-words">{def.fields.map((f) => `${f.label}${f.required || def.requiredFields.includes(f.key) ? " *" : ""}`).join(" ; ")}</p>
        <p className="mt-1 text-xs text-muted">{t("csvImport.referenceRule")}</p>
        <p className="mt-1 text-xs text-muted">{t("csvImport.multiHint")}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btnGhost} onClick={() => void downloadCsvTemplate(listKey, p.refs)}>📥 {t("csvImport.downloadTemplate")}</button>
        <button type="button" className={btnGhost} onClick={() => p.inputRef.current?.click()}>📄 {p.fileName || t("csvImport.chooseFile")}</button>
        <input ref={p.inputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleFile(f); }} />
      </div>
      <div onDragOver={(e) => { e.preventDefault(); p.setDrag(true); }} onDragLeave={() => p.setDrag(false)}
        onDrop={(e) => { e.preventDefault(); p.setDrag(false); const f = e.dataTransfer.files?.[0]; if (f) void handleFile(f); }}
        className={`rounded-xl border-2 border-dashed p-6 text-center text-sm ${p.drag ? "border-accent bg-accent/10" : "border-border"}`}>{t("csvImport.dropHint")}</div>
      {p.error && <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200" role="alert">{p.error}</div>}
      {p.notice && <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" role="status">{p.notice}</div>}
      {p.rows.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm" role="status">{t("csvImport.previewSummary", { total: p.rows.length, valid: p.validCount })}</p>
          <div className="max-h-64 overflow-auto rounded-lg border border-border">
            <table className="w-full text-left text-sm">
              <thead><tr className="border-b border-border text-muted"><th className="px-3 py-2">#</th><th className="px-3 py-2">{t("fleet.reference")}</th><th className="px-3 py-2">{t("csvImport.rowStatus")}</th></tr></thead>
              <tbody>{p.rows.map((r) => (
                <tr key={r.index} className="border-t border-border"><td className="px-3 py-2">{r.index}</td><td className="px-3 py-2">{String(r.data.reference ?? "—")}</td><td className="px-3 py-2">{r.errors.length === 0 ? "✅" : r.errors.join(" · ")}</td></tr>
              ))}</tbody>
            </table>
          </div>
          <div className="flex gap-2">
            <button type="button" className={btnPrimary} disabled={p.busy || p.validCount === 0} onClick={() => void doImport()}>{t("csvImport.importRows", { count: p.validCount })}</button>
            <button type="button" className={btnGhost} disabled={p.busy} onClick={p.onClose}>{t("common.cancel")}</button>
          </div>
        </div>
      )}
      <details className="text-xs text-muted"><summary>{t("csvImport.templatePreview")}</summary>
        <pre className="mt-2 overflow-auto rounded-lg bg-surface p-3">{buildCsvTemplate(listKey, p.refs).replace(/^\uFEFF/, "")}</pre></details>
    </div>
  );
}
