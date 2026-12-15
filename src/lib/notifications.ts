// Centre de notifications (V0.4.0) : agrège critiques, échéances à venir et conflits Outlook ouverts.
import type { AlertRecord, EcheanceControle, ReleveKm, UnifiedVehicle } from "../types/fleet";
import { vehicleColor, daysUntil, nextDeadlineFor, lastKmFor, toDate } from "./business";

export type NotificationKind = "critical" | "upcoming" | "conflict" | "alert";

export interface FleetNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  detail: string;
  /** Vue Workspace vers laquelle naviguer au clic. */
  view: string;
  /** Identifiant du véhicule concerné (si applicable). */
  vehicleId?: string;
  /** Date d'échéance ISO (tri). */
  dueDate?: string;
  daysUntilDue?: number | null;
  kmRemaining?: number | null;
}

export interface VehiclesLookup {
  specId: string;
  label: string;
  statut?: string;
  periodRevKm?: number | null;
}

/** Bloc 3 v1.0.0 — critère de notification bureau prioritaire : J-7, Jour J ou anti-vol OBD. */
export function isCriticalAlert(a: Pick<AlertRecord, "level" | "kind">): boolean {
  return a.level === "J-7" || a.level === "JourJ" || a.kind === "anti_vol_obd";
}

/** Alertes Bloc 3 actives (non acquittées) → entrées cloche, dédupliquées contre les critiques existantes. */
export function alertNotifications(alerts: AlertRecord[], existing: FleetNotification[]): FleetNotification[] {
  const seenVehicles = new Set(existing.filter((n) => n.kind === "critical").map((n) => n.vehicleId ?? ""));
  const out: FleetNotification[] = [];
  for (const a of alerts) {
    if (a.status === "acknowledged") continue;
    const crit = isCriticalAlert(a);
    if (!crit && seenVehicles.has(a.vehiculeSpecId)) continue;
    out.push({
      id: `bloc3-${a.id}`,
      kind: crit ? "critical" : "alert",
      title: a.vehicleLabel,
      detail: a.message,
      view: "alertes",
      vehicleId: a.vehiculeSpecId || undefined,
      dueDate: a.dueDate ?? undefined,
      daysUntilDue: a.daysLeft ?? undefined,
      kmRemaining: a.kmLeft ?? undefined,
    });
  }
  return out;
}

export function buildNotifications(args: {
  vehicles: UnifiedVehicle[];
  echeances: EcheanceControle[];
  releves: ReleveKm[];
  conflits: Record<string, unknown>[];
  specLabel: (v: UnifiedVehicle) => string;
  today?: Date;
  bloc3Alerts?: AlertRecord[];
}): FleetNotification[] {
  const today = args.today ?? new Date();
  const out: FleetNotification[] = [];

  for (const v of args.vehicles) {
    const label = args.specLabel(v);
    const specId = v.specs?.id ?? "";
    const statut = v.specs?.statut;
    const color = vehicleColor(v, args.echeances, args.releves, today);

    if (color === "red" || statut === "Hors Service/Panne") {
      let detail = statut === "Hors Service/Panne" ? "Hors Service / Panne" : "Échéance dépassée";
      if (statut === "Hors Service/Panne") {
        detail = "Hors Service / Panne";
      } else {
        const dl = specId ? nextDeadlineFor(specId, args.echeances) : null;
        const days = dl ? daysUntil(dl.date, today) : null;
        if (dl && days !== null && days < 0) detail = `${dl.label} — en retard de ${-days} j`;
        const km = specId ? lastKmFor(specId, args.releves) : null;
        if (v.specs?.periodRevKm && km !== null && km > v.specs.periodRevKm) {
          detail = `Révision dépassée de ${Math.round(km - v.specs.periodRevKm)} km`;
        }
      }
      out.push({
        id: `critical-${v.specs?.id ?? v.compteur?.id ?? label}`,
        kind: "critical",
        title: label,
        detail,
        view: "parc",
        vehicleId: specId || undefined,
      });
    }
  }

  for (const v of args.vehicles) {
    const specId = v.specs?.id;
    if (!specId || !v.specs) continue;
    const label = args.specLabel(v);
    const dl = nextDeadlineFor(specId, args.echeances);
    const days = dl ? daysUntil(dl.date, today) : null;
    const km = lastKmFor(specId, args.releves);
    const kmRemaining = v.specs.periodRevKm && km !== null ? v.specs.periodRevKm - km : null;
    const soonDate = days !== null && days >= 0 && days < 30;
    const soonKm = kmRemaining !== null && kmRemaining >= 0 && kmRemaining < 1500;
    if (!soonDate && !soonKm) continue;
    // Éviter le doublon avec l'alerte critique du même véhicule.
    if (out.some((n) => n.kind === "critical" && n.vehicleId === specId)) continue;
    const parts: string[] = [];
    if (dl && days !== null) parts.push(`${dl.label} dans ${days} j`);
    if (kmRemaining !== null) parts.push(`révision dans ${Math.round(kmRemaining)} km`);
    out.push({
      id: `upcoming-${specId}`,
      kind: "upcoming",
      title: label,
      detail: parts.join(" · ") || "Échéance proche",
      view: "echeances",
      vehicleId: specId,
      dueDate: dl ? dl.date.toISOString().slice(0, 10) : undefined,
      daysUntilDue: days,
      kmRemaining,
    });
  }

  for (const c of args.conflits) {
    const statut = String(c.statutConflit ?? "");
    if (statut !== "À traiter") continue;
    const titre = String(c.titre ?? c.origine ?? "Conflit Outlook");
    const debut = String(c.debutConflit ?? "");
    out.push({
      id: `conflict-${String(c.id ?? titre)}`,
      kind: "conflict",
      title: titre,
      detail: debut ? `Conflit du ${debut}` : "Conflit Outlook à traiter",
      view: "conflits",
      vehicleId: c.vehiculeSpecId ? String(c.vehiculeSpecId) : undefined,
      dueDate: toDate(c.debutConflit as string | null)?.toISOString().slice(0, 10),
    });
  }

  if (args.bloc3Alerts) out.push(...alertNotifications(args.bloc3Alerts, out));

  const kindRank: Record<NotificationKind, number> = { critical: 0, alert: 1, upcoming: 2, conflict: 3 };
  out.sort((a, b) => {
    const r = kindRank[a.kind] - kindRank[b.kind];
    if (r !== 0) return r;
    const da = a.dueDate ? Date.parse(a.dueDate) : Number.POSITIVE_INFINITY;
    const db = b.dueDate ? Date.parse(b.dueDate) : Number.POSITIVE_INFINITY;
    return da - db;
  });
  return out;
}

/** Clé de persistance « lu » par utilisateur (localStorage). */
export function readSeenKey(userId: string): string {
  return `nexus-fleet-notif-seen-${userId}`;
}

export function loadSeenNotifications(userId: string): Set<string> {
  try {
    const raw = localStorage.getItem(readSeenKey(userId));
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as unknown;
    return Array.isArray(arr) ? new Set(arr.filter((x): x is string => typeof x === "string")) : new Set();
  } catch {
    return new Set();
  }
}

export function saveSeenNotifications(userId: string, seen: Set<string>): void {
  try {
    localStorage.setItem(readSeenKey(userId), JSON.stringify([...seen]));
  } catch {
    // localStorage indisponible (webview restreinte) : le marquage reste en mémoire.
  }
}
