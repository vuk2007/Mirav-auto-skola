/**
 * Izmjene kazni koje važe odmah, bez novog objavljivanja sajta.
 *
 * `data/kazne.json` je osnova. Preko nje ide sloj izmjena: za svaku promijenjenu
 * kaznu samo polja koja se razlikuju. Sloj se čuva u privatnom repou (vidi
 * `lib/kazneSkladiste.ts`), a primjenjuje na spisku, uz pitanja i u igri.
 *
 * Bez pristupa mreži i tajnama, pa ga smije uvesti i klijent.
 */

import type { Kazna } from "./kazne";
import { moziPotvrditi } from "./kazne";

/** Polja koja se mijenjaju na stranici `/kazne`. */
export const POLJA_UZIVO = [
  "kategorija",
  "naslov",
  "objasnjenje",
  "iznos_min",
  "iznos_max",
  "zatvor",
  "kazneni_poeni",
  "zabrana_upravljanja",
  "clan",
  "izvor",
] as const;

export type IzmjenaKazne = Partial<Pick<Kazna, (typeof POLJA_UZIVO)[number]>> & { potvrdjeno_dana?: string };
export type SlojIzmjena = Record<string, IzmjenaKazne>;

const BROJEVI: Record<string, number> = { iznos_min: 20_000, iznos_max: 20_000, kazneni_poeni: 50 };
const MOGU_BITI_PRAZNA = new Set<string>(["zatvor", "zabrana_upravljanja"]);
const DATUM = /^\d{4}-\d{2}-\d{2}$/;

/** Vrijednost polja ako je ispravna, inače `undefined`. */
function procitajPolje(p: string, v: unknown): string | number | null | undefined {
  const najvise = BROJEVI[p];
  if (najvise !== undefined) {
    if (v === null) return null;
    return typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= najvise ? v : undefined;
  }
  if (v === null || v === undefined) return MOGU_BITI_PRAZNA.has(p) ? null : undefined;
  if (typeof v !== "string") return undefined;
  const t = v.trim();
  if (t.length > (p === "objasnjenje" ? 1500 : 200)) return undefined;
  return t === "" && MOGU_BITI_PRAZNA.has(p) ? null : t;
}

export function primijeniIzmjenu(k: Kazna, i: IzmjenaKazne | undefined): Kazna {
  return i ? { ...k, ...i } : k;
}

export function primijeniIzmjene(kazne: Kazna[], sloj: SlojIzmjena): Kazna[] {
  return kazne.map((k) => primijeniIzmjenu(k, sloj[k.id]));
}

/**
 * Nova vrijednost kazne sa stranice → izmjena u odnosu na osnovu. `null` u
 * `izmjena` znači da je kazna opet ista kao osnova.
 */
export function napraviIzmjenu(
  osnova: Kazna,
  nova: unknown,
  dan: string,
): { izmjena: IzmjenaKazne | null } | { greska: string } {
  if (!nova || typeof nova !== "object") return { greska: "Neispravan zahtjev." };
  const o = nova as Record<string, unknown>;
  const razlika: Record<string, unknown> = {};
  for (const p of POLJA_UZIVO) {
    const v = procitajPolje(p, o[p]);
    if (v === undefined) return { greska: "Neko polje nije ispravno: tekst je predugačak ili je broj prevelik." };
    if (v !== (osnova[p] ?? null)) razlika[p] = v;
  }
  const { moze, razlozi } = moziPotvrditi({ ...osnova, ...razlika });
  if (!moze) return { greska: `Ne može da se sačuva: ${razlozi.join(", ")}.` };
  if (Object.keys(razlika).length === 0) return { izmjena: null };
  return { izmjena: { ...(razlika as IzmjenaKazne), potvrdjeno_dana: dan } };
}

/** Sloj iz zapisa: uzima samo poznata i ispravna polja, ostalo preskače. */
export function procitajSloj(v: unknown): SlojIzmjena {
  const out: SlojIzmjena = {};
  if (!v || typeof v !== "object") return out;
  for (const [id, i] of Object.entries(v as Record<string, unknown>)) {
    if (!/^[a-z0-9-]{1,120}$/.test(id) || !i || typeof i !== "object") continue;
    const o = i as Record<string, unknown>;
    const cisto: Record<string, unknown> = {};
    for (const p of POLJA_UZIVO) {
      if (!(p in o)) continue;
      const vr = procitajPolje(p, o[p]);
      if (vr !== undefined) cisto[p] = vr;
    }
    if (Object.keys(cisto).length === 0) continue;
    if (typeof o.potvrdjeno_dana === "string" && DATUM.test(o.potvrdjeno_dana)) cisto.potvrdjeno_dana = o.potvrdjeno_dana;
    out[id] = cisto as IzmjenaKazne;
  }
  return out;
}

const prikaz = (v: unknown) => (v === null || v === undefined || v === "" ? "(prazno)" : String(v));

/** „prije → poslije", za istoriju izmjena. */
export function opisIzmjene(prije: Kazna, poslije: Kazna): string {
  return [
    `${poslije.naslov} [${poslije.id}]`,
    ...POLJA_UZIVO.filter((p) => (prije[p] ?? null) !== (poslije[p] ?? null)).map(
      (p) => `  ${p}: ${prikaz(prije[p])} → ${prikaz(poslije[p])}`,
    ),
  ].join("\n");
}
