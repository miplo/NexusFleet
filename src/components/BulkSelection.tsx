import { useTranslation } from "react-i18next";
import { btnGhost } from "./ui";

/** V1.1.1 — case à cocher d'en-tête (sélection visible, état indeterminate). */
export function SelectAllCheckbox({ checked, indeterminate, onChange, label }: {
  checked: boolean; indeterminate: boolean; onChange: (v: boolean) => void; label: string;
}) {
  return (
    <input type="checkbox" className="h-4 w-4 accent-[#62a6a7]" checked={checked}
      ref={(el) => { if (el) el.indeterminate = indeterminate; }}
      onChange={(e) => onChange(e.target.checked)} aria-label={label} />
  );
}

/** V1.1.1 — case à cocher de ligne (stopPropagation : ne déclenche pas l'ouverture du détail). */
export function RowCheckbox({ checked, disabled, onChange, label }: {
  checked: boolean; disabled?: boolean; onChange: (v: boolean) => void; label: string;
}) {
  return (
    <input type="checkbox" className="h-4 w-4 accent-[#62a6a7]" checked={checked} disabled={disabled}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => { e.stopPropagation(); onChange(e.target.checked); }} aria-label={label} />
  );
}

/** V1.1.1 — barre d'action de suppression multiple (visible si sélection non vide). */
export function BulkDeleteBar({ count, busy, onClear, onDelete }: {
  count: number; busy?: boolean; onClear: () => void; onDelete: () => void;
}) {
  const { t } = useTranslation();
  if (count === 0) return null;
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2 dark:bg-red-950/40" role="status">
      <span className="text-sm font-medium">{t("bulk.selectedCount", { count })}</span>
      <button type="button" className={btnGhost} onClick={onClear}>{t("bulk.deselect")}</button>
      <button type="button" disabled={busy}
        className="rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50"
        onClick={onDelete}>🗑️ {t("bulk.deleteSelection", { count })}</button>
    </div>
  );
}

/** `selectedRowClass` est partagé via `ui.ts` (lint react-refresh : fichier composants uniquement). */
