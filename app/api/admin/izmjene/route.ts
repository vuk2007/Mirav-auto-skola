/**
 * Izmjene iz editora kazni → Issue u privatnom repou za prijave.
 *
 * Izmjena se ne objavljuje sama: link za editor može da dođe do bilo koga, a
 * polaznici iznose uče za ispit. Traži se važeća sesija editora.
 */

import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import biblioteka from "@/data/kazne.json";
import veza from "@/data/pitanje-kazna.json";
import { sesijaVazi } from "@/lib/adminSesija";
import { KOLACIC_ADMIN, type BibliotekaKazni, type VezaPitanjeKazna } from "@/lib/kazne";
import { MAX_TIJELO, brojIzmjena, procitajIzmjene, tijeloIzmjena } from "@/lib/kazneIzmjene";
import { napraviOgranicenje } from "@/lib/prijava";

export const dynamic = "force-dynamic";

const preLimita = napraviOgranicenje(10, 10 * 60 * 1000);
const FAJLOVI = "Kliknite „Preuzmi fajlove“ i pošaljite ih osobi koja održava sajt.";
const greska = (tekst: string, status: number) => NextResponse.json({ ok: false, greska: tekst }, { status });

export async function POST(request: Request) {
  if (process.env.NEXT_PUBLIC_ADMIN_ENABLED !== "true") return new NextResponse(null, { status: 404 });
  const jar = await cookies();
  if (!sesijaVazi(jar.get(KOLACIC_ADMIN)?.value, process.env.ADMIN_PASSWORD, Date.now())) {
    return greska("Prijava je istekla. Otvorite link ponovo; izmjene su sačuvane u ovom browseru.", 401);
  }

  const sirovo = await request.text();
  if (sirovo.length > 200_000) return greska(`Previše izmjena odjednom. ${FAJLOVI}`, 413);
  let telo: unknown;
  try {
    telo = JSON.parse(sirovo);
  } catch {
    return greska("Neispravan zahtjev.", 400);
  }
  const izmjene = procitajIzmjene(telo);
  if (!izmjene) return greska("Izmjene nisu ispravne ili ih nema.", 400);

  const body = tijeloIzmjena(izmjene, biblioteka as BibliotekaKazni, veza as VezaPitanjeKazna);
  if (body.length > MAX_TIJELO) return greska(`Previše izmjena odjednom. ${FAJLOVI}`, 413);

  const token = process.env.GITHUB_PRIJAVE_TOKEN;
  const repo = process.env.GITHUB_PRIJAVE_REPO;
  if (!token || !repo) return greska(`Slanje nije podešeno. ${FAJLOVI}`, 503);

  const ip = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (preLimita(ip || "nepoznata", Date.now())) return greska("Previše slanja. Pokušajte ponovo za 10 minuta.", 429);

  let status = 0;
  try {
    const r = await fetch(`https://api.github.com/repos/${repo}/issues`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "mirav-prijave",
      },
      body: JSON.stringify({ title: `[kazne] Izmjene iz editora: ${brojIzmjena(izmjene)}`, body }),
      signal: AbortSignal.timeout(8000),
    });
    if (r.ok) return NextResponse.json({ ok: true });
    status = r.status;
  } catch {
    // Mreža ili istek vremena; odgovor je ispod.
  }
  console.error("[kazne] GitHub nije primio izmjene", status);
  return greska(`Slanje nije uspjelo. ${FAJLOVI}`, 502);
}
