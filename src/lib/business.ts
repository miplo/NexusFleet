import type {
  ConsommationCarb, EcheanceControle, EntretienVehicule,
  FleetListKey, ReleveKm, SinistreVehicule, SpecsVehicule, UnifiedVehicle,
} from "../types/fleet";
import { parseFrDate } from "./tsv";
import { vehicleOptionLabel } from "./schemas";

export interface DataIssue {
  id: string;
  listKey: FleetListKey;
  reference: string;
  name: string;
  missing: string[];
  row: Record<string, unknown>;
}

export type VehicleColor = "green" | "orange" | "red" | "blue";
export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const toDate = (s?: string | null): Date | null => {
  if (!s) return null;
  const iso = parseFrDate(s);
  if (!iso) return null;
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  return Number.isNaN(d.getTime()) ? null : d;
};
export const daysUntil = (d: Date | null, today = new Date()): number | null =>
  d ? Math.round((startOfDay(d).getTime() - startOfDay(today).getTime()) / 86400000) : null;

export function nextDeadlineFor(specId: string, echeances: EcheanceControle[]): { date: Date; label: string } | null {
  let best: { date: Date; label: string } | null = null;
  for (const e of echeances) {
    if (e.vehiculeSpecId !== specId) continue;
    for (const [raw, label] of [[e.dateCont, e.typeControle], [e.dateEnt, "Entretien"], [e.datePoll, "Pollution"]] as const) {
      const d = toDate(raw ?? null);
      if (d && (!best || d < best.date)) best = { date: d, label: String(label ?? "") };
    }
  }
  return best;
}

export function lastKmFor(specId: string, releves: ReleveKm[]): number | null {
  let best: { date: Date; km: number } | null = null;
  for (const r of releves) {
    if (r.vehiculeSpecId !== specId || r.kilometrage == null) continue;
    const d = toDate(r.date ?? null) ?? new Date(0);
    if (!best || d >= best.date) best = { date: d, km: r.kilometrage };
  }
  return best?.km ?? null;
}

export function vehicleColor(
  v: UnifiedVehicle, echeances: EcheanceControle[], releves: ReleveKm[], today = new Date(),
): VehicleColor {
  const statut = v.specs?.statut;
  if (statut === "Immobilisé") return "blue";
  if (statut === "Hors Service/Panne" || statut === "Vendu") return "red";
  const specId = v.specs?.id;
  const dl = specId ? nextDeadlineFor(specId, echeances) : null;
  const days = dl ? daysUntil(dl.date, today) : null;
  if (days !== null) {
    if (days < 0) return "red";
    if (days <= 30) return "orange";
  }
  if (specId && v.specs?.periodRevKm) {
    const km = lastKmFor(specId, releves);
    if (km !== null) {
      const rest = v.specs.periodRevKm - km;
      if (rest < 0) return "red";
      if (rest <= 1500) return "orange";
    }
  }
  return "green";
}

export function consumptionL100(
  prev: { km?: number | null } | null, cur: { km?: number | null; litres?: number | null },
): number | null {
  if (!prev || prev.km == null || cur.km == null || cur.litres == null) return null;
  const dist = cur.km - prev.km;
  return dist > 0 ? (cur.litres / dist) * 100 : null;
}

export function consumptionsWithL100(rows: ConsommationCarb[]): (ConsommationCarb & { l100?: number | null })[] {
  const prevByVeh = new Map<string, ConsommationCarb>();
  const sorted = [...rows].sort((a, b) => (toDate(a.date ?? null)?.getTime() ?? 0) - (toDate(b.date ?? null)?.getTime() ?? 0));
  const result = new Map<string, number | null>();
  for (const r of sorted) {
    const key = r.vehiculeCompteurId ?? "";
    const prev = prevByVeh.get(key) ?? null;
    result.set(r.id, consumptionL100(prev ? { km: prev.kilometrage } : null, { km: r.kilometrage, litres: r.litres }));
    prevByVeh.set(key, r);
  }
  return rows.map((r) => ({ ...r, l100: result.get(r.id) ?? null }));
}

export function tcoForVehicle(
  specId: string,
  entretiens: EntretienVehicule[],
  consommations: ConsommationCarb[],
  sinistres: SinistreVehicule[],
  compteurId?: string | null,
  valeurHt?: number | null,
): { entretienTtc: number; carburant: number; sinistres: number; amortissement: number; total: number } {
  const ent = entretiens.filter((e) => e.vehiculeSpecId === specId).reduce((s, e) => s + (e.coutReelTtc ?? 0), 0);
  const carb = consommations.filter((c) => c.vehiculeCompteurId === compteurId).reduce((s, c) => s + (c.montant ?? 0), 0);
  const sin = sinistres.filter((s) => s.vehiculeCompteurId === compteurId).reduce((s, x) => s + (x.cout ?? 0), 0);
  const amort = valeurHt ?? 0;
  return { entretienTtc: ent, carburant: carb, sinistres: sin, amortissement: amort, total: ent + carb + sin + amort };
}

