import { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { parseMultiValue, type FieldDef, type ListDef } from "../lib/schemas";
import type { Row } from "./CrudTable";
import { btnGhost, btnPrimary } from "./ui";
import InfoHelpButton from "./InfoHelpButton";
import { loadOrg } from "./ui";
import { nextReferenceForList, normalizeReferenceDigits, normalizeReferencePrefix } from "../lib/references";

const cls = "rounded-lg border border-border bg-transparent px-3 py-2 text-sm w-full";

export function CrudForm({ def, initial, onCancel, onSave, busy, lookupOptions, embedded, hideFooter, onChange, existingRefs }: {
  def: ListDef; initial: Row; onCancel: () => void; onSave: (v: Row) => void; busy?: boolean;
  lookupOptions?: (field: FieldDef) => { id: string; label: string }[];
  embedded?: boolean; hideFooter?: boolean; onChange?: (v: Row) => void;
  /** V1.1.1 — références existantes de la liste pour pré-remplir la prochaine référence (création). */
  existingRefs?: Iterable<string>;
}) {
  const { t } = useTranslation();
  // V1.1.1 — création : référence pré-remplie (max + 1) ; modification : référence existante inchangée (immuable).
  // Compteur historique : `refId` migré vers `reference` quand ce dernier est absent.
  const seeded: Row = { ...initial };
  if (!seeded.reference && initial.refId) seeded.reference = initial.refId;
  if (!seeded.id && !seeded.reference && existingRefs) {
    const org = loadOrg();
    const generated = nextReferenceForList(def.key, normalizeReferencePrefix(org.referencePrefix), normalizeReferenceDigits(org.referenceDigits), existingRefs);
    if (generated) seeded.reference = generated;
  }
  const [value, setValue] = useState<Row>(seeded);
  const [error, setError] = useState("");
  const set = (k: string, v: unknown) => { const next = { ...value, [k]: v }; setValue(next); onChange?.(next); };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter") return;
      const target = e.target as HTMLElement;
      const tagName = target.tagName.toLowerCase();
      if (tagName === "textarea") return;
      if (tagName === "select") return;
      if (target.className && target.className.includes("btnGhost") && (target.textContent?.includes("Annuler") || target.textContent?.includes("Close") || target.textContent?.includes("Cancel"))) return;
      const form = (e.target as HTMLElement)?.closest("form");
      if (form) form.requestSubmit?.();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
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
        // V1.1.1 — Compteur : budget optionnel (« Budget général » par défaut), sentinelles ignorées, refId = reference.
        const payload: Row = { ...value };
        if (def.key === "compteur") {
          const sentinel = [";", "-", "N/C", "NON", "Inconnu", "N/A"];
          for (const f of def.fields) {
            const v = payload[f.key];
            if (typeof v === "string" && sentinel.includes(v.trim())) payload[f.key] = null;
          }
          if (!payload.budget || !String(payload.budget).trim()) payload.budget = "Budget général";
          if (payload.reference) payload.refId = payload.reference;
        }
        for (const f of def.fields) if (f.kind === "multi") payload[f.key] = parseMultiValue(payload[f.key]);
        onSave(payload);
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
      {(field.isReference || field.kind === "reference") && <span aria-hidden title={t("common.referenceLocked")}>🔒</span>}
    </span>
  );
  // V1.1.1 — référence auto-générée et immuable : lecture seule, fond grisé, cadenas.
  if (field.kind === "reference" || field.isReference) {
    return (
      <label className="block">{label}
        <input className={`${cls} bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300`} readOnly disabled
          value={String(value ?? "")} aria-readonly="true" title={t("common.referenceLocked")} />
      </label>
    );
  }
  // V1.1.1 — champs libres avec suggestions (datalist) : Service/Budget Compteur acceptent tout texte légitime.
  if (field.kind === "datalist") {
    const listId = `datalist-${field.key}`;
    return (
      <label className="block">{label}
        <input className={cls} list={listId} value={String(value ?? "")}
          onChange={(e) => onChange(e.target.value || null)} />
        <datalist id={listId}>
          {(field.options ?? []).map((o) => <option key={o} value={o} />)}
        </datalist>
      </label>
    );
  }
  if (field.kind === "bool") {
    return <label className="flex items-center gap-2">{label}<input type="checkbox" className="h-5 w-5 accent-[#62a6a7]" checked={value === true} onChange={(e) => onChange(e.target.checked)} /></label>;
  }
  if (field.kind === "multi") {
    const selected = parseMultiValue(value);
    const options = field.options ?? [];
    const toggle = (option: string) => onChange(selected.includes(option) ? selected.filter((v) => v !== option) : [...selected, option]);
    const extra = selected.filter((v) => !options.includes(v));
    return (
      <div className="block sm:col-span-2">
        {label}
        <div className="flex flex-wrap gap-2">
          {options.map((option) => (
            <label key={option} className="flex items-center gap-1.5 rounded-lg border border-border px-2 py-1 text-xs">
              <input type="checkbox" className="h-4 w-4 accent-[#62a6a7]" checked={selected.includes(option)} onChange={() => toggle(option)} />
              {option}
            </label>
          ))}
          {options.length === 0 && <span className="text-xs text-muted">{t("referentials.empty")}</span>}
        </div>
        {extra.length > 0 && <p className="mt-1 text-xs text-muted">{t("referentials.keptValues", { values: extra.join(", ") })}</p>}
      </div>
    );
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