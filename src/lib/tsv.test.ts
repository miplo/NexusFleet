import { describe, expect, it } from "vitest";
import { parseTsvGrid, parseFrDate, parseFrNumber, parseFrBool, autoMapColumns, buildImportRows, detectHeader, cleanSharePointText, canonicalChoice, isEmptyCell, gridColumnLimit, type LookupProvider } from "./tsv";
import { listDef, ENERGIES, TYPES_VEHICULE } from "./schemas";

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
  it("dates JJ/MM/AAAA, AAAA-MM-JJ et ISO complet (jours)", () => {
    expect(parseFrDate("14/12/2026")).toBe("2026-12-14");
    expect(parseFrDate("01/02/2026 09:30")).toBe("2026-02-01");
    expect(parseFrDate("01/02/2026 09:30", true)).toBe("2026-02-01T09:30");
    expect(parseFrDate("2026-12-14")).toBe("2026-12-14");
    expect(parseFrDate("2006-09-21T22:00:00Z")).toBe("2006-09-21");
    expect(parseFrDate("2006-09-21T22:00:00Z", true)).toBe("2006-09-21T22:00");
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
    // V1.1.1 : `reference` insérée en tête des champs → décalage positionnel +1.
    expect(map).toEqual(["reference", "titre", "vehiculeSpecId"]);
  });
  it("V0.3.7/V0.3.8 — ordre SharePoint grille specs, ligne sans en-tête (périmètre #20)", () => {
    const specs = listDef("specs");
    const line = ["REF-1", "Camion benne", "AB-123-CD", "Véhicule de plus de 3T5", "Renault", "Master", "Diesel", "Camion", "Camion benne", "21/09/2006", "315/70 R22", "VF1FD000123456", "1", "45000", "RAS<br/>graissé", "HS / Panne", "2020-01-15", "Achat comptant", "veh@mairie.fr", "20000", "12"];
    const grid = [line];
    expect(detectHeader(grid, specs)).toBe(false);
    const map = autoMapColumns(specs, null, 21);
    expect(map.slice(0, 3)).toEqual(["reference", "titre", "immat"]);
    // V0.3.8 : la colonne #21 (au-delà du périmètre #20) est ignorée par défaut.
    expect(map[19]).toBe("periodRevKm");
    expect(map[20]).toBeNull();
    const rows = buildImportRows(specs, grid, map, lookups);
    expect(rows[0].values.reference).toBe("REF-1");
    expect(rows[0].values.titre).toBe("Camion benne");
    expect(rows[0].values.immat).toBe("AB-123-CD");
    expect(rows[0].values.miseEnCirc).toBe("2006-09-21");
    expect(rows[0].values.valeurHt).toBe(45000);
    expect(rows[0].values.commentaire).toBe("RAS\ngraissé");
    expect(rows[0].values.statut).toBe("Hors Service/Panne");
    expect(rows[0].values.dateAcquisition).toBe("2020-01-15");
    expect(rows[0].values.periodRevKm).toBe(20000);
    expect(rows[0].values.periodRevMois).toBeUndefined();
    expect(rows[0].status).not.toBe("error");
  });
  it("V0.3.7 — en-tête SharePoint détectée, mapping explicite au-delà du périmètre", () => {
    const specs = listDef("specs");
    const head = ["Référence", "Titre", "Immatriculation", "Catégorie", "Marque", "Version", "Énergie", "Genre", "Type de véhicule", "Mise en circulation", "Dimensions pneus", "N° de série", "Code certif.", "Valeur HT", "Commentaire", "Statut", "Date d'acquisition", "Mode d'acquisition", "Agenda Outlook", "Périodicité révision (km)", "Périodicité révision (mois)"];
    expect(detectHeader([head], specs)).toBe(true);
    const map = autoMapColumns(specs, head, head.length);
    expect(map[0]).toBe("reference");
    expect(map[2]).toBe("immat");
    expect(map[14]).toBe("commentaire");
    expect(map[15]).toBe("statut");
    // Avec en-tête explicite, #21 reste mappable (mapping manuel conservé).
    expect(map[20]).toBe("periodRevMois");
    expect(canonicalChoice("HS / Panne")).toBe("Hors Service/Panne");
    expect(cleanSharePointText("a<br/>b<br>c")).toBe("a\nb\nc");
  });
  it("V0.3.8 — cellules vides SharePoint « ; », « - », « N/A », « null » → valeurs absentes", () => {
    const specs = listDef("specs");
    expect(isEmptyCell(";")).toBe(true);
    expect(isEmptyCell("-")).toBe(true);
    expect(isEmptyCell("—")).toBe(true);
    expect(isEmptyCell("N/A")).toBe(true);
    expect(isEmptyCell("null")).toBe(true);
    expect(isEmptyCell("undefined")).toBe(true);
    expect(isEmptyCell(" ; ; ")).toBe(true);
    expect(isEmptyCell("12")).toBe(false);
    expect(isEmptyCell("Voiture")).toBe(false);
    const line = ["REF-2", "Voiture", "AB-123-CD", ";", "-", "null", "GNR", ";", "Voiture", ";", "N/A", "undefined", ";", "-", "—", ";", "N/A", ";", "-", "20000", "colonne-ignoree"];
    const map = autoMapColumns(specs, null, line.length);
    expect(gridColumnLimit(specs)).toBe(20);
    expect(map[20]).toBeNull();
    const rows = buildImportRows(specs, [line], map, lookups);
    // Aucune erreur « date illisible « ; » », montant illisible ou hors liste sur cellule vide.
    expect(rows[0].status).not.toBe("error");
    expect(rows[0].messages.join(" ")).not.toMatch(/illisible|hors liste/);
    expect(rows[0].values.miseEnCirc).toBeUndefined();
    expect(rows[0].values.valeurHt).toBeUndefined();
    expect(rows[0].values.energie).toBe("GNR");
    expect(rows[0].values.typeVehicule).toBe("Voiture");
    expect(rows[0].values.periodRevKm).toBe(20000);
    expect(rows[0].values.periodRevMois).toBeUndefined();
  });
  it("V0.3.8 — enums Énergie/Type véhicule + alias legacy", () => {
    expect(ENERGIES).toEqual(["Essence", "Diesel", "Électrique", "Hybride", "GNR", "Aucune", "Autre"]);
    expect(TYPES_VEHICULE[0]).toBe("Voiture");
    expect(TYPES_VEHICULE).toContain("Compacteur/rouleau");
    expect(canonicalChoice("Aucune")).toBe("Aucune");
    expect(canonicalChoice("Autre (GPL…)")).toBe("Autre");
    expect(canonicalChoice("Comptacteur/rouleau")).toBe("Compacteur/rouleau");
  });
});