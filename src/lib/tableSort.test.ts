import { describe, expect, it } from "vitest";
import {
  compareCellValues, deadlineState, distinctFilterOptions, mergeFilterOptions,
  nextSortState, parseLocalizedNumber, sortRows,
} from "./tableSort";

describe("V0.3.9 — tri interactif typé", () => {
  it("cycle asc → desc → défaut", () => {
    expect(nextSortState(null, "a")).toEqual({ key: "a", direction: "asc" });
    expect(nextSortState({ key: "a", direction: "asc" }, "a")).toEqual({ key: "a", direction: "desc" });
    expect(nextSortState({ key: "a", direction: "desc" }, "a")).toBeNull();
    expect(nextSortState({ key: "a", direction: "desc" }, "b")).toEqual({ key: "b", direction: "asc" });
  });

  it("comparaison numérique réelle (montants FR, km, années, litres)", () => {
    expect(parseLocalizedNumber("1 500,50 €")).toBe(1500.5);
    expect(parseLocalizedNumber("1.500")).toBe(1500);
    expect(parseLocalizedNumber("49.5")).toBe(49.5);
    expect(parseLocalizedNumber(12000)).toBe(12000);
    expect(compareCellValues("2 500 €", "900 €")).toBeGreaterThan(0);
    expect(compareCellValues(900, 2500)).toBeLessThan(0);
    expect(compareCellValues("2020", "2019")).toBeGreaterThan(0);
  });

  it("comparaison chronologique ISO et FR, vides en dernier (asc)", () => {
    expect(compareCellValues("2024-01-15", "2023-12-31")).toBeGreaterThan(0);
    expect(compareCellValues("15/01/2024", "2023-12-31")).toBeGreaterThan(0);
    expect(compareCellValues(null, "2020-01-01")).toBeGreaterThan(0);
    expect(compareCellValues("", "abc")).toBeGreaterThan(0);
  });

  it("alphabétique naturel : références …0001 à …0038 dans l'ordre numérique", () => {
    const refs = ["REF-0038", "REF-0002", "REF-0010", "REF-0001"];
    const sorted = refs.sort((a, b) => compareCellValues(a, b));
    expect(sorted).toEqual(["REF-0001", "REF-0002", "REF-0010", "REF-0038"]);
    expect(compareCellValues("Véhicule B", "Véhicule A")).toBeGreaterThan(0);
  });

  it("tri stable asc/desc et retour à l'ordre par défaut (null)", () => {
    const rows = [
      { id: "3", montant: 300 },
      { id: "1", montant: 100 },
      { id: "2", montant: 100 },
    ];
    const acc = (r: (typeof rows)[number], k: string) => r[k as keyof typeof r];
    expect(sortRows(rows, acc, { key: "montant", direction: "asc" }).map((r) => r.id)).toEqual(["1", "2", "3"]);
    expect(sortRows(rows, acc, { key: "montant", direction: "desc" }).map((r) => r.id)).toEqual(["3", "1", "2"]);
    expect(sortRows(rows, acc, null).map((r) => r.id)).toEqual(["3", "1", "2"]);
  });

  it("état d'échéance dérivé (retard / ≤ 30 j / OK / aucune date)", () => {
    const today = new Date(2026, 11, 15);
    expect(deadlineState("2026-12-01", today)).toBe("overdue");
    expect(deadlineState("2027-01-10", today)).toBe("soon");
    expect(deadlineState("2027-06-01", today)).toBe("ok");
    expect(deadlineState("", today)).toBe("none");
    expect(deadlineState(null, today)).toBe("none");
  });

  it("options de filtres dynamiques + fusion avec le modèle", () => {
    const rows = [
      { marque: "Renault" }, { marque: "Peugeot" }, { marque: "Renault" }, { marque: "" }, { marque: null },
    ];
    expect(distinctFilterOptions(rows as never, "marque")).toEqual([
      { value: "Peugeot", label: "Peugeot" },
      { value: "Renault", label: "Renault" },
    ]);
    const merged = mergeFilterOptions(["Essence", "Diesel"], [
      { value: "Diesel", label: "Diesel" },
      { value: "GNR", label: "GNR" },
    ]);
    expect(merged.map((o) => o.value)).toContain("GNR");
    expect(merged.filter((o) => o.value === "Diesel")).toHaveLength(1);
  });
});
