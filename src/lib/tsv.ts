import type { FieldDef, ListDef } from "./schemas";
import type { FleetListKey } from "../types/fleet";

/** Parse du TSV copié depuis Lists « Modifier en mode grille » ou Excel :
 *  tabulations comme séparateurs, guillemets gérant cellules multi-lignes et
 *  tabulations/newlines internes, guillemets doublés "" = ". */
export function parseTsvGrid(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  let i = 0;
  const pushCell = () => { row.push(cell); cell = ""; };
  const pushRow = () => { pushCell(); rows.push(row); row = []; };
  while (i < src.length) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') { cell += '"'; i += 2; continue; }
        inQuotes = false; i += 1; continue;
      }
      cell += ch; i += 1; continue;
    }
    if (ch === '"' && cell === "") { inQuotes = true; i += 1; continue; }
    if (ch === "\t") { pushCell(); i += 1; continue; }
    if (ch === "\r") { i += 1; continue; }
    if (ch === "\n") { pushRow(); i += 1; continue; }
    cell += ch; i += 1;
  }
  if (cell !== "" || row.length > 0) pushRow();
  return rows.filter((r) => !(r.length === 1 && r[0].trim() === ""));
}

const norm = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

/** Mapping automatique colonne source → champ cible (aliases CDC, sinon positionnel). */
export function autoMapColumns(list: ListDef, header: string[] | null, colCount: number): (string | null)[] {
  if (!header || header.every((h) => h.trim() === "")) {
    return Array.from({ length: colCount }, (_, i) => list.fields[i]?.key ?? null);
  }
  const used = new Set<string>();
  return header.map((h) => {
    const n = norm(h);
    const hit = list.fields.find(
      (f) => !used.has(f.key) && (norm(f.key) === n || norm(f.label) === n || f.aliases.some((a) => norm(a) === n)),
    );
    if (hit) { used.add(hit.key); return hit.key; }
    return null;
  });
}

export interface LookupProvider {
  specsByImmat: (label: string) => string | null;
  compteurByRef: (label: string) => string | null;
  byList: (list: FleetListKey, label: string) => string | null;
}

export type RowStatus = "valid" | "warning" | "error";
export interface ParsedRow {
  index: number;
  raw: string[];
  values: Record<string, unknown>;
  status: RowStatus;
  messages: string[];
}