export function isObsolete(spec: SpecsVehicule, km: number | null, entretienAnnuel: number, today = new Date()): boolean {
  const mise = toDate(spec.miseEnCirc ?? null);
  if (mise && (today.getTime() - mise.getTime()) / 86400000 > 10 * 365) return true;
  if (km !== null && km > 150000) return true;
  if (spec.valeurHt && spec.valeurHt > 0 && entretienAnnuel / spec.valeurHt > 0.35) return true;
  return false;
}

export function cnilSuppressed(spec: SpecsVehicule | null, at = new Date()): boolean {
  if (!spec) return true;
  if (spec.cnilGeoEnabled === false) return true;
  const toMin = (s?: string | null): number | null => {
    if (!s) return null;
    const m = s.match(/^(\d{1,2}):(\d{2})$/);
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  };
  const start = toMin(spec.serviceHoursStart);
  const end = toMin(spec.serviceHoursEnd);
  if (start === null || end === null) return false;
  const now = at.getHours() * 60 + at.getMinutes();
  return start <= end ? now < start || now > end : !(now >= start || now <= end);
}

export function colorCounts(vehicles: UnifiedVehicle[], echeances: EcheanceControle[], releves: ReleveKm[]) {
  const counts: Record<VehicleColor, number> = { green: 0, orange: 0, red: 0, blue: 0 };
  for (const v of vehicles) counts[vehicleColor(v, echeances, releves)] += 1;
  return counts;
}

export function budgetByService(vehicles: UnifiedVehicle[]): { service: string; count: number }[] {
  const m = new Map<string, number>();
  for (const v of vehicles) {
    const s = v.compteur?.service ?? "—";
    m.set(s, (m.get(s) ?? 0) + 1);
  }
  return [...m.entries()].map(([service, count]) => ({ service, count })).sort((a, b) => b.count - a.count);
}

const hasValue = (v: unknown) => v != null && String(v).trim() !== "";

export function computeDataIssues(vehicles: UnifiedVehicle[]): DataIssue[] {
  const issues: DataIssue[] = [];
  const specFields = ["reference", "titre", "immat", "categorie", "energie", "genre", "typeVehicule", "statut"] as const;
  const compteurFields = ["service", "budget", "siteRattachement", "parking"] as const;
  vehicles.forEach((v, index) => {
    const specs = v.specs;
    const compteur = v.compteur;
    if (!specs) {
      if (!compteur) return;
      issues.push({
        id: `compteur:${compteur.id ?? index}`,
        listKey: "compteur",
        reference: String(compteur.reference ?? compteur.refId ?? compteur.id ?? "").trim(),
        name: vehicleOptionLabel(compteur as unknown as Record<string, unknown>),
        missing: ["specs"],
        row: compteur as unknown as Record<string, unknown>,
      });
      return;
    }
    const specRow = specs as unknown as Record<string, unknown>;
    const specMissing = specFields.filter((key) => !hasValue(specRow[key]));
    if (specMissing.length) {
      issues.push({
        id: `specs:${specs.id ?? index}`,
        listKey: "specs",
        reference: String(specs.reference ?? "").trim(),
        name: vehicleOptionLabel(specRow),
        missing: [...specMissing],
        row: specRow,
      });
    }
    if (!compteur) {
      issues.push({
        id: `compteur-missing:${specs.id ?? index}`,
        listKey: "compteur",
        reference: String(specs.reference ?? "").trim(),
        name: vehicleOptionLabel(specRow),
        missing: ["compteur"],
        row: { vehiculeSpecId: specs.id, reference: specs.reference, service: "", budget: "" },
      });
      return;
    }
    const compteurRow = compteur as unknown as Record<string, unknown>;
    const compteurMissing = compteurFields.filter((key) => !hasValue(compteurRow[key]));
    if (compteurMissing.length) {
      issues.push({
        id: `compteur:${compteur.id ?? index}`,
        listKey: "compteur",
        reference: String(compteur.reference ?? compteur.refId ?? compteur.id ?? "").trim(),
        name: vehicleOptionLabel(specRow),
        missing: [...compteurMissing],
        row: compteurRow,
      });
    }
  });
  return issues.sort((a, b) => a.reference.localeCompare(b.reference, "fr", { numeric: true, sensitivity: "base" }));
}
