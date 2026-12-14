import { describe, expect, it } from "vitest";
import { parseTsvGrid, parseFrDate, parseFrNumber, parseFrBool, autoMapColumns, buildImportRows, detectHeader, type LookupProvider } from "./tsv";
import { listDef } from "./schemas";

const lookups: LookupProvider = {
  specsByImmat: (l) => (l.replace(/-/g, "").toUpperCase() === "AB123CD" ? "spec-1" : null),
  compteurByRef: (l) => (l === "CPT-1" ? "cpt-1" : null),
  byList: (list, l) => (list === "fournisseurs" && l === "Garage FLEET" ? "fourn-1" : list === "agents" && l === "Dupont Jean" ? "agent-1" : null),
};

describe("parseTsvGrid", () => {
  it("parse tabulations et retours chariot", () => {
    const rows = parseTsvGrid("a\tb\r\nc\td\r\n");
    expect(rows).toEqual([["a", "b"], ["c", "d"]]);
  });
  it('gère les cellules guillemées multi-lignes et guillemets doublés', () => {
    const rows = parseTsvGrid('Titre\tDescription\nVeh\t"ligne1\nligne2 ""x"""\n');
    expect(rows[1][1]).toBe('ligne1\nligne2 "x"');
  });
  it("ignore les lignes vides finales", () => {
    expect(parseTsvGrid("a\tb\n\n")).toEqual([["a", "b"]]);
  });
});

describe("conversions FR", () => {
  it("dates JJ/MM/AAAA et ISO", () => {
    expect(parseFrDate("14/12/2026")).toBe("2026-12-14");
    expect(parseFrDate("01/02/2026 09:30")).toBe("2026-02-01T09:30");
    expect(parseFrDate("2026-12-14")).toBe("2026-12-14");
    expect(parseFrDate("32/13/2026")).toBeNull();
    expect(parseFrDate("abc")).toBeNull();
  });
  it("montants € et virgule décimale", () => {
    expect(parseFrNumber("1 234,56 €")).toBe(1234.56);
    expect(parseFrNumber("1234.56")).toBe(1234.56);
    expect(parseFrNumber("42 €")).toBe(42);
    expect(parseFrNumber("n/a")).toBeNull();
  });
  it("booléens souples", () => {
    expect(parseFrBool("Oui")).toBe(true);
    expect(parseFrBool("Non")).toBe(false);
    expect(parseFrBool("TRUE")).toBe(true);
    expect(parseFrBool("0")).toBe(false);
    expect(parseFrBool("peut-être")).toBeNull();
  });
});

describe("mapping + import", () => {
  const entretiens = listDef("entretiens");
  it("détecte l'en-tête et mappe par alias", () => {
    const grid = parseTsvGrid("Titre\tVehiculeSpecId\tDate interv.\tPrestataire\tCoût réel TTC\tType d'intervention\n");
    expect(detectHeader(grid, entretiens)).toBe(true);
    const map = autoMapColumns(entretiens, grid[0], grid[0].length);
    expect(map[1]).toBe("vehiculeSpecId");
    expect(map[3]).toBe("prestataireId");
    expect(map[4]).toBe("coutReelTtc");
    expect(map[5]).toBe("typeIntervention");
  });
  it("résout les lookups par immat/libellé et valide les lignes", () => {
    const grid: string[][] = [
      ["x", "AB-123-CD", "14/12/2026", "Garage FLEET", "1 200,50 €", "curatif"],
      ["y", "ZZ-999-ZZ", "32/01/2026", "Inconnu", "abc", "Bizarre"],
    ];
    const map = autoMapColumns(entretiens, null, 6);
    // mapping positionnel : fields[1]=vehiculeSpecId, [2]=dateInterv,[3]=prestataireId,[9]=coutReelTtc,[11]=typeIntervention
    const custom: (string | null)[] = [null, "vehiculeSpecId", "dateInterv", "prestataireId", "coutReelTtc", "typeIntervention"];
    void map;
    const rows = buildImportRows(entretiens, grid, custom, lookups);
    expect(rows[0].status).toBe("warning"); // casse « curatif » corrigée
    expect(rows[0].values.vehiculeSpecId).toBe("spec-1");
    expect(rows[0].values.prestataireId).toBe("fourn-1");
    expect(rows[0].values.coutReelTtc).toBe(1200.5);
    expect(rows[0].values.dateInterv).toBe("2026-12-14");
    expect(rows[1].status).toBe("error");
    expect(rows[1].messages.length).toBeGreaterThan(2);
  });
  it("mapping positionnel sans en-tête (ordre CDC)", () => {
    const rel = listDef("relevesKm");
    const map = autoMapColumns(rel, null, 3);
    expect(map).toEqual(["titre", "vehiculeSpecId", "date"]);
  });
});