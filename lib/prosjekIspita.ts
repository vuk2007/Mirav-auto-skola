/**
 * Prosjek simulacija ispita — po njemu instruktor procjenjuje da li je kandidat
 * spreman za polaganje teorije.
 *
 * Računa se iz posljednjih pet, a ne iz svih: rezultati sa početka učenja bi
 * godinama vukli prosjek nadolje, a pitanje je koliko kandidat zna sada.
 */

import { EXAM_PASS_POINTS, EXAM_QUESTION_COUNT, EXAM_TOTAL_POINTS } from "./config";

export const PROSJEK_OD = 5;

/**
 * Simulacija predata sa manje od pola odgovora se ne pamti: to je odustajanje
 * ili razgledanje, a ne provjera znanja.
 */
export const NAJMANJE_ODGOVORA = EXAM_QUESTION_COUNT / 2;

export interface Simulacija {
  scored: number;
  /** ISO datum i vrijeme. */
  date: string;
}

export interface PregledSimulacija {
  /** Prosjek bodova posljednjih `od`, na jednu decimalu. */
  prosjek: number;
  polozeno: number;
  od: number;
  ukupno: number;
  /** Od najnovije. */
  posljednje: Simulacija[];
}

export const jePolozena = (bodovi: number): boolean => bodovi >= EXAM_PASS_POINTS;

/** Zapis iz skladišta; neispravni redovi se preskaču. */
export function procitajSimulacije(v: unknown): Simulacija[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((x: unknown) => {
    const { scored, date } = (x ?? {}) as Partial<Simulacija>;
    const ispravno =
      typeof scored === "number" &&
      scored >= 0 &&
      scored <= EXAM_TOTAL_POINTS &&
      typeof date === "string" &&
      !Number.isNaN(Date.parse(date));
    return ispravno ? [{ scored, date }] : [];
  });
}

/** `null` dok nema nijedne simulacije. `sve` ide redom, posljednja na kraju. */
export function pregledSimulacija(sve: readonly Simulacija[]): PregledSimulacija | null {
  const posljednje = sve.slice(-PROSJEK_OD).reverse();
  if (posljednje.length === 0) return null;
  const zbir = posljednje.reduce((z, s) => z + s.scored, 0);
  return {
    // Naniže: 67,96 ne smije da se prikaže kao 68, jer je 68 prag za prolaz.
    prosjek: Math.floor((zbir * 10) / posljednje.length) / 10,
    polozeno: posljednje.filter((s) => jePolozena(s.scored)).length,
    od: posljednje.length,
    ukupno: sve.length,
    posljednje,
  };
}
