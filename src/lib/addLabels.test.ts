import { describe, expect, it } from "vitest";
import { ADD_LABEL_KEYS, ADD_LABELS_FR } from "./addLabels";
import type { HtcListKey } from "../types/fleet";
import frRaw from "../locales/fr.json?raw";
import enRaw from "../locales/en.json?raw";

const KEYS: HtcListKey[] = [
  "compteur", "specs", "entretiens", "echeances", "relevesKm", "consommationsCarb",
  "cartesCarb", "sinistres", "equipementsSec", "conflitsOutlook", "agents", "fournisseurs",
];

type Json = Record<string, unknown>;
const get = (obj: Json, topic: string, field: string): unknown => {
  const t = obj[topic] as Json | undefined;
  return t ? t[field] : undefined;
};

describe("libellés « + Ajouter … » (CDC V0.3.2)", () => {
  it("couvre les 12 listes HTC avec des libellés explicites en FR", () => {
    for (const k of KEYS) {
      expect(ADD_LABEL_KEYS[k]).toBe(`add.${k}`);
      expect(ADD_LABELS_FR[k]).toMatch(/^\+\s/);
      expect(ADD_LABELS_FR[k].length).toBeGreaterThan(8);
    }
    expect(ADD_LABELS_FR.specs).toBe("+ Ajouter un véhicule");
    expect(ADD_LABELS_FR.entretiens).toBe("+ Ajouter un entretien");
    expect(ADD_LABELS_FR.fournisseurs).toBe("+ Ajouter un fournisseur");
    expect(ADD_LABELS_FR.echeances).toBe("+ Ajouter un contrôle");
    expect(ADD_LABELS_FR.equipementsSec).toBe("+ Ajouter une check-list sécurité");
    expect(ADD_LABELS_FR.relevesKm).toBe("+ Ajouter un relevé km");
    expect(ADD_LABELS_FR.cartesCarb).toBe("+ Ajouter une carte carburant");
    expect(ADD_LABELS_FR.consommationsCarb).toBe("+ Ajouter une consommation");
    expect(ADD_LABELS_FR.sinistres).toBe("+ Ajouter un sinistre");
    expect(ADD_LABELS_FR.conflitsOutlook).toBe("+ Ajouter un conflit Outlook");
    expect(ADD_LABELS_FR.agents).toBe("+ Ajouter un agent");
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
  });
});