/** « 1 234,56 € » / « 1234.56 » / « 1 234 » → nombre. */
export function parseFrNumber(raw: string): number | null {
  const t = raw.replace(/\u00a0/g, " ").replace(/€/g, "").trim();
  if (!t) return null;
  const cleaned = t.replace(/\s/g, "").replace(",", ".");
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

/** « JJ/MM/AAAA » / « JJ/MM/AAAA HH:MM » / « AAAA-MM-JJ » / ISO complet
 *  « 2006-09-21T22:00:00Z » → ISO (AAAA-MM-JJ[THH:MM]). */
export function parseFrDate(raw: string, keepTime = false): string | null {
  const t = raw.trim();
  if (!t) return null;
  const m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:[ T](\d{1,2}):(\d{2}))?/);
  if (m) {
    const [, d, mo, y, h, mi] = m;
    const day = Number(d), mon = Number(mo), yr = Number(y);
    if (mon < 1 || mon > 12 || day < 1 || day > 31) return null;
    const iso = `${yr}-${String(mon).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    return keepTime && h ? `${iso}T${String(Number(h)).padStart(2, "0")}:${mi}` : iso;
  }
  const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
  if (iso) return keepTime && iso[4] ? `${iso[1]}-${iso[2]}-${iso[3]}T${iso[4]}:${iso[5]}` : `${iso[1]}-${iso[2]}-${iso[3]}`;
  return null;
}

/** Nettoyage texte SharePoint (V0.3.7) : balises `<br>`/`<br/>`/`<br />` → retour à la ligne. */
export function cleanSharePointText(raw: string): string {
  return raw.replace(/<br\s*\/?>/gi, "\n").trim();
}

/** Alias de choix SharePoint → valeur canonique (tolérance grille Lists). */
const CHOICE_ALIASES: Record<string, string> = {
  "hs / panne": "Hors Service/Panne",
  "hs/panne": "Hors Service/Panne",
  "hors service / panne": "Hors Service/Panne",
  "en panne": "Hors Service/Panne",
  "immobilise": "Immobilisé",
  "aucune": "Autre",
  "autre (gpl…)": "Autre (GPL…)",
};

export function canonicalChoice(value: string): string {
  const hit = CHOICE_ALIASES[value.trim().toLowerCase()];
  return hit ?? value.trim();
}

export function parseFrBool(raw: string): boolean | null {
  const t = raw.trim().toLowerCase();
  if (["oui", "yes", "true", "1", "vrai", "x"].includes(t)) return true;
  if (["non", "no", "false", "0", "faux"].includes(t)) return false;
  return null;
}

function convertField(
  field: FieldDef, raw: string, lookups: LookupProvider, messages: string[],
): unknown {
  const t = raw.trim();
  if (t === "") return null;
  switch (field.kind) {
    case "number":
    case "money": {
      const n = parseFrNumber(t);
      if (n === null) messages.push(`${field.label} : montant illisible « ${t} »`);
      return n;
    }
    case "date":
    case "datetime": {
      const d = parseFrDate(t, field.kind === "datetime");
      if (d === null) messages.push(`${field.label} : date illisible « ${t} »`);
      return d;
    }
    case "bool": {
      const b = parseFrBool(t);
      if (b === null) messages.push(`${field.label} : booléen illisible « ${t} »`);
      return b;
    }
    case "select": {
      const canon = canonicalChoice(t);
      const opts = field.options ?? [];
      const exact = opts.find((o) => o === canon);
      if (exact) {
        if (canon !== t) messages.push(`${field.label} : alias SharePoint « ${t} » → « ${canon} »`);
        return exact;
      }
      const ci = opts.find((o) => o.toLowerCase() === canon.toLowerCase());
      if (ci) { messages.push(`${field.label} : casse corrigée (« ${ci} »)`); return ci; }
      messages.push(`${field.label} : valeur hors liste « ${t} »`);
      return t;
    }
    case "lookup": {
      const target = field.lookupList;
      let id: string | null = null;
      if (target === "specsByImmat") id = lookups.specsByImmat(t);
      else if (target === "compteurByRef") id = lookups.compteurByRef(t);
      else if (target) id = lookups.byList(target, t);
      if (!id) messages.push(`${field.label} : référence inconnue « ${t} » (lookup non résolu)`);
      return id ?? t;
    }
    default:
      return cleanSharePointText(t);
  }
}

/** Convertit les lignes brutes (mapping index→fieldKey) en objets persistables validés. */
export function buildImportRows(
  list: ListDef,
  dataRows: string[][],
  mapping: (string | null)[],
  lookups: LookupProvider,
): ParsedRow[] {
  const byKey = new Map(list.fields.map((f) => [f.key, f]));
  return dataRows.map((raw, idx) => {
    const values: Record<string, unknown> = {};
    const messages: string[] = [];
    let error = false;
    mapping.forEach((fieldKey, col) => {
      if (!fieldKey) return;
      const field = byKey.get(fieldKey);
      if (!field) return;
      const before = messages.length;
      const v = convertField(field, raw[col] ?? "", lookups, messages);
      if (messages.length > before && /illisible|inconnue|hors liste/.test(messages[messages.length - 1])) error = true;
      if (v !== null && v !== undefined && v !== "") values[fieldKey] = v;
    });
    for (const req of list.requiredFields) {
      const f = byKey.get(req);
      if (values[req] === undefined || values[req] === null || values[req] === "") {
        messages.push(`${f?.label ?? req} : champ obligatoire manquant`);
        error = true;
      }
    }
    const status: RowStatus = error ? "error" : messages.length > 0 ? "warning" : "valid";
    return { index: idx, raw, values, status, messages };
  });
}

export function detectHeader(rows: string[][], list: ListDef): boolean {
  if (rows.length === 0) return false;
  const first = rows[0].map(norm);
  const labels = new Set(list.fields.flatMap((f) => [norm(f.key), norm(f.label), ...f.aliases.map(norm)]));
  // Repères d'en-tête stricts : ne jamais confondre une ligne de données
  // (ex. specs commençant par Référence/Titre/Immat.) avec un en-tête.
  const strong = new Set(["reference", "immat", "immatriculation", "categorie", "marque", "version", "energie", "genre", "numserie", "n°deserie-amp-vin", "valeurht", "commentaire", "airedeliste"]);
  const strongHits = first.filter((h) => strong.has(h)).length;
  const hits = first.filter((h) => labels.has(h)).length;
  if (strongHits >= 2) return true;
  return hits >= Math.max(2, Math.ceil(first.length / 2));
}
