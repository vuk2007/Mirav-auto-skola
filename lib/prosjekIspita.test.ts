import { describe, expect, it } from "vitest";
import { pregledSimulacija, procitajSimulacije } from "./prosjekIspita";

const sim = (...bodovi: number[]) =>
  bodovi.map((scored, i) => ({ scored, date: new Date(Date.UTC(2026, 11, i + 1)).toISOString() }));

describe("prosjek simulacija", () => {
  it("nema ga dok nema nijedne simulacije", () => {
    expect(pregledSimulacija([])).toBeNull();
  });

  it("računa samo posljednjih pet, a broji sve", () => {
    const p = pregledSimulacija(sim(10, 20, 60, 68, 70, 76, 80))!;
    expect(p.prosjek).toBe(70.8);
    expect([p.polozeno, p.od, p.ukupno]).toEqual([4, 5, 7]);
    expect(p.posljednje.map((s) => s.scored)).toEqual([80, 76, 70, 68, 60]);
  });

  it("prosjek ispod praga se ne zaokružuje na prag", () => {
    // 339 / 5 = 67,8; 203 / 3 = 67,66…
    expect(pregledSimulacija(sim(68, 68, 68, 68, 67))!.prosjek).toBe(67.8);
    expect(pregledSimulacija(sim(68, 68, 67))!.prosjek).toBe(67.6);
  });

  it("preskače neispravne zapise", () => {
    const [dobar] = sim(70);
    expect(procitajSimulacije([dobar, null, { scored: 99, date: dobar!.date }, { scored: 5, date: "x" }, 3])).toEqual([dobar]);
    expect(procitajSimulacije({ scored: 70 })).toEqual([]);
  });
});
