import type { AppReferentials, FleetListKey } from "../types/fleet";
import { listDef, parseMultiValue } from "./schemas";

/** V1.1.1 — parsing CSV RFC-4180 complet (guillemets, cellules multi-lignes, BOM, `<br>`). */
export function cleanCsvCell(v: string): string {
  return v.replace(/\uFEFF/g, "").replace(/<br\s*\/?>/gi, "\n").trim();
}

export function parseCsvMultiCell(v: string): string[] {
  return parseMultiValue(v);
}

/** V1.1.1 — délimiteur auto-détecté sur la première ligne non vide (hors guillemets). */
export function detectDelimiter(firstLine: string): ";" | "," | "\t" {
  let semi = 0, comma = 0, tab = 0, inQuotes = false;
  for (const ch of firstLine) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes) { if (ch === ";") semi++; else if (ch === ",") comma++; else if (ch === "\t") tab++; }
  }
  if (tab >= semi && tab >= comma && tab > 0) return "\t";
  return semi >= comma ? ";" : ",";
}

export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "");
  const firstLine = src.split(/\r?\n/).find((l) => l.trim() !== "") ?? "";
  const delim = detectDelimiter(firstLine);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') { cell += '"'; i++; } else { inQuotes = false; }
      } else { cell += ch; }
    } else if (ch === '"' && cell === "") { inQuotes = true; }
    else if (ch === delim) { row.push(cleanCsvCell(cell)); cell = ""; }
    else if (ch === "\r") { /* ignoré, \n termine la ligne */ }
    else if (ch === "\n") { row.push(cleanCsvCell(cell)); cell = ""; rows.push(row); row = []; }
    else { cell += ch; }
  }
  row.push(cleanCsvCell(cell));
  if (row.some((c) => c !== "")) rows.push(row);
  return rows.filter((r) => r.some((c) => c !== ""));
}

/** V1.1.1 — normalisation d'en-tête CSV : sans accents/casse/séparateurs (« Valeur HT (€) » → « valeurhte »). */
export function normalizeCsvHeader(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

export interface CsvHeaderMap {
  /** vrai si la 1ʳᵉ ligne ressemble à un en-tête (≥2 champs reconnus et ≥50 % des cellules non vides). */
  usedHeader: boolean;
  /** index de colonne CSV pour chaque champ (aligné sur def.fields), -1 si le champ est absent de l'en-tête. */
  colForField: number[];
}

/** V1.1.1 — associe les colonnes d'un fichier à celles attendues par clé/libellé/alias (tolère réordonnancement, colonnes surnuméraires). */
export function matchCsvHeaders(headers: string[], listKey: FleetListKey, refs?: AppReferentials): CsvHeaderMap {
  const def = listDef(listKey, refs);
  const candidates = new Map<string, number>();
  def.fields.forEach((f, fi) => {
    const names = [f.key, f.label, ...f.aliases, ...(f.isReference ? ["refid"] : [])];
    for (const n of names) {
      const k = normalizeCsvHeader(n);
      if (k && !candidates.has(k)) candidates.set(k, fi);
    }
  });
  const colForField = def.fields.map(() => -1);
  let matched = 0;
  headers.forEach((h, ci) => {
    const fi = candidates.get(normalizeCsvHeader(h));
    if (fi !== undefined && colForField[fi] === -1) { colForField[fi] = ci; matched++; }
  });
  const nonEmpty = headers.filter((h) => h.trim() !== "").length;
  const usedHeader = matched >= 2 && nonEmpty > 0 && matched / nonEmpty >= 0.5;
  return { usedHeader, colForField };
}

/** Colonnes attendues dans l'ordre exact des FieldDef (libellés affichés). */
export function expectedColumns(listKey: FleetListKey, refs?: AppReferentials): string[] {
  return listDef(listKey, refs).fields.map((f) => f.label);
}

export function escapeCsvCell(v: string, delimiter: ";" | "," = ";"): string {
  const needs = v.includes(delimiter) || v.includes('"') || v.includes("\n");
  return needs ? `"${v.replace(/"/g, '""')}"` : v;
}

/** Modèle CSV vide : BOM UTF-8, séparateur `;`, en-têtes exacts + ligne d'exemple. */
export function buildCsvTemplate(listKey: FleetListKey, refs?: AppReferentials): string {
  const def = listDef(listKey, refs);
  const headers = def.fields.map((f) => f.label);
  const example = def.fields.map((f) => {
    if (f.kind === "reference") return "";
    if (f.kind === "date" || f.kind === "datetime") return "2026-01-15";
    if (f.kind === "number" || f.kind === "money") return "0";
    if (f.kind === "bool") return "false";
    if (f.kind === "multi") return "Essence|Gasoil";
    return "";
  });
  return `\uFEFF${headers.join(";")}\r\n${example.map((c) => escapeCsvCell(c)).join(";")}\r\n`;
}

export function templateFileName(listKey: FleetListKey): string {
  return `modele-import-${listKey}.csv`;
}

/** Télécharge le modèle CSV (BOM + `;`) via le backend Tauri si disponible, sinon navigateur. */
export async function downloadCsvTemplate(listKey: FleetListKey, refs?: AppReferentials): Promise<void> {
  const content = buildCsvTemplate(listKey, refs);
  const name = templateFileName(listKey);
  try {
    const { saveExportFile } = await import("../types/fleet-adapter");
    const bytes = new TextEncoder().encode(content);
    let binary = "";
    bytes.forEach((b) => { binary += String.fromCharCode(b); });
    await saveExportFile(name, btoa(binary));
  } catch {
    const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = name; a.click();
    URL.revokeObjectURL(url);
  }
}
