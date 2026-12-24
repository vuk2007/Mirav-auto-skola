/**
 * Gdje stoje izmjene kazni koje važe odmah: jedan Issue u privatnom repou za
 * prijave (`GITHUB_PRIJAVE_REPO`), sa slojem izmjena kao JSON. Token za taj repo
 * već postoji i smije samo Issues, pa sajt ne dobija pravo da mijenja kod.
 *
 * Svaka izmjena ostavlja i komentar „prije → poslije" — istorija iz koje se
 * greška ili zloupotreba linka može vratiti. Samo za server.
 */

import { unstable_cache } from "next/cache";
import { procitajSloj, type SlojIzmjena } from "./kazneUzivo";
import { blok } from "./prijava";

export const OZNAKA_KESA = "kazne-uzivo";
const NASLOV = "[kazne] Stanje na sajtu";
/** GitHub ne prima duži tekst od 65.536 znakova. */
const MAX_TIJELO = 60_000;

export class SkladisteNijePodeseno extends Error {}
export class PreviseIzmjena extends Error {}

interface Zapis {
  broj: number | null;
  sloj: SlojIzmjena;
}

async function github(putanja: string, metoda = "GET", telo?: unknown): Promise<unknown> {
  const token = process.env.GITHUB_PRIJAVE_TOKEN;
  const repo = process.env.GITHUB_PRIJAVE_REPO;
  if (!token || !repo) throw new SkladisteNijePodeseno();
  const r = await fetch(`https://api.github.com/repos/${repo}/issues${putanja}`, {
    method: metoda,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "mirav-prijave",
    },
    body: telo === undefined ? undefined : JSON.stringify(telo),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error(`GitHub ${metoda} ${r.status}`);
  return r.json();
}

/** Stanje pravo sa GitHuba. Baca grešku kad čitanje ne uspije — prazno bi izbrisalo izmjene. */
export async function procitajZapis(): Promise<Zapis> {
  // Od najstarijeg, pa je mjesto ovog Issue-a stalno i kad se prijave namnože.
  for (let strana = 1; ; strana++) {
    const lista = (await github(`?state=all&sort=created&direction=asc&per_page=100&page=${strana}`)) as {
      number: number;
      title: string;
      body: string | null;
    }[];
    const nas = lista.find((i) => i.title === NASLOV);
    if (nas) {
      const t = nas.body ?? "";
      return { broj: nas.number, sloj: procitajSloj(JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1))) };
    }
    if (lista.length < 100) return { broj: null, sloj: {} };
  }
}

export async function upisiZapis(broj: number | null, sloj: SlojIzmjena, opis: string): Promise<void> {
  const body = [
    "Izmjene kazni koje važe na sajtu. **Ne brisati i ne mijenjati naslov** — sajt čita ovaj zapis.",
    "```json\n" + JSON.stringify(sloj, null, 1) + "\n```",
  ].join("\n\n");
  if (body.length > MAX_TIJELO) throw new PreviseIzmjena();
  const r = (await (broj === null
    ? github("", "POST", { title: NASLOV, body })
    : github(`/${broj}`, "PATCH", { body }))) as { number: number };
  try {
    await github(`/${r.number}/comments`, "POST", { body: blok(opis) });
  } catch (e) {
    // Izmjena je već upisana; bez komentara nedostaje samo red u istoriji.
    console.error("[kazne] istorija nije upisana", e instanceof Error ? e.message : e);
  }
}

const izKesa = unstable_cache(async () => (await procitajZapis()).sloj, ["kazne-uzivo"], {
  tags: [OZNAKA_KESA],
  revalidate: 300,
});

// Posljednje što je ovaj proces vidio — rezerva kad je keš prazan a GitHub ne radi.
let posljednji: SlojIzmjena = {};
export const zapamtiSloj = (sloj: SlojIzmjena): void => {
  posljednji = sloj;
};

/**
 * Izmjene za javne stranice; ne baca grešku. Kad istekne pet minuta, keš služi
 * staro dok se novo ne pročita, pa pad GitHuba ne vraća stare iznose. Prazan je
 * samo odmah poslije izmjene; ako baš tada GitHub ne radi, ide rezerva, a
 * sljedeći zahtjev pokušava ponovo. Zato stranice koje ovo zovu nisu statičke:
 * statička bi rezervu zapamtila.
 */
export async function izmjeneZaSajt(): Promise<SlojIzmjena> {
  if (!process.env.GITHUB_PRIJAVE_TOKEN || !process.env.GITHUB_PRIJAVE_REPO) return {};
  try {
    const sloj = await izKesa();
    zapamtiSloj(sloj);
    return sloj;
  } catch (e) {
    console.error("[kazne] izmjene nisu pročitane", e instanceof Error ? e.message : e);
    return posljednji;
  }
}
