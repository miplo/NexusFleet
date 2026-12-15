import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { ListDef } from "../lib/schemas";
import { autoMapColumns, buildImportRows, detectHeader, gridColumnLimit, parseTsvGrid, type LookupProvider, type ParsedRow } from "../lib/tsv";
import { errMsg, fleetImport, roleCanWrite, type StoreCtx } from "../types/fleet-adapter";
import type { FleetListKey } from "../types/fleet";
import { btnGhost, btnPrimary } from "./ui";
import ModalDialog from "./ModalDialog";
import { SortableColumnHeader, type SortState } from "./Sortable";
import { compareCellValues, nextSortState } from "../lib/tableSort";

const badge: Record<ParsedRow["status"], string> = {
  valid: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-100",
  warning: "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-100",
  error: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-100",
};

export default function PasteImport({ ctx, def, lookups, onClose, onDone }: {
  ctx: StoreCtx; def: ListDef; lookups: LookupProvider;
  onClose: () => void; onDone?: () => void;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState("");
  const [hasHeader, setHasHeader] = useState<boolean | null>(null);
  const [mapping, setMapping] = useState<(string | null)[] | null>(null);
  const [result, setResult] = useState("");
  const [importError, setImportError] = useState("");
  const [busy, setBusy] = useState(false);

  const grid = useMemo(() => (text.trim() ? parseTsvGrid(text) : []), [text]);
  const headerDetected = hasHeader ?? (grid.length > 0 ? detectHeader(grid, def) : false);
  const colCount = grid[0]?.length ?? 0;
  const effectiveMapping = useMemo(
    () => mapping ?? autoMapColumns(def, headerDetected && grid[0] ? grid[0] : null, colCount),
    [mapping, def, headerDetected, grid, colCount],
  );
  const dataRows = headerDetected ? grid.slice(1) : grid;
  const parsed: ParsedRow[] = useMemo(
    () => (dataRows.length ? buildImportRows(def, dataRows, effectiveMapping, lookups) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [def, text, effectiveMapping, headerDetected, lookups],
  );
  const importable = parsed.filter((r) => r.status !== "error");
  const canWrite = roleCanWrite(ctx.session?.role, def.key);
  // V0.3.9 — tri chevrons de l'aperçu d'import (#, statut traduit, données JSON).
  const [sort, setSort] = useState<SortState | null>(null);
  const onSort = (key: string) => setSort((cur) => nextSortState(cur, key));
  const sortedParsed = useMemo(() => {
    if (!sort) return parsed;
    const dir = sort.direction === "asc" ? 1 : -1;
    const val = (r: ParsedRow): unknown => {
      if (sort.key === "__index") return r.index;
      if (sort.key === "__status") return t(`import.status_${r.status}`);
      return JSON.stringify(r.values);
    };
    return parsed
      .map((r, i) => ({ r, i }))
      .sort((a, b) => compareCellValues(val(a.r), val(b.r)) * dir || a.i - b.i)
      .map((x) => x.r);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parsed, sort]);

  const doImport = async () => {
    setBusy(true);
    setImportError("");
    try {
      const res = await fleetImport(ctx, def.key as FleetListKey, importable.map((r) => r.values));
      setResult(t("import.done", { n: res.imported }) + (res.errors.length ? " · " + res.errors.join(" | ") : ""));
      onDone?.();
    } catch (e) {
      // V0.3.7 : échec backend → message détaillé visible (jamais silencieux).
      setImportError(`${t("import.failed")} : ${errMsg(e)}`);
      setResult("");
    } finally { setBusy(false); }
  };

  return (
    <ModalDialog wide onClose={onClose} title={<span>{t("import.title")} — {def.title}<span className="mt-1 block text-sm font-normal text-muted">{t("import.hint")}</span></span>}>
      <div>

        <textarea
          className="h-36 w-full rounded-lg border border-border bg-transparent p-3 font-mono text-xs"
          placeholder={t("import.placeholder")}
          value={text}
          onChange={(e) => { setText(e.target.value); setMapping(null); setHasHeader(null); }}
          onPaste={(e) => { setText(e.clipboardData.getData("text")); setMapping(null); setHasHeader(null); }}
          autoFocus
        />

        {grid.length > 0 && (
          <>
            <label className="mt-3 flex items-center gap-2 text-sm">
              <input
                type="checkbox" className="h-4 w-4 accent-[#62a6a7]" checked={headerDetected}
                onChange={(e) => { setHasHeader(e.target.checked); setMapping(null); }}
              />
              {t("import.hasHeader")}
            </label>

            <h4 className="mt-4 text-sm font-semibold">{t("import.mapping")}</h4>
            <div className="mt-2 flex flex-wrap gap-2">
              {(headerDetected && grid[0] ? grid[0] : Array.from({ length: colCount }, (_, i) => `#${i + 1}`)).map((src, i) => (
                <label key={i} className="flex items-center gap-1 text-xs">
                  <span className="max-w-[140px] truncate rounded bg-surface px-2 py-1" title={src}>{src}</span>
                  <select
                    className="rounded border border-border bg-transparent px-1 py-1"
                    value={effectiveMapping[i] ?? ""}
                    onChange={(e) => {
                      const next = [...effectiveMapping];
                      next[i] = e.target.value || null;
                      setMapping(next);
                    }}
                  >
                    <option value="">{!headerDetected && i >= gridColumnLimit(def) ? t("import.ignoreColumn") : t("import.ignore")}</option>
                    {def.fields.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
                  </select>
                </label>
              ))}
            </div>
          <div className="mt-4">
            <h4 className="text-sm font-semibold">
              {t("import.preview")} — {parsed.length} {t("common.records")} · {importable.length} {t("import.importable")}
            </h4>
            <div className="mt-2 max-h-72 overflow-auto rounded-lg border border-border">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-surface text-muted">
                    <SortableColumnHeader label="#" fieldKey="__index" sort={sort} onSort={onSort} className="px-2 py-1" />
                    <SortableColumnHeader label={t("import.status")} labelText={t("import.status")} fieldKey="__status" sort={sort} onSort={onSort} className="px-2 py-1" />
                    <SortableColumnHeader label={t("import.data")} labelText={t("import.data")} fieldKey="__data" sort={sort} onSort={onSort} className="px-2 py-1" />
                    <th className="px-2 py-1">{t("import.messages")}</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedParsed.map((r) => (
                    <tr key={r.index} className="border-t border-border align-top">
                      <td className="px-2 py-1">{r.index + 1}</td>
                      <td className="px-2 py-1"><span className={`rounded-full px-2 py-0.5 font-medium ${badge[r.status]}`}>{t(`import.status_${r.status}`)}</span></td>
                      <td className="max-w-[360px] truncate px-2 py-1" title={JSON.stringify(r.values)}>{JSON.stringify(r.values)}</td>
                      <td className="px-2 py-1 text-muted">{r.messages.join(" · ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {importError && <p className="mt-3 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200" role="alert">{importError}</p>}
            {result && <p className="mt-3 rounded-lg border border-border bg-surface px-3 py-2 text-sm" role="status">{result}</p>}
            <div className="mt-4 flex gap-2">
              <button className={btnPrimary} disabled={!canWrite || busy || importable.length === 0} onClick={() => void doImport()}>
                {t("import.importN", { n: importable.length })}
              </button>
              <button className={btnGhost} onClick={onClose}>{t("common.close")}</button>
            </div>
            {!canWrite && <p className="mt-2 text-xs text-muted">{t("common.readOnly")}</p>}
          </div>
          </>
        )}
      </div>
    </ModalDialog>
  );
}