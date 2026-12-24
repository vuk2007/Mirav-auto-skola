/**
 * Izmjene iz editora kazni: šta se razlikuje od stanja na sajtu i kako to
 * izgleda kao GitHub Issue. Izmjena se ne objavljuje sama — čeka da je neko
 * pregleda i unese u `data/`.
 *
 * Link za editor može da se proslijedi dalje, pa je sve što stigne nepovjerljivo:
 * uzimaju se samo poznata polja, a tekst ide u kod-blok (vidi `lib/prijava.ts`).
 */

import { PRAZNO_STANJE, type BibliotekaKazni, type Kazna, type PitanjeKazna, type VezaPitanjeKazna } from "./kazne";
import { blok } from "./prijava";

export interface IzmjeneKazni {
  /** Nove i izmijenjene kazne, cijele. */
  kazne: Kazna[];
  /** Pitanja kojima je promijenjena kazna. */
  veze: VezaPitanjeKazna;
}

/** GitHub ne prima duži tekst od 65.536 znakova. */
export const MAX_TIJELO = 60_000;

const TEKST = ["id", "kategorija", "naslov", "objasnjenje", "clan", "izvor", "potvrdio", "potvrdjeno_dana"] as const;
const TEKST_ILI_NISTA = ["zatvor", "zabrana_upravljanja", "napomena"] as const;
const BROJ_ILI_NISTA = ["iznos_min", "iznos_max", "kazneni_poeni"] as const;
const POLJA = [...TEKST, ...TEKST_ILI_NISTA, ...BROJ_ILI_NISTA, "status"] as const;

const istaKazna = (a: Kazna, b: Kazna) => POLJA.every((p) => (a[p] ?? null) === (b[p] ?? null));
const istaVeza = (a: PitanjeKazna, b: PitanjeKazna) =>
  a.kazna_id === b.kazna_id && a.bez_kazne === b.bez_kazne && a.pregledano === b.pregledano;

export function nadjiIzmjene(
  bibliotekaSajta: BibliotekaKazni,
  vezaSajta: VezaPitanjeKazna,
  biblioteka: BibliotekaKazni,
  veza: VezaPitanjeKazna,
): IzmjeneKazni {
  const stare = new Map(bibliotekaSajta.kazne.map((k) => [k.id, k]));
  return {
    kazne: biblioteka.kazne.filter((k) => {
      const s = stare.get(k.id);
      return !s || !istaKazna(s, k);
    }),
    veze: Object.fromEntries(Object.entries(veza).filter(([id, v]) => !istaVeza(vezaSajta[id] ?? PRAZNO_STANJE, v))),
  };
}

export const brojIzmjena = (i: IzmjeneKazni): number => i.kazne.length + Object.keys(i.veze).length;

function procitajKaznu(v: unknown): Kazna | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (!TEKST.every((p) => typeof o[p] === "string" && o[p].length <= 2000)) return null;
  if (!TEKST_ILI_NISTA.every((p) => o[p] == null || (typeof o[p] === "string" && o[p].length <= 2000))) return null;
  if (!BROJ_ILI_NISTA.every((p) => o[p] == null || Number.isFinite(o[p]))) return null;
  if (o.status !== "potvrdjeno" && o.status !== "nepotvrdjeno") return null;
  if (!/^[a-z0-9-]{1,120}$/.test(o.id as string)) return null;
  return Object.fromEntries(POLJA.map((p) => [p, o[p] ?? null])) as unknown as Kazna;
}

/** Provjerene izmjene, ili `null` kad zahtjev nije ispravan ili je prazan. */
export function procitajIzmjene(telo: unknown): IzmjeneKazni | null {
  if (!telo || typeof telo !== "object") return null;
  const { kazne, veze } = telo as { kazne?: unknown; veze?: unknown };
  if (!Array.isArray(kazne) || !veze || typeof veze !== "object") return null;
  const procitane = kazne.map(procitajKaznu);
  if (procitane.some((k) => k === null)) return null;
  const cisteVeze: VezaPitanjeKazna = {};
  for (const [id, v] of Object.entries(veze as Record<string, Partial<PitanjeKazna> | null>)) {
    if (!/^\d{1,4}$/.test(id) || !v) return null;
    const { kazna_id, bez_kazne, pregledano } = v;
    if (kazna_id !== null && (typeof kazna_id !== "string" || !/^[a-z0-9-]{1,120}$/.test(kazna_id))) return null;
    if (typeof bez_kazne !== "boolean" || typeof pregledano !== "boolean") return null;
    cisteVeze[id] = { kazna_id, bez_kazne, pregledano };
  }
  const izmjene = { kazne: procitane as Kazna[], veze: cisteVeze };
  return brojIzmjena(izmjene) > 0 ? izmjene : null;
}

const prikaz = (v: unknown) => (v === null || v === undefined || v === "" ? "(prazno)" : String(v));

/** Tekst Issue-a: prvo čitljiv spisak „prije → poslije", pa podaci za unos. */
export function tijeloIzmjena(i: IzmjeneKazni, bibliotekaSajta: BibliotekaKazni, vezaSajta: VezaPitanjeKazna): string {
  const stare = new Map(bibliotekaSajta.kazne.map((k) => [k.id, k]));
  const redovi: string[] = [];
  for (const k of i.kazne) {
    const s = stare.get(k.id);
    redovi.push(`${s ? "IZMJENA" : "NOVA KAZNA"}: ${k.naslov} [${k.id}]`);
    for (const p of POLJA) {
      if (p === "id" || (s && (s[p] ?? null) === (k[p] ?? null))) continue;
      redovi.push(s ? `  ${p}: ${prikaz(s[p])} → ${prikaz(k[p])}` : `  ${p}: ${prikaz(k[p])}`);
    }
  }
  const opis = (v: PitanjeKazna | undefined) => v?.kazna_id ?? (v?.bez_kazne ? "bez kazne" : "nepregledano");
  for (const [id, v] of Object.entries(i.veze)) redovi.push(`PITANJE ${id}: ${opis(vezaSajta[id])} → ${opis(v)}`);
  return [
    "Izmjene poslate iz editora kazni. **Nisu na sajtu** dok se ne pregledaju i unesu u `data/`.",
    blok(redovi.join("\n")),
    "Podaci za unos:",
    blok(JSON.stringify(i, null, 1)),
  ].join("\n\n");
}
