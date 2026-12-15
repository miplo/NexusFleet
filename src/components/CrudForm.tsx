import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { FieldDef, ListDef } from "../lib/schemas";
import type { Row } from "./CrudTable";
import { btnGhost, btnPrimary } from "./ui";
import InfoHelpButton from "./InfoHelpButton";

const cls = "rounded-lg border border-border bg-transparent px-3 py-2 text-sm w-full";

export function CrudForm({ def, initial, onCancel, onSave, busy, lookupOptions, embedded, hideFooter, onChange }: {
  def: ListDef; initial: Row; onCancel: () => void; onSave: (v: Row) => void; busy?: boolean;
  lookupOptions?: (field: FieldDef) => { id: string; label: string }[];
  embedded?: boolean; hideFooter?: boolean; onChange?: (v: Row) => void;
}) {
  const { t } = useTranslation();
  const [value, setValue] = useState<Row>({ ...initial });
  const [error, setError] = useState("");
  const set = (k: string, v: unknown) => { const next = { ...value, [k]: v }; setValue(next); onChange?.(next); };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        // Champs obligatoires de la liste (ex. specs V0.3.7 : reference + immat) — jamais d'enregistrement partiel silencieux.
        const missing = def.requiredFields.filter((k) => value[k] == null || String(value[k]).trim() === "");
        if (missing.length > 0) {
          const f = def.fields.find((x) => x.key === missing[0]);
          setError(t("common.requiredMissing", { field: f?.label ?? missing[0] }));
          return;
        }
        setError("");
        onSave(value);
      }}
      className={embedded ? "space-y-4" : "space-y-4 rounded-2xl border border-border bg-card p-5 shadow"}
    >
      {error && <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200" role="alert">{error}</div>}
      {!embedded && <h3 className="font-semibold">{value.id ? t("common.edit") : t("common.new")} — {def.title}</h3>}
      <div className="grid gap-3 sm:grid-cols-2">
        {def.fields.map((f) => (
          <FieldInput key={f.key} field={f} value={value[f.key]} onChange={(v) => set(f.key, v)} lookupOptions={lookupOptions} />
        ))}
      </div>
      {!hideFooter && <div className="flex gap-2">
        <button type="submit" disabled={busy} className={btnPrimary}>{t("common.save")}</button>
        <button type="button" className={btnGhost} onClick={onCancel}>{t("common.cancel")}</button>
      </div>}
    </form>
  );
}

function FieldInput({ field, value, onChange, lookupOptions }: {
  field: FieldDef; value: unknown; onChange: (v: unknown) => void;
  lookupOptions?: (field: FieldDef) => { id: string; label: string }[];
}) {
  const { t } = useTranslation();
  // V1.0.1 — aide contextuelle « ? » à côté du libellé quand le champ est documenté dans schemas.ts.
  const label = (
    <span className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted">
      <span>{field.label}{field.required ? " *" : ""}</span>
      {field.helpKey && <InfoHelpButton helpKey={field.helpKey} />}
    </span>
  );
  if (field.kind === "bool") {
    return <label className="flex items-center gap-2">{label}<input type="checkbox" className="h-5 w-5 accent-[#62a6a7]" checked={value === true} onChange={(e) => onChange(e.target.checked)} /></label>;
  }
  if (field.kind === "select") {
    return (
      <label className="block">{label}
        <select className={cls} value={String(value ?? "")} onChange={(e) => onChange(e.target.value === "" ? null : e.target.value)}>
          <option value="">{t("common.none")}</option>
          {(field.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      </label>
    );
  }
  if (field.kind === "lookup") {
    const opts = lookupOptions?.(field) ?? [];
    return (
      <label className="block">{label}
        <select className={cls} value={String(value ?? "")} onChange={(e) => onChange(e.target.value === "" ? null : e.target.value)}>
          <option value="">{t("common.none")}</option>
          {opts.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
      </label>
    );
  }
  if (field.kind === "textarea") {
    return <label className="block sm:col-span-2">{label}<textarea className={cls} rows={3} value={String(value ?? "")} onChange={(e) => onChange(e.target.value || null)} /></label>;
  }
  if (field.kind === "date" || field.kind === "datetime") {
    return <label className="block">{label}<input type={field.kind === "datetime" ? "datetime-local" : "date"} className={cls} value={String(value ?? "").slice(0, field.kind === "datetime" ? 16 : 10)} onChange={(e) => onChange(e.target.value || null)} /></label>;
  }
  if (field.kind === "number" || field.kind === "money") {
    return <label className="block">{label}<input type="number" step="any" className={cls} value={value == null ? "" : String(value)} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))} /></label>;
  }
  return <label className="block">{label}<input className={cls} value={String(value ?? "")} onChange={(e) => onChange(e.target.value || null)} /></label>;
}