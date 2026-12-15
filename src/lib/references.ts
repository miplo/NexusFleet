import type { FleetListKey } from "../types/fleet";

/** V1.1.1 — codes de contexte par liste (préfixe organisation + code + séquence). */
export const REFERENCE_CONTEXTS: Partial<Record<FleetListKey, string>> = {
  specs: "SV", compteur: "CV", entretiens: "EV", fournisseurs: "FR",
  echeances: "CR", equipementsSec: "ES", cartesCarb: "CC",
  consommationsCarb: "CO", relevesKm: "KM", sinistres: "SN",
  conflitsOutlook: "CF", agents: "AG",
};
export const DEFAULT_REFERENCE_PREFIX = "HTCPT";
export const DEFAULT_REFERENCE_DIGITS = 4;

export function normalizeReferencePrefix(prefix?: string | null): string {
  const p = (prefix ?? "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  return p || DEFAULT_REFERENCE_PREFIX;
}
export function normalizeReferenceDigits(digits?: number | null): number {
  return digits === 2 || digits === 3 || digits === 4 || digits === 5 ? digits : DEFAULT_REFERENCE_DIGITS;
}

/** Séquence maximale existante pour `<prefix><code>` ; repli 0 (prochain = 1). */
export function maxReferenceSequence(prefix: string, contextCode: string, existingRefs: Iterable<string>): number {
  const head = `${normalizeReferencePrefix(prefix)}${contextCode.toUpperCase()}`;
  let max = 0;
  for (const ref of existingRefs) {
    const r = String(ref ?? "").trim().toUpperCase();
    if (!r.startsWith(head)) continue;
    const m = r.slice(head.length).match(/^\d+/);
    if (m) max = Math.max(max, Number.parseInt(m[0], 10));
  }
  return max;
}

/** Prochaine référence libre : max existant + 1, complété à `digits` chiffres. */
export function generateNextReference(prefix: string, contextCode: string, digits: number, existingRefs: Iterable<string>): string {
  const d = normalizeReferenceDigits(digits);
  const seq = maxReferenceSequence(prefix, contextCode, existingRefs) + 1;
  return `${normalizeReferencePrefix(prefix)}${contextCode.toUpperCase()}${String(seq).padStart(d, "0")}`;
}

export function nextReferenceForList(listKey: FleetListKey, prefix: string, digits: number, existingRefs: Iterable<string>): string {
  const code = REFERENCE_CONTEXTS[listKey];
  return code ? generateNextReference(prefix, code, digits, existingRefs) : "";
}

/** Génère une séquence pour `count` lignes en tenant compte des références déjà générées. */
export function generateReferenceSequence(prefix: string, contextCode: string, digits: number, existingRefs: Iterable<string>, count: number): string[] {
  const seen = [...existingRefs];
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const next = generateNextReference(prefix, contextCode, digits, seen);
    out.push(next); seen.push(next);
  }
  return out;
}

export function referenceExists(reference: string, existingRefs: Iterable<string>): boolean {
  const r = reference.trim().toUpperCase();
  if (!r) return false;
  for (const e of existingRefs) if (String(e ?? "").trim().toUpperCase() === r) return true;
  return false;
}
