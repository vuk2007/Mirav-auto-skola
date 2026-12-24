import { describe, expect, it } from "vitest";
import biblioteka from "@/data/kazne.json";
import type { BibliotekaKazni } from "./kazne";
import { napraviIzmjenu, primijeniIzmjenu, procitajSloj } from "./kazneUzivo";

const KAZNE = (biblioteka as BibliotekaKazni).kazne;
const K = KAZNE.find((k) => k.id === "crveno")!;
const DAN = "2026-12-24";

describe("izmjene kazni koje važe odmah", () => {
  it("čuva samo promijenjena polja i prolazi kroz zapis bez gubitka", () => {
    const r = napraviIzmjenu(K, { ...K, iznos_max: 1234, zatvor: " " }, DAN);
    expect(r).toEqual({ izmjena: { iznos_max: 1234, zatvor: null, potvrdjeno_dana: DAN } });
    if (!("izmjena" in r)) return;
    const sloj = procitajSloj(JSON.parse(JSON.stringify({ [K.id]: r.izmjena })));
    expect(primijeniIzmjenu(K, sloj[K.id])).toEqual({ ...K, iznos_max: 1234, zatvor: null, potvrdjeno_dana: DAN });
  });

  it("svaka postojeća kazna može da se sačuva bez promjene", () => {
    for (const k of KAZNE) expect(napraviIzmjenu(k, k, DAN), k.id).toEqual({ izmjena: null });
  });

  it("odbija ono što ne smije na sajt", () => {
    for (const losa of [
      { ...K, iznos_max: 1 },
      { ...K, iznos_max: -5 },
      { ...K, iznos_max: 999_999 },
      { ...K, iznos_max: "1000" },
      { ...K, clan: "" },
      { ...K, naslov: "x".repeat(300) },
      null,
    ])
      expect(napraviIzmjenu(K, losa, DAN)).toHaveProperty("greska");
  });

  it("iz zapisa uzima samo poznata polja", () => {
    expect(procitajSloj({ crveno: { iznos_max: 900, status: "nepotvrdjeno", id: "x", iznos_min: "a" }, "LOŠ ID": { iznos_max: 1 }, a: null })).toEqual({
      crveno: { iznos_max: 900 },
    });
    expect(procitajSloj("nesto")).toEqual({});
  });
});
