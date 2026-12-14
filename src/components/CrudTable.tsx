import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { FleetListKey } from "../types/fleet";
import type { FieldDef, ListDef } from "../lib/schemas";
import { errMsg, fleetDelete, fleetList, fleetUpsert, roleCanWrite, type StoreCtx } from "../types/fleet-adapter";
import { ADD_LABEL_KEYS } from "../lib/addLabels";
import { CrudForm } from "./CrudForm";
import ModalDialog from "./ModalDialog";
import { DeleteConfirmModal } from "./DeleteConfirmModal";
import { btnAdd, btnGhost, rowLabel, strVal } from "./ui";

export type Row = Record<string, unknown>;
export type LookupResolver = (field: FieldDef, value: unknown) => string;

interface Props {
  ctx: StoreCtx;
  def: ListDef;
  lookupLabel?: LookupResolver;
  lookupOptions?: (field: FieldDef) => { id: string; label: string }[];
  filterExtra?: React.ReactNode;
  onChanged?: () => void;
  title?: string;
  readOnlyNote?: boolean;
  /** Si l'édition unitaire est déléguée au parent (ex. fiche véhicule unifiée), la modale n'est pas rendue ici. */
  onEditExternal?: (row: Row) => void;
  /** Si la création unitaire est déléguée au parent, le bouton « + Ajouter … » n'est pas rendu ici (évite les doublons). */
  externalAdd?: boolean;
}

export default function CrudTable({ ctx, def, lookupLabel, lookupOptions, filterExtra, onChanged, title, onEditExternal, externalAdd }: Props) {
  const { t } = useTranslation();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Row | null>(null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toDelete, setToDelete] = useState<Row | null>(null);
  const [notice, setNotice] = useState("");

  const canWrite = roleCanWrite(ctx.session?.role, def.key);
  const load = async () => {
    setLoading(true);
    try {
      const data = await fleetList(ctx, def.key as FleetListKey);
      setRows(data);
      setError("");
    } catch (e) { setError(errMsg(e)); } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, [def.key]); // eslint-disable-line react-hooks/exhaustive-deps

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => def.fields.some((f) => String(r[f.key] ?? "").toLowerCase().includes(q)));
  }, [rows, search, def.fields]);

  const save = async (value: Row) => {
    setBusy(true);
    try {
      await fleetUpsert(ctx, def.key as FleetListKey, value);
      setCreating(false); setEditing(null);
      setNotice(t("common.saved"));
      await load();
      onChanged?.();
    } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  };
  const del = async (r: Row) => {
    setBusy(true);
    try {
      await fleetDelete(ctx, def.key as FleetListKey, String(r.id ?? ""));
      setToDelete(null);
      setNotice(t("common.deleted"));
      await load();
      onChanged?.();
    } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{title ?? def.title}</h2>
          <p className="text-sm text-muted">{rows.length} {t("common.records")}{canWrite ? ` · ${t("common.writable")}` : ""}</p>
        </div>
        {canWrite && !externalAdd && <button className={btnAdd} disabled={!canWrite} onClick={() => setCreating(true)}>{t(ADD_LABEL_KEYS[def.key as FleetListKey])}</button>}
      </div>
      {error && <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200" role="alert">{error}</div>}
      {notice && <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" role="status">{notice}</div>}
      {toDelete && (
        <DeleteConfirmModal label={rowLabel(toDelete)} busy={busy}
          onCancel={() => setToDelete(null)} onConfirm={() => void del(toDelete)} />
      )}
      {!onEditExternal && (creating || editing) && (
        <ModalDialog wide title={`${editing ? t("common.edit") : t(ADD_LABEL_KEYS[def.key as FleetListKey])} — ${def.title}`}
          onClose={() => { setCreating(false); setEditing(null); }}>
          <CrudForm embedded def={def} initial={editing ?? {}} lookupOptions={lookupOptions}
            onCancel={() => { setCreating(false); setEditing(null); }} onSave={(v) => void save(v)} busy={busy} />
        </ModalDialog>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <input className="w-64 rounded-lg border border-border bg-card px-3 py-2 text-sm" placeholder={t("common.search")} value={search} onChange={(e) => setSearch(e.target.value)} />
        {filterExtra}
        <button className={btnGhost} onClick={() => void load()}>{t("common.refresh")}</button>
      </div>
      {loading ? <p className="text-sm text-muted">{t("common.loading")}</p> : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border text-muted">
                {def.fields.slice(0, 8).map((f) => <th key={f.key} className="px-3 py-2 font-medium">{f.label}</th>)}
                <th className="px-3 py-2 text-right">{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r, i) => (
                <tr key={String(r.id ?? i)} className="border-t border-border hover:bg-surface">
                  {def.fields.slice(0, 8).map((f) => (
                    <td key={f.key} className="max-w-[220px] truncate px-3 py-2">
                      {f.kind === "lookup" && lookupLabel ? lookupLabel(f, r[f.key]) : strVal(r[f.key])}
                    </td>
                  ))}
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    <button className={btnGhost} disabled={!canWrite}
                      onClick={() => (onEditExternal ? onEditExternal(r) : setEditing(r))}>✏️ {t("common.edit")}</button>{" "}
                    <button className={btnGhost} disabled={!canWrite || busy} onClick={() => setToDelete(r)}>🗑 {t("common.delete")}</button>
                  </td>
                </tr>
              ))}
              {visible.length === 0 && <tr><td colSpan={9} className="px-3 py-6 text-center text-muted">{t("common.empty")}</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {canWrite && !externalAdd && (
        <div>
          <button className={btnAdd} disabled={!canWrite} onClick={() => setCreating(true)}>{t(ADD_LABEL_KEYS[def.key as FleetListKey])}</button>
        </div>
      )}
    </section>
  );
}