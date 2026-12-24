import { describe, expect, it } from "vitest";
import biblioteka from "@/data/kazne.json";
import vezaPodaci from "@/data/pitanje-kazna.json";
import type { BibliotekaKazni, VezaPitanjeKazna } from "@/lib/kazne";
import { MAX_TIJELO, brojIzmjena, nadjiIzmjene, procitajIzmjene, tijeloIzmjena } from "@/lib/kazneIzmjene";

const B = biblioteka as BibliotekaKazni;
const V = vezaPodaci as VezaPitanjeKazna;
const crveno = B.kazne.find((k) => k.id === "crveno")!;
const sa = (patch: Partial<typeof crveno>): BibliotekaKazni => ({
  ...B,
  kazne: B.kazne.map((k) => (k.id === "crveno" ? { ...k, ...patch } : k)),
});

describe("izmjene iz editora kazni", () => {
  it("isto stanje nema izmjena", () => {
    expect(brojIzmjena(nadjiIzmjene(B, V, B, V))).toBe(0);
  });

  it("šalje se samo ono što je promijenjeno", () => {
    const id = Object.keys(V)[0]!;
    const novaVeza = { ...V, [id]: { kazna_id: "crveno", bez_kazne: false, pregledano: true } };
    const i = nadjiIzmjene(B, V, sa({ iznos_max: 1200 }), novaVeza);
    expect(i.kazne.map((k) => k.id)).toEqual(["crveno"]);
    expect(Object.keys(i.veze)).toEqual([id]);
    const t = tijeloIzmjena(procitajIzmjene(JSON.parse(JSON.stringify(i)))!, B, V);
    expect(t).toContain(`iznos_max: ${crveno.iznos_max} → 1200`);
    expect(t).toContain(`PITANJE ${id}:`);
    expect(t.length).toBeLessThan(MAX_TIJELO);
  });

  it("neispravan ili prazan zahtjev se odbija", () => {
    expect(procitajIzmjene(null)).toBeNull();
    expect(procitajIzmjene({ kazne: [], veze: {} })).toBeNull();
    expect(procitajIzmjene({ kazne: [{ ...crveno, iznos_min: "500" }], veze: {} })).toBeNull();
    expect(procitajIzmjene({ kazne: [{ ...crveno, id: "../x" }], veze: {} })).toBeNull();
    expect(procitajIzmjene({ kazne: [], veze: { "1": { kazna_id: 5, bez_kazne: false, pregledano: true } } })).toBeNull();
  });

  it("nepoznata polja otpadaju, a tekst ne izlazi iz kod-bloka", () => {
    const i = procitajIzmjene({ kazne: [{ ...crveno, visak: 1, objasnjenje: "a\n```\n@neko" }], veze: {} })!;
    expect(i.kazne[0]).not.toHaveProperty("visak");
    expect(tijeloIzmjena(i, B, V)).toContain("````");
  });
});
