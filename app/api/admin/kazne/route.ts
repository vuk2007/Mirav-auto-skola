/**
 * Izmjena kazni sa stranice `/kazne`. Traži važeću sesiju editora (lozinka ili
 * tajni link). Sačuvano važi na sajtu odmah i ostaje poslije novog objavljivanja
 * (vidi `lib/kazneSkladiste.ts`).
 */

import { revalidateTag } from "next/cache";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import biblioteka from "@/data/kazne.json";
import { kljucLinka, sesijaVazi } from "@/lib/adminSesija";
import { KOLACIC_ADMIN, type BibliotekaKazni } from "@/lib/kazne";
import {
  OZNAKA_KESA,
  PreviseIzmjena,
  SkladisteNijePodeseno,
  procitajZapis,
  upisiZapis,
  zapamtiSloj,
} from "@/lib/kazneSkladiste";
import { napraviIzmjenu, opisIzmjene, primijeniIzmjenu } from "@/lib/kazneUzivo";
import { napraviOgranicenje } from "@/lib/prijava";

export const dynamic = "force-dynamic";

const OSNOVA = new Map((biblioteka as BibliotekaKazni).kazne.map((k) => [k.id, k]));
const preLimita = napraviOgranicenje(100, 10 * 60 * 1000);
const greska = (tekst: string, status: number) =>
  NextResponse.json({ greska: tekst }, { status, headers: { "Cache-Control": "no-store" } });

const UKLJUCEN = () => process.env.NEXT_PUBLIC_ADMIN_ENABLED === "true";

async function prijavljen(): Promise<boolean> {
  const jar = await cookies();
  return sesijaVazi(jar.get(KOLACIC_ADMIN)?.value, process.env.ADMIN_PASSWORD, Date.now());
}

function odGreske(e: unknown) {
  if (e instanceof SkladisteNijePodeseno) return greska("Čuvanje nije podešeno na serveru.", 503);
  if (e instanceof PreviseIzmjena) return greska("Previše izmjena. Javite osobi koja održava sajt.", 413);
  console.error("[kazne]", e instanceof Error ? e.message : e);
  return greska("Nije sačuvano. Pokušajte ponovo za minut.", 502);
}

/** Izmjene koje trenutno važe, mimo keša, i tajni link. */
export async function GET() {
  if (!UKLJUCEN()) return new NextResponse(null, { status: 404 });
  if (!(await prijavljen())) return greska("Niste prijavljeni.", 401);
  try {
    const { sloj } = await procitajZapis();
    return NextResponse.json(
      { sloj, link: `/admin/kazne/ulaz?kljuc=${kljucLinka(process.env.ADMIN_PASSWORD!)}` },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return odGreske(e);
  }
}

// Dvije izmjene u isto vrijeme bi pročitale isto stanje, pa bi druga izbrisala prvu.
let red: Promise<unknown> = Promise.resolve();

/** `{ id, kazna }` čuva izmjenu; `{ id, kazna: null }` vraća kaznu na osnovu. */
export async function PUT(request: Request) {
  if (!UKLJUCEN()) return new NextResponse(null, { status: 404 });
  if (!(await prijavljen())) return greska("Prijava je istekla. Otvorite link ponovo.", 401);

  const sirovo = await request.text();
  let telo: { id?: unknown; kazna?: unknown } | null = null;
  try {
    if (sirovo.length <= 20_000) telo = JSON.parse(sirovo);
  } catch {
    /* odgovor je ispod */
  }
  const osnova = typeof telo?.id === "string" ? OSNOVA.get(telo.id) : undefined;
  if (!telo || !osnova || telo.kazna === undefined) return greska("Neispravan zahtjev.", 400);

  const dan = new Date().toISOString().slice(0, 10);
  const r = telo.kazna === null ? { izmjena: null } : napraviIzmjenu(osnova, telo.kazna, dan);
  if ("greska" in r) return greska(r.greska, 400);

  const ip = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (preLimita(ip || "nepoznata", Date.now())) return greska("Previše izmjena. Pokušajte ponovo za 10 minuta.", 429);

  const posao = red.then(async () => {
    const { broj, sloj } = await procitajZapis();
    const novi = { ...sloj };
    if (r.izmjena) novi[osnova.id] = r.izmjena;
    else delete novi[osnova.id];
    if (JSON.stringify(novi) !== JSON.stringify(sloj)) {
      const opis = opisIzmjene(primijeniIzmjenu(osnova, sloj[osnova.id]), primijeniIzmjenu(osnova, r.izmjena ?? undefined));
      await upisiZapis(broj, novi, opis);
    }
    return novi;
  });
  red = posao.catch(() => undefined);
  try {
    const sloj = await posao;
    revalidateTag(OZNAKA_KESA);
    zapamtiSloj(sloj);
    return NextResponse.json({ sloj }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return odGreske(e);
  }
}
