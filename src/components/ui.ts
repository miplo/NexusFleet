export const btnPrimary = "rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50";
export const btnGhost = "rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50";
export const dot: Record<string, string> = { green: "bg-emerald-500", orange: "bg-amber-500", red: "bg-red-500", blue: "bg-slate-400" };
export const fmtEur = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
export function strVal(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "Oui" : "Non";
  return String(v);
}

export interface OrgProfile { name: string; dsi: string; dst: string; dgs: string; rgpd: string; cnil: string; retention: string }
export const defaultOrg = (): OrgProfile => ({ name: "", dsi: "", dst: "", dgs: "", rgpd: "", cnil: "", retention: "" });
export function loadOrg(key = "nexus-fleet-org"): OrgProfile {
  try { return { ...defaultOrg(), ...(JSON.parse(localStorage.getItem(key) ?? "{}") as Partial<OrgProfile>) }; }
  catch { return defaultOrg(); }
}
