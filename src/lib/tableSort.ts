/**
 * V0.3.9 — Tri interactif typé des tableaux + options de filtres dynamiques.
 *
 * Comparaison intelligente : numérique réelle (montants « 2 500 € », km, années,
 * litres), chronologique pour les dates ISO (et JJ/MM/AAAA), booléenne, et
 * alphabétique naturelle (`localeCompare` avec `numeric: true`) pour les chaînes
 * — les références `…0001` à `…0038` se trient donc dans l'ordre numérique.
 * Les valeurs vides se placent toujours en fin de tri croissant.
 */

export type SortDirection = "asc" | "desc";
export interface SortState {
  key: string;
  direction: SortDirection;
}
export interface FilterOption {
  value: string;
  label: string;
}
export type DeadlineState = "overdue" | "soon" | "ok" | "none";
export const DEFAULT_REFERENCE_SORT: SortState = { key: "reference", direction: "asc" };
export const DEFAULT_COMPTEUR_SORT: SortState = { key: "refId", direction: "asc" };

/** Cycle de tri d'une colonne : (rien) → asc → desc → (rien = ordre par défaut). */
export function nextSortState(current: SortState | null, key: string): SortState | null {
  if (!current || current.key !== key) return { key, direction: "asc" };
  if (current.direction === "asc") return { key, direction: "desc" };
  return null;
}

function isEmptyValue(v: unknown): boolean {
  return v == null || (typeof v === "string" && v.trim() === "");
}

/** Nombre localisé FR/EN : « 12 500 », « 1 500,50 € », « 1.500 » (milliers), « 49.5 ». */
export function parseLocalizedNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  let s = value.trim().replace(/[\s\u00A0\u202F]/g, "").replace(/[\u20AC$\u00A3%]/g, "");
  if (s === "" || !/^-?[\d.,]+$/.test(s)) return null;
  if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) {
    // Points de milliers FR : 1.500 → 1500
    s = s.replace(/\./g, "");
  } else if (s.includes(",") && s.includes(".")) {
    // 1.500,50 (FR) ou 1,500.50 (EN) : le dernier séparateur est la décimale.
    if (s.lastIndexOf(",") > s.lastIndexOf(".")) s = s.replace(/\./g, "").replace(",", ".");
    else s = s.replace(/,/g, "");
  } else {
    s = s.replace(",", ".");
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Horodatage d'une date ISO (`AAAA-MM-JJ[THH:MM…]`) ou FR (`JJ/MM/AAAA`), sinon null. */
export function parseDateValue(v: unknown): number | null {
  if (v instanceof Date) {
    const t = v.getTime();
    return Number.isNaN(t) ? null : t;
  }
  if (typeof v !== "string") return null;
  const s = v.trim();
  if (/^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}.*)?$/.test(s)) {
    const t = Date.parse(s);
    return Number.isNaN(t) ? null : t;
  }
  const fr = s.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/);
  if (fr) {
    const t = new Date(Number(fr[3]), Number(fr[2]) - 1, Number(fr[1])).getTime();
    return Number.isNaN(t) ? null : t;
  }
  return null;
}

/** Comparaison typée de deux cellules (ordre croissant ; les vides en dernier). */
export function compareCellValues(a: unknown, b: unknown, locale?: string): number {
  const aEmpty = isEmptyValue(a);
  const bEmpty = isEmptyValue(b);
  if (aEmpty || bEmpty) return aEmpty && bEmpty ? 0 : aEmpty ? 1 : -1;
  if (typeof a === "boolean" && typeof b === "boolean") return (a ? 1 : 0) - (b ? 1 : 0);
  const da = parseDateValue(a);
  const db = parseDateValue(b);
  if (da !== null && db !== null) return da - db;
  const na = parseLocalizedNumber(a);
  const nb = parseLocalizedNumber(b);
  if (na !== null && nb !== null) return na - nb;
  return String(a).localeCompare(String(b), locale, { numeric: true, sensitivity: "base" });
}

/** Trie une copie stable des lignes selon l'état de tri (null = ordre par défaut inchangé). */
export function sortRows<T>(
  rows: T[],
  accessor: (row: T, key: string) => unknown,
  sort: SortState | null,
  locale?: string,
): T[] {
  if (!sort) return rows;
  const dir = sort.direction === "asc" ? 1 : -1;
  return rows
    .map((row, i) => ({ row, i }))
    .sort((x, y) => {
      const c = compareCellValues(accessor(x.row, sort.key), accessor(y.row, sort.key), locale) * dir;
      return c !== 0 ? c : x.i - y.i;
    })
    .map((x) => x.row);
}

/** État d'une échéance par rapport à aujourd'hui (aligné Rust `deadline_state`). */
export function deadlineState(value: unknown, today = new Date()): DeadlineState {
  const t = parseDateValue(value);
  if (t === null) return "none";
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((start(new Date(t)) - start(today)) / 86400000);
  if (days < 0) return "overdue";
  if (days <= 30) return "soon";
  return "ok";
}

/** Options distinctes d'un filtre, alimentées par les valeurs réellement présentes. */
export function distinctFilterOptions<T>(
  rows: T[],
  key: string,
  labelOf?: (row: T) => string,
): FilterOption[] {
  const map = new Map<string, string>();
  for (const r of rows) {
    const raw = (r as Record<string, unknown>)[key];
    const values = Array.isArray(raw) ? raw : [raw];
    for (const item of values) {
      if (item == null || String(item).trim() === "") continue;
      const v = String(item);
      if (!map.has(v)) map.set(v, labelOf ? labelOf(r) : v);
    }
  }
  return [...map.entries()]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: "base" }));
}

/** Fusionne les choix du modèle (enum) avec les valeurs présentes non prévues. */
export function mergeFilterOptions(base: string[], dynamic: FilterOption[]): FilterOption[] {
  const seen = new Set(base);
  const extra = dynamic.filter((o) => !seen.has(o.value));
  return [...base.map((b) => ({ value: b, label: b })), ...extra];
}
