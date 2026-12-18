import fs from "node:fs";
import path from "node:path";
import AppProvider from "@/components/AppProvider";
import BrandHeader from "@/components/BrandHeader";
import Quiz from "@/components/Quiz";
import SiteFooter from "@/components/SiteFooter";
import type { ChoiceQuestion, Question } from "@/lib/types";

/** Kružni tok: čitljiva slika i kratki odgovori. */
const PROBNO_PITANJE = 173;

/**
 * Čita se iz same baze pri buildu, da se tekst i odgovor ne prepisuju na dva
 * mjesta. Ako pitanja nema ili nije sa ponuđenim odgovorima, kartica izostaje.
 */
function probnoPitanje(): ChoiceQuestion | undefined {
  const baza = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), "public", "questions.json"), "utf8"),
  ) as Question[];
  const q = baza.find((x) => x.id === PROBNO_PITANJE);
  return q && q.type !== "ordering" ? q : undefined;
}

export default function HomePage() {
  return (
    // Jezik i „nazad na početak" obuhvataju zaglavlje, kviz i footer.
    <AppProvider>
      <BrandHeader />

      {/*
        Početna koristi punu širinu (podijeljen hero na desktopu); ostali
        ekrani se u Quiz-u sami suze na kolonu za čitanje (max-w-3xl).
      */}
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
        <Quiz primjer={probnoPitanje()} />
      </main>

      <SiteFooter />
    </AppProvider>
  );
}
