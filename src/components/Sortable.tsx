import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  sortRows, type SortDirection, type SortState,
} from "../lib/tableSort";
import InfoHelpButton from "./InfoHelpButton";

export type { SortState, SortDirection };

/**
 * V0.3.9 — En-tête de colonne triable réutilisable pour tous les tableaux.
 * Affiche un chevron discret `↕` au repos ; `↑` (asc) / `↓` (desc) en `#62a6a7`
 * lorsque la colonne pilote le tri. Cycle : asc → desc → ordre par défaut.
 */
export function SortableColumnHeader({
  label, fieldKey, sort, onSort, className = "px-3 py-2", align, labelText, helpKey,
}: {
  label: ReactNode;
  fieldKey: string;
  sort: SortState | null;
  onSort: (key: string) => void;
  className?: string;
  align?: "left" | "right" | "center";
  labelText?: string;
  /** V1.0.1 — sujet d'aide contextuelle « ? » (helpTopics.<helpKey>), affiché hors du bouton de tri. */
  helpKey?: string;
}) {
  const { t } = useTranslation();
  const active = sort?.key === fieldKey;
  const dir: SortDirection | null = active ? sort.direction : null;
  const chevron = dir === "asc" ? "↑" : dir === "desc" ? "↓" : "↕";
  const hint = dir === "asc" ? t("sort.ascending") : dir === "desc" ? t("sort.descending") : t("sort.unsorted");
  const accessibleLabel = labelText ?? (typeof label === "string" ? label : undefined);
  const textAlign = align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left";
  const justify = align === "right" ? "justify-end" : align === "center" ? "justify-center" : "justify-start";
  return (
    <th
      className={`${className} ${textAlign} ${active ? "text-[#62a6a7]" : ""}`}
      aria-sort={dir === "asc" ? "ascending" : dir === "desc" ? "descending" : undefined}
      scope="col"
    >
      <button
        type="button"
        onClick={() => onSort(fieldKey)}
        title={`${t("sort.title")} — ${hint}`}
        aria-label={accessibleLabel ? `${accessibleLabel} : ${t("sort.title")} (${hint})` : t("sort.title")}
        aria-pressed={active}
        className={`group inline-flex items-center gap-1 rounded-md px-1 py-0.5 -mx-1 font-medium transition hover:text-[#62a6a7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#62a6a7] ${justify} ${active ? "text-[#62a6a7]" : ""}`}
      >
        <span>{label}</span>
        <span
          aria-hidden
          className={`text-[10px] leading-none transition ${active ? "text-[#62a6a7] opacity-100" : "text-muted opacity-50 group-hover:opacity-90"}`}
        >
          {chevron}
        </span>
      </button>
      {helpKey && <span className="ml-1 align-middle"><InfoHelpButton helpKey={helpKey} /></span>}
      <span className="sr-only">{t("sort.title")}: {hint}</span>
    </th>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function sortByKey<T extends Record<string, unknown>>(
  rows: T[], sort: SortState | null, locale?: string,
): T[] {
  return sortRows(rows, (r, k) => r[k], sort, locale);
}

/** Petit contrôle de filtre (liste déroulante) homogène avec les barres de filtres. */
export function FilterSelect({
  label, value, onChange, options, allLabel,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  allLabel?: string;
}) {
  return (
    <select
      aria-label={label}
      title={label}
      className="rounded-lg border border-border bg-card px-2 py-2 text-sm"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">{allLabel ?? label}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
}
