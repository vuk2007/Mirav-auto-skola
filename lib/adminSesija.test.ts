import { describe, expect, it } from "vitest";
import { kljucLinka, kljucLinkaTacan, lozinkaTacna, napraviSesiju, sesijaVazi } from "@/lib/adminSesija";

const SAD = Date.UTC(2026, 11, 24, 10);
const OSAM_SATI = 8 * 60 * 60;

describe("sesija editora kazni", () => {
  it("kolačić napravljen lozinkom važi dok traje rok", () => {
    const k = napraviSesiju("tajna", SAD, OSAM_SATI);
    expect(sesijaVazi(k, "tajna", SAD)).toBe(true);
    expect(sesijaVazi(k, "tajna", SAD + (OSAM_SATI - 1) * 1000)).toBe(true);
    expect(sesijaVazi(k, "tajna", SAD + OSAM_SATI * 1000)).toBe(false);
  });

  it("ručno upisan ili izmijenjen kolačić ne otvara editor", () => {
    expect(sesijaVazi("1", "tajna", SAD)).toBe(false);
    expect(sesijaVazi(undefined, "tajna", SAD)).toBe(false);
    const k = napraviSesiju("tajna", SAD, OSAM_SATI);
    const [rok, potpis] = k.split(".");
    // Produžen rok uz stari potpis.
    expect(sesijaVazi(`${Number(rok) + 3600}.${potpis}`, "tajna", SAD)).toBe(false);
    expect(sesijaVazi(`${rok}.x${potpis}`, "tajna", SAD)).toBe(false);
  });

  it("promjena lozinke poništava stare kolačiće", () => {
    const k = napraviSesiju("stara", SAD, OSAM_SATI);
    expect(sesijaVazi(k, "nova", SAD)).toBe(false);
    expect(sesijaVazi(k, undefined, SAD)).toBe(false);
  });

  it("tajni link važi samo za lozinku iz koje je napravljen", () => {
    const k = kljucLinka("tajna");
    expect(k).not.toContain("tajna");
    expect(kljucLinkaTacan(k, "tajna")).toBe(true);
    expect(kljucLinkaTacan(k, "nova")).toBe(false);
    expect(kljucLinkaTacan("", "tajna")).toBe(false);
    expect(kljucLinkaTacan(kljucLinka(""), "")).toBe(false);
    // Ključ linka nije ni kolačić ni lozinka.
    expect(sesijaVazi(k, "tajna", SAD)).toBe(false);
  });

  it("lozinka", () => {
    expect(lozinkaTacna("tajna", "tajna")).toBe(true);
    expect(lozinkaTacna("tajna ", "tajna")).toBe(false);
    expect(lozinkaTacna("", "")).toBe(false);
  });
});
