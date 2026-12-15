import { describe, expect, it } from "vitest";
import { buildCsvTemplate, detectDelimiter, matchCsvHeaders, parseCsv } from "./csv";

describe("parseCsv (V1.1.1)", () => {
  it("parse séparateur ;, guillemets et virgules internes", () => {
    const rows = parseCsv("\uFEFFA;B;C\r\n1;\"x;y\";\"a,b\"\r\n");
    expect(rows).toEqual([["A", "B", "C"], ["1", "x;y", "a,b"]]);
  });
  it("parse cellules multi-lignes entre guillemets", () => {
    const rows = parseCsv("A;B\n\"ligne1\nligne2\";ok\n");
    expect(rows[1][0]).toContain("ligne1");
    expect(rows[1][0]).toContain("ligne2");
  });
  it("nettoie <br> et BOM", () => {
    expect(parseCsv("\uFEFFA\nx<br>y\n")[1][0]).toBe("x\ny");
  });
  it("détecte le séparateur", () => {
    expect(detectDelimiter("a;b;c")).toBe(";");
    expect(detectDelimiter("a,b,c")).toBe(",");
  });
  it("en-tête : réordonnancement, accents et colonnes surnuméraires", () => {
    const m = matchCsvHeaders(["Statut", "Référence", "Inconnu", "vehiculespecid", "Valeur HT (€)"], "specs");
    expect(m.usedHeader).toBe(true);
    expect(m.colForField[0]).toBe(1); // reference
    expect(m.colForField.findIndex((c) => c === 1)).toBe(0);
    expect(m.colForField[1]).toBe(-1); // titre absent
    expect(m.colForField[m.colForField.length - 1]).toBeGreaterThanOrEqual(-1);
  });
  it("en-tête : pas d'en-tête sur des données brutes", () => {
    const m = matchCsvHeaders(["HTCS", "Voiture utilitaire", "AB-123-CD"], "specs");
    expect(m.usedHeader).toBe(false);
  });
  it("modèle : BOM + ; + en-têtes exacts", () => {
    const tpl = buildCsvTemplate("specs");
    expect(tpl.charCodeAt(0)).toBe(0xfeff);
    expect(tpl.split("\r\n")[0]).toContain("Référence;");
  });
});
