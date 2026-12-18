
/** Libellé lisible d'une ligne pour la modale de confirmation de suppression. */
export function rowLabel(row: Record<string, unknown>): string {
  for (const k of ["reference", "titre", "immat", "refId", "nomFournis", "agentNom", "refCarte", "id"]) {
    const v = row[k];
    if (v != null && String(v).trim() !== "") return String(v);
  }
  return String(row.id ?? "—");
}

export const btnPrimary = "rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50";
export const btnGhost = "rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50";
/** Bouton primaire « + AJOUT … » bien visible (accent #62a6a7, texte blanc, gras). */
export const btnAdd = "rounded-lg bg-[#62a6a7] px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-[#4f8f90] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#62a6a7] disabled:opacity-50";
export const dot: Record<string, string> = { green: "bg-emerald-500", orange: "bg-amber-500", red: "bg-red-500", blue: "bg-slate-400" };
/** V1.1.1 — classe d'une ligne sélectionnée (cols. cases à cocher, fond teal discret). */
export function selectedRowClass(selected: boolean): string {
  return selected ? "bg-teal-50/60 dark:bg-teal-950/30" : "";
}
export const fmtEur = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
export function strVal(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "Oui" : "Non";
  if (Array.isArray(v)) return v.length ? v.map((x) => String(x ?? "").trim()).filter(Boolean).join(", ") : "—";
  return String(v);
}

export interface OrgProfile { name: string; dsi: string; dst: string; dgs: string; rgpd: string; cnil: string; retention: string; referencePrefix?: string; referenceDigits?: number }
export const defaultOrg = (): OrgProfile => ({ name: "", dsi: "", dst: "", dgs: "", rgpd: "", cnil: "", retention: "", referencePrefix: "HTCPT", referenceDigits: 4 });
export function loadOrg(key = "nexus-fleet-org"): OrgProfile {
  try { return { ...defaultOrg(), ...(JSON.parse(localStorage.getItem(key) ?? "{}") as Partial<OrgProfile>) }; }
  catch { return defaultOrg(); }
}
