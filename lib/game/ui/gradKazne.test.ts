import { describe, expect, it } from "vitest";
import biblioteka from "@/data/javno/kazne.json";
import type { BibliotekaKazni } from "@/lib/kazne";
import type { GradskiPrekrsaj, VrstaGradskogPrekrsaja } from "../grad/sudija";
import { kaznaPrekrsaja } from "./gradKazne";

const IDS = new Set((biblioteka as BibliotekaKazni).kazne.map((k) => k.id));

const p = (vrsta: VrstaGradskogPrekrsaja, detalji: GradskiPrekrsaj["detalji"] = {}): GradskiPrekrsaj => ({
  vrsta,
  ozbiljnost: "fail",
  t: 0,
  x: 0,
  y: 0,
  detalji,
});

const VRSTE: Readonly<Record<VrstaGradskogPrekrsaja, true>> = {
  redLight: true,
  stopSign: true,
  wrongWay: true,
  zabranaSkretanja: true,
  polukruzno: true,
  speeding: true,
  wrongSide: true,
  parkingViolation: true,
  indicatorMissing: true,
  indicatorWrong: true,
  indicatorLate: true,
  indicatorLeftOn: true,
  wrongLaneForTurn: true,
  laneDisciplineRoundabout: true,
  crossingSolidLine: true,
  busLane: true,
  collision: true,
  rightOfWay: true,
  pedestrianRightOfWay: true,
  redLightPedestrian: true,
  pedestrianCollision: true,
  busDeparture: true,
  emergencyVehicle: true,
};

describe("kazna za gradski prekršaj", () => {
  it("svaka kazna postoji među potvrđenima; bez kazne su samo namjerno izostavljeni", () => {
    const bez: string[] = [];
    for (const vrsta of Object.keys(VRSTE) as VrstaGradskogPrekrsaja[]) {
      const k = kaznaPrekrsaja(p(vrsta, vrsta === "speeding" ? { brzina: 60, ogranicenje: 50 } : {}));
      if (k === null) bez.push(vrsta);
      else expect(IDS.has(k), `${vrsta} → ${k}`).toBe(true);
    }
    expect(bez).toEqual(["laneDisciplineRoundabout", "collision", "pedestrianCollision", "busDeparture"]);
  });

  it("brzina: stepen po prekoračenju u naselju, iznad 50 opšta stavka", () => {
    const za = (brzina: number, ogranicenje: number) => kaznaPrekrsaja(p("speeding", { brzina, ogranicenje }))!;
    expect(za(58, 50)).toBe("brzina-do-10-km-h");
    expect(za(65, 50)).toBe("brzina-10-20-km-h");
    expect(za(75, 50)).toBe("brzina-20-30-km-h");
    expect(za(90, 50)).toBe("brzina-30-50-km-h");
    expect(za(105, 50)).toBe("brzina-50-60-km-h");
    expect(za(115, 50)).toBe("brzina-60-70-km-h");
    expect(za(120, 50)).toBe("brzina-preko-70-u-naselju-90-van-naselja");
    expect(za(95, 80)).toBe("brzina");
    for (const b of [58, 65, 75, 90, 105, 115, 120]) expect(IDS.has(za(b, 50))).toBe(true);
  });

  it("mjesto mijenja kaznu: odvojen kolovoz, široka ulica, most", () => {
    const k = [
      kaznaPrekrsaja(p("wrongWay", { odvojen: 1 })),
      kaznaPrekrsaja(p("wrongSide", { trake: 4 })),
      kaznaPrekrsaja(p("wrongSide", { trake: 2 })),
      kaznaPrekrsaja(p("polukruzno", { gdje: "most" })),
      kaznaPrekrsaja(p("polukruzno", { gdje: "semafor" })),
    ];
    expect(k).toEqual(["suprotna-kolovozna-traka", "suprotna-traka", "desna-strana", "polukruzno", "polukruzno-znak"]);
    for (const x of k) expect(IDS.has(x!)).toBe(true);
  });
});
