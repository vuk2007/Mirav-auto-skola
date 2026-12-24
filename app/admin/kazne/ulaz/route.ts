/**
 * Ulaz u editor kazni preko tajnog linka: `/admin/kazne/ulaz?kljuc=…`.
 *
 * Ko ima link, ulazi bez lozinke. Ključ se izvodi iz `ADMIN_PASSWORD` (vidi
 * `lib/adminSesija.ts`), pa promjena lozinke poništava i sve podijeljene
 * linkove. Poslije provjere ide se na čistu adresu, da ključ ne ostane u njoj.
 */

import { NextResponse } from "next/server";
import { TRAJANJE_SESIJE_S, kljucLinkaTacan, napraviSesiju } from "@/lib/adminSesija";
import { KOLACIC_ADMIN } from "@/lib/kazne";
import { napraviOgranicenje } from "@/lib/prijava";

export const dynamic = "force-dynamic";

const promasaji = napraviOgranicenje(10, 15 * 60 * 1000);

export async function GET(request: Request) {
  if (process.env.NEXT_PUBLIC_ADMIN_ENABLED !== "true") return new NextResponse(null, { status: 404 });

  const lozinka = process.env.ADMIN_PASSWORD;
  const kljuc = new URL(request.url).searchParams.get("kljuc") ?? "";
  const ip =
    request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "nepoznata";
  const sad = Date.now();

  // Pogrešan link vodi na istu stranicu — tamo je prijava lozinkom.
  const odgovor = new NextResponse(null, {
    status: 303,
    headers: { Location: "/admin/kazne", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
  if (!lozinka || !kljucLinkaTacan(kljuc, lozinka)) {
    if (promasaji(ip, sad)) return new NextResponse("Previše pokušaja. Pokušajte ponovo za 15 minuta.", { status: 429 });
    return odgovor;
  }
  odgovor.cookies.set(KOLACIC_ADMIN, napraviSesiju(lozinka, sad, TRAJANJE_SESIJE_S), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: TRAJANJE_SESIJE_S,
  });
  return odgovor;
}
