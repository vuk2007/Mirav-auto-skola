import { describe, expect, it } from "vitest";
import biblioteka from "@/data/kazne.json";
import vezaPodaci from "@/data/pitanje-kazna.json";
import pitanja from "@/public/questions.json";
import {
  formatBodovi,
  formatIznos,
  jePotvrdjena,
  moziPotvrditi,
  sankcijeKazne,
  type BibliotekaKazni,
  type Kazna,
  type VezaPitanjeKazna,
} from "@/lib/kazne";

const KAZNE = (biblioteka as BibliotekaKazni).kazne;
const VEZA = vezaPodaci as VezaPitanjeKazna;

const kazna = (x: Partial<Kazna>): Kazna => ({ ...(KAZNE[0] as Kazna), iznos_min: null, iznos_max: null, zatvor: null, kazneni_poeni: null, zabrana_upravljanja: null, ...x });

describe("podaci o kaznama", () => {
  it("svaki id je jedinstven, a svaka kazna ima sve što potvrda traži", () => {
    expect(new Set(KAZNE.map((k) => k.id)).size).toBe(KAZNE.length);
    for (const k of KAZNE) expect(moziPotvrditi(k).razlozi, k.id).toEqual([]);
  });

  it("svako pitanje iz baze ima odluku: kaznu koja postoji, ili „bez kazne”", () => {
    const potvrdjene = new Set(KAZNE.filter(jePotvrdjena).map((k) => k.id));
    const ids = (pitanja as { id: number }[]).map((p) => String(p.id));
    expect(Object.keys(VEZA).sort()).toEqual([...ids].sort());
    for (const id of ids) {
      const v = VEZA[id];
      expect(v?.pregledano, `pitanje ${id}`).toBe(true);
      if (v?.bez_kazne) expect(v.kazna_id, `pitanje ${id}`).toBeNull();
      else expect(potvrdjene.has(v?.kazna_id ?? ""), `pitanje ${id} → ${v?.kazna_id}`).toBe(true);
    }
  });
});

describe("ispis kazne", () => {
  it("iznos", () => {
    expect(formatIznos(500, 1000)).toBe("500–1.000 €");
    expect(formatIznos(150, 150)).toBe("150 €");
    expect(formatIznos(null, null)).toBe("—");
  });

  it("broj bodova se slaže sa imenicom", () => {
    expect([1, 2, 4, 5, 11, 12, 21, 22].map(formatBodovi)).toEqual([
      "1 kazneni bod",
      "2 kaznena boda",
      "4 kaznena boda",
      "5 kaznenih bodova",
      "11 kaznenih bodova",
      "12 kaznenih bodova",
      "21 kazneni bod",
      "22 kaznena boda",
    ]);
  });

  it("zatvor stoji uz iznos, a bez iznosa sam", () => {
    expect(sankcijeKazne(kazna({ iznos_min: 500, iznos_max: 1000, zatvor: "do 60 dana", kazneni_poeni: 4 }))).toEqual([
      "500–1.000 € ili zatvor do 60 dana",
      "4 kaznena boda",
    ]);
    expect(sankcijeKazne(kazna({ zatvor: "15–60 dana" }))).toEqual(["zatvor 15–60 dana"]);
  });
});
