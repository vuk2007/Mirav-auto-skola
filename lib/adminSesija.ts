/**
 * Sesija editora kazni — samo za server.
 *
 * Kolačić nosi rok i potpis tog roka, napravljen ključem izvedenim iz
 * `ADMIN_PASSWORD`. Ranije je nosio samo „1", pa ga je svako mogao sam upisati
 * u browseru i ući bez lozinke. Potpis bez lozinke ne može da se napravi, a
 * promjena lozinke na Vercelu odmah poništava sve stare kolačiće.
 */

import { createHash, createHmac, timingSafeEqual } from "node:crypto";

const OZNAKA = "mirav-admin-sesija:v1";
const OZNAKA_LINKA = "mirav-admin-link:v1";

/** Osam sati je jedan radni dan; duže nema potrebe. */
export const TRAJANJE_SESIJE_S = 8 * 60 * 60;

function potpis(lozinka: string, rok: number): string {
  return createHmac("sha256", `${OZNAKA}:${lozinka}`).update(String(rok)).digest("base64url");
}

/** Poređenje u stalnom vremenu, da se lozinka ne može pogađati po brzini odgovora. */
function isto(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export function lozinkaTacna(unesena: string, ocekivana: string): boolean {
  return ocekivana.length > 0 && isto(unesena, ocekivana);
}

/**
 * Ključ tajnog linka za editor. Izveden iz lozinke, pa se nigdje ne čuva, a
 * iz njega se lozinka ne može dobiti; promjena lozinke poništava stare linkove.
 */
export function kljucLinka(lozinka: string): string {
  return createHmac("sha256", `${OZNAKA_LINKA}:${lozinka}`).update("editor-kazni").digest("base64url");
}

export function kljucLinkaTacan(unesen: string, lozinka: string): boolean {
  return lozinka.length > 0 && isto(unesen, kljucLinka(lozinka));
}

/** Vrijednost kolačića koja važi do `sadMs + trajanjeS`. */
export function napraviSesiju(lozinka: string, sadMs: number, trajanjeS: number): string {
  const rok = Math.floor(sadMs / 1000) + trajanjeS;
  return `${rok}.${potpis(lozinka, rok)}`;
}

/** Da li je kolačić napravljen ovom lozinkom i da li mu rok još traje. */
export function sesijaVazi(vrijednost: string | undefined, lozinka: string | undefined, sadMs: number): boolean {
  if (!vrijednost || !lozinka) return false;
  const tacka = vrijednost.indexOf(".");
  if (tacka <= 0) return false;
  const rok = Number(vrijednost.slice(0, tacka));
  if (!Number.isSafeInteger(rok) || rok * 1000 <= sadMs) return false;
  return isto(vrijednost.slice(tacka + 1), potpis(lozinka, rok));
}
