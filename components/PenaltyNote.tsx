/**
 * „Kazna za ovaj prekršaj" — uz pitanje i uz prekršaj u igri.
 *
 * Podaci dolaze iz `data/kazne.json` i `data/pitanje-kazna.json`, koje popunjava
 * instruktorka kroz `/admin/kazne`. Prikazuje se **samo** kazna sa statusom
 * `potvrdjeno`; nepotvrđena ne postoji za kandidata.
 *
 * Ovaj fajl se učitava dinamički (vidi `PenaltyLoader.tsx`), pa dok je prikaz
 * kazni isključen podaci ne putuju korisniku uopšte. Zato i ulaz za igru stoji
 * ovdje, a ne u zasebnom fajlu: sve što dodiruje biblioteku kazni mora ostati u
 * istom, dinamički učitanom komadu.
 *
 * JEZIK: `naslov` i `objasnjenje` postoje samo na crnogorskom — instruktorka ih
 * piše jednom, a shema nema polja za prevode. U ostalim jezicima UI-ja tekst
 * kazne ostaje crnogorski, uz kratku napomenu da je tako.
 */

"use client";

import { ChevronDown, Scale } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import biblioteka from "@/data/javno/kazne.json";
import vezaPodaci from "@/data/javno/pitanje-kazna.json";
import type { Dict, Lang } from "@/lib/i18n";
import { sankcijeKazne, type BibliotekaKazni, type Kazna } from "@/lib/kazne";
import { primijeniIzmjene, procitajSloj } from "@/lib/kazneUzivo";

// `data/javno/` sadrži SAMO potvrđene kazne — pravi ga
// `scripts/gen-kazne-javne.mjs` prije svakog builda. Uvoz punog `data/kazne.json`
// bi u bundle unio i nepotvrđene, koje kandidat ne smije ni da primi.
const BIBLIOTEKA = biblioteka as BibliotekaKazni;
const VEZA = vezaPodaci as Record<string, string>;

let POTVRDJENE = new Map(BIBLIOTEKA.kazne.map((k) => [k.id, k]));

// Izmjene sa stranice `/kazne` važe odmah, a ovaj komad koda je iz builda. Zato se
// jednom po učitavanju traže sa servera; bez mreže ostaju iznosi iz builda.
const slusaoci = new Set<() => void>();
let trazeno = false;

function pretplata(f: () => void): () => void {
  slusaoci.add(f);
  if (!trazeno) {
    trazeno = true;
    fetch("/api/kazne")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((o) => {
        POTVRDJENE = new Map(primijeniIzmjene(BIBLIOTEKA.kazne, procitajSloj(o)).map((k) => [k.id, k]));
        slusaoci.forEach((s) => s());
      })
      .catch(() => {
        trazeno = false;
      });
  }
  return () => slusaoci.delete(f);
}

/** Ponovo iscrtava kaznu kad stignu izmjene. */
const useIzmjene = () => useSyncExternalStore(pretplata, () => POTVRDJENE, () => POTVRDJENE);

/**
 * Kazna za pitanje, ili `null`.
 *
 * `null` je odgovor u tri različita slučaja, i to je namjerno isto: pitanje nije
 * pregledano, instruktorka je rekla da nema prekršaja, ili je kazna još
 * nepotvrđena. Kandidatu u sva tri slučaja ne treba prikazati ništa.
 */
export function kaznaZaPitanje(questionId: number): Kazna | null {
  const id = VEZA[String(questionId)];
  return id ? (POTVRDJENE.get(id) ?? null) : null;
}

/** Kazna po id-u iz biblioteke — tako je traži igra, preko `Violation.penaltyRef`. */
export function kaznaPoId(id: string): Kazna | null {
  return POTVRDJENE.get(id) ?? null;
}

/** Ima li uopšte ijedne potvrđene kazne — koristi ga spisak kazni. */
export function imaPotvrdjenih(): boolean {
  return POTVRDJENE.size > 0;
}

