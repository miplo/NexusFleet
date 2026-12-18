import { describe, expect, it } from "vitest";
import { ADD_LABEL_KEYS, ADD_LABELS_FR } from "./addLabels";
import type { FleetListKey } from "../types/fleet";
import frRaw from "../locales/fr.json?raw";
import enRaw from "../locales/en.json?raw";

const KEYS: FleetListKey[] = [
  "compteur", "specs", "entretiens", "echeances", "relevesKm", "consommationsCarb",
  "cartesCarb", "sinistres", "equipementsSec", "conflitsOutlook", "agents", "fournisseurs",
];

type Json = Record<string, unknown>;
const get = (obj: Json, topic: string, field: string): unknown => {
  const t = obj[topic] as Json | undefined;
  return t ? t[field] : undefined;
};

describe("libellés « + AJOUT … » (CDC V0.3.3)", () => {
  it("couvre les 12 listes FLEET avec des libellés explicites en FR", () => {
    for (const k of KEYS) {
      expect(ADD_LABEL_KEYS[k]).toBe(`add.${k}`);
      expect(ADD_LABELS_FR[k]).toMatch(/^\+\s/);
      expect(ADD_LABELS_FR[k].length).toBeGreaterThan(8);
    }
    expect(ADD_LABELS_FR.compteur).toBe("+ AJOUT COMPTEUR");
    expect(ADD_LABELS_FR.specs).toBe("+ AJOUT VÉHICULE");
    expect(ADD_LABELS_FR.entretiens).toBe("+ AJOUT ENTRETIEN");
    expect(ADD_LABELS_FR.fournisseurs).toBe("+ AJOUT PRESTATAIRE");
    expect(ADD_LABELS_FR.echeances).toBe("+ AJOUT CONTRÔLE");
    expect(ADD_LABELS_FR.equipementsSec).toBe("+ AJOUT ÉQUIPEMENT SÉCURITÉ");
    expect(ADD_LABELS_FR.relevesKm).toBe("+ AJOUT RELEVÉ KM");
    expect(ADD_LABELS_FR.cartesCarb).toBe("+ AJOUT CARTE CARBURANT");
    expect(ADD_LABELS_FR.consommationsCarb).toBe("+ AJOUT CONSOMMATION");
    expect(ADD_LABELS_FR.sinistres).toBe("+ AJOUT SINISTRE");
    expect(ADD_LABELS_FR.conflitsOutlook).toBe("+ AJOUT CONFLIT OUTLOOK");
    expect(ADD_LABELS_FR.agents).toBe("+ AJOUT AGENT");
  });

  it("clés i18n add.* et help.* présentes en FR et EN", () => {
    const fr = JSON.parse(frRaw) as Json;
    const en = JSON.parse(enRaw) as Json;
    for (const k of KEYS) {
      expect(String(get(fr, "add", k) ?? "").length).toBeGreaterThan(3);
      expect(String(get(en, "add", k) ?? "").length).toBeGreaterThan(3);
    }
    for (const h of ["open", "title", "copy", "copied"] as const) {
      expect(String(get(fr, "help", h) ?? "").length).toBeGreaterThan(1);
      expect(String(get(en, "help", h) ?? "").length).toBeGreaterThan(1);
    }
    expect(String(get(fr, "nav", "compteur") ?? "")).toBe("Compteurs de véhicules");
    expect(String(get(fr, "fleet", "specsTitle") ?? "")).toContain("Spécifications");
    expect(String(get(en, "fleet", "compteurTitle") ?? "")).toBeTruthy();
    for (const c of ["actions", "confirmDeleteTitle", "confirmDeleteBody", "confirmDeleteBtn", "saved", "deleted"] as const) {
      expect(String(get(fr, "common", c) ?? "").length).toBeGreaterThan(1);
      expect(String(get(en, "common", c) ?? "").length).toBeGreaterThan(1);
    }
  });
});
