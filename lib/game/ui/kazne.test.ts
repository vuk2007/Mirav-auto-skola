import { describe, expect, it } from "vitest";
import biblioteka from "@/data/kazne.json";
import { PENALTY_REF } from "@/lib/game/sim/world";
import type { BibliotekaKazni } from "@/lib/kazne";

/**
 * Prekršaj u igri pokazuje na kaznu slug-om, a slug se nigdje ne provjerava u
 * vrijeme prevođenja. Ako se u katalogu preimenuje unos, kartica kazne prestane
 * da se prikazuje — i to tiho, jer je prazna kazna ionako uredno stanje. Zato
 * veza mora da ima test.
 */
const KATALOG = biblioteka as BibliotekaKazni;

describe("veza prekršaja i kataloga kazni", () => {
  it("svaki `penaltyRef` postoji u biblioteci", () => {
    const ids = new Set(KATALOG.kazne.map((k) => k.id));
    for (const [tip, ref] of Object.entries(PENALTY_REF)) {
      if (ref === null) continue;
      expect(ids.has(ref), `prekršaj „${tip}" pokazuje na nepostojeću kaznu „${ref}"`).toBe(true);
    }
  });

  it("kazne koje zavise od mjesta prekršaja postoje u biblioteci", () => {
    // Ove dvije igra ne čita iz tabele, nego ih bira u trenutku prekršaja.
    const ids = new Set(KATALOG.kazne.map((k) => k.id));
    expect(ids.has("pjesacki-prelaz-semafor")).toBe(true);
    expect(ids.has("autoput-ukljucivanje")).toBe(true);
  });

  it("prekršaj bez veze je namjerno takav, a ne zaboravljen", () => {
    // Sudar je posljedica drugog prekršaja, a za stajanje na slobodnom putu
    // zakon nema odgovarajuću kaznu. Ostali moraju imati vezu.
    const bez = Object.entries(PENALTY_REF)
      .filter(([, ref]) => ref === null)
      .map(([tip]) => tip);
    expect(bez).toEqual(["collision", "obstruction"]);
  });
});