/** Prikaz jedne kazne. Jedan izgled za kviz i za igru — namjerno. */
function KaznaKartica({
  kazna,
  t,
  lang,
  compact,
}: {
  kazna: Kazna;
  t: Dict;
  lang: Lang;
  compact: boolean;
}) {
  const [otvoreno, setOtvoreno] = useState(!compact);

  const sankcije = sankcijeKazne(kazna);

  return (
    // Razdjelnik, a ne kartica u kartici: kazna uvijek stoji unutar panela
    // pitanja ili prekršaja.
    <aside className="mt-5 border-t border-glass-line pt-2">
      <button
        type="button"
        onClick={() => setOtvoreno((x) => !x)}
        aria-expanded={otvoreno}
        className="flex min-h-11 w-full items-center gap-3 text-left"
      >
        <Scale aria-hidden="true" strokeWidth={1.5} className="h-5 w-5 flex-none text-accent-2" />
        {/* Iznos ispod naslova, a ne pored: „500–1.000 € ili zatvor do 60 dana" ne
            staje u isti red na telefonu. Kad je otvoreno, isti iznos već stoji niže. */}
        <span className="min-w-0 flex-1 py-1">
          <span className="block font-display text-[0.6875rem] font-semibold tracking-[var(--tracking-caps)] text-accent-2 uppercase">
            {t.penaltyTitle}
          </span>
          {!otvoreno && <span className="tabular block font-display text-sm font-bold">{sankcije[0]}</span>}
        </span>
        <ChevronDown
          aria-hidden="true"
          strokeWidth={1.5}
          className={`h-4 w-4 flex-none text-text-muted transition-transform duration-200 ease-[var(--ease-izlaz)] ${otvoreno ? "rotate-180" : ""}`}
        />
      </button>

      {otvoreno && (
        <div className="pt-2 pb-1 pl-8">
          <p className="font-semibold">{kazna.naslov}</p>

          <p className="tabular mt-1 font-display text-xl font-bold">{sankcije[0]}</p>
          {sankcije.length > 1 && (
            <p className="mt-0.5 text-sm font-semibold text-text-muted">{sankcije.slice(1).join(" · ")}</p>
          )}

          {kazna.objasnjenje && <p className="mt-2 text-sm leading-relaxed">{kazna.objasnjenje}</p>}

          <p className="mt-3 text-xs text-text-muted">
            {kazna.clan}
            {kazna.izvor && ` · ${kazna.izvor}`}
          </p>
          <p className="mt-1 text-xs text-text-muted">{t.penaltyNote}</p>

          {lang !== "me" && <p className="mt-1 text-xs text-text-muted">{t.penaltyLanguageNote}</p>}
        </div>
      )}
    </aside>
  );
}

export function PenaltyForQuestion({
  questionId,
  t,
  lang,
  compact = false,
}: {
  questionId: number;
  t: Dict;
  lang: Lang;
  compact?: boolean;
}) {
  useIzmjene();
  const kazna = kaznaZaPitanje(questionId);
  if (!kazna) return null;
  return <KaznaKartica kazna={kazna} t={t} lang={lang} compact={compact} />;
}

/**
 * Kazna za prekršaj u igri („Prođi raskrsnicu").
 *
 * Igra ne zna ništa o biblioteci kazni — nosi samo `penaltyRef`, slug iz
 * `data/kazne.json`. Dok instruktorka tu kaznu ne potvrdi, kartica se ne
 * prikazuje, a prekršaj se i dalje objašnjava pravilom.
 */
export function PenaltyForRef({
  penaltyRef,
  t,
  lang,
  compact = true,
}: {
  penaltyRef: string | null;
  t: Dict;
  lang: Lang;
  compact?: boolean;
}) {
  useIzmjene();
  const kazna = penaltyRef ? kaznaPoId(penaltyRef) : null;
  if (!kazna) return null;
  return <KaznaKartica kazna={kazna} t={t} lang={lang} compact={compact} />;
}

/**
 * Kazna u jednom redu — za karticu prekršaja u gradu, koja stoji preko mape
 * nekoliko sekundi, pa se u njoj ništa ne otvara: iznos, bodovi i zabrana.
 */
export function PenaltyLine({ penaltyRef, t }: { penaltyRef: string | null; t: Dict }) {
  useIzmjene();
  const kazna = penaltyRef ? kaznaPoId(penaltyRef) : null;
  if (!kazna) return null;
  const [glavna, ...ostale] = sankcijeKazne(kazna);
  return (
    <p className="mt-2 flex items-start gap-1.5 border-t border-glass-line pt-2">
      <Scale aria-hidden="true" strokeWidth={1.75} className="mt-px h-3.5 w-3.5 flex-none text-accent-2" />
      <span>
        <span className="sr-only">{t.penaltyTitle}: </span>
        <span className="tabular font-display text-sm leading-none font-bold">{glavna}</span>
        {ostale.length > 0 && <span className="text-text-muted"> · {ostale.join(" · ")}</span>}
      </span>
    </p>
  );
}

/**
 * Link ka spisku kazni. Stoji u ovom modulu, a ne u navigaciji, iz istog
 * razloga kao i sve ostalo ovdje: da se podaci o kaznama ne povlače dok je
 * prikaz isključen. Link izostaje i kad nema nijedne potvrđene kazne — vodio
 * bi na stranicu koja je tada 404.
 *
 * `noviTab` je za ugrađenu verziju: /kazne se ne smije otvoriti u okviru na
 * mirav.me (`X-Frame-Options`), pa bi tu ostala prazna površina.
 */
export function LinkKazne({ t, noviTab = false }: { t: Dict; noviTab?: boolean }) {
  if (!imaPotvrdjenih()) return null;
  return (
    <a
      href="/kazne"
      target={noviTab ? "_blank" : undefined}
      rel={noviTab ? "noopener" : undefined}
      className="inline-flex min-h-11 items-center font-display text-[0.6875rem] font-semibold tracking-[var(--tracking-caps)] text-text-muted uppercase transition-colors hover:text-text"
    >
      {t.penaltyListTitle}
    </a>
  );
}
