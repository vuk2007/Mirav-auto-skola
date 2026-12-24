"use client";

import { Pencil } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import Button from "@/components/ui/Button";
import { KATEGORIJE, moziPotvrditi, type Kazna } from "@/lib/kazne";
import type { SlojIzmjena } from "@/lib/kazneUzivo";

/**
 * Uređivanje kazni na samoj stranici `/kazne`.
 *
 * Tajni link (`/admin/kazne/ulaz`) vodi na `/kazne?uredi=1`. Tek tada se pita
 * server, a on odgovara samo uz sesiju editora — bez nje je stranica ista kao za
 * polaznike. „Sačuvaj" mijenja sajt odmah i trajno (`app/api/admin/kazne`).
 *
 * Tekstovi su samo na crnogorskom, kao i u editoru: ovo je alat škole.
 */

export interface Uredjivanje {
  /** `ne`: obična stranica; `prijava`: link je istekao; `greska`: server ne odgovara; `da`: može da se mijenja. */
  stanje: "ne" | "prijava" | "greska" | "da";
  /** Izmjene koje važe, svježe sa servera; `null` dok uređivanje nije uključeno. */
  sloj: SlojIzmjena | null;
  /** Vraća tekst greške, ili `null` kad je sačuvano. `null` umjesto kazne vraća početno stanje. */
  sacuvaj: (id: string, kazna: Kazna | null) => Promise<string | null>;
  poruka: string | null;
  kopirajLink: () => Promise<void>;
}

export function useUredjivanje(): Uredjivanje {
  const [stanje, setStanje] = useState<Uredjivanje["stanje"]>("ne");
  const [sloj, setSloj] = useState<SlojIzmjena | null>(null);
  const [link, setLink] = useState("");
  const [poruka, setPoruka] = useState<string | null>(null);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("uredi") !== "1") return;
    let otkazano = false;
    void (async () => {
      const r = await fetch("/api/admin/kazne", { cache: "no-store" }).catch(() => null);
      const o = r?.ok ? ((await r.json().catch(() => null)) as { sloj: SlojIzmjena; link: string } | null) : null;
      if (otkazano) return;
      if (!o) {
        // 404 znači da je editor ugašen: stranica ostaje obična.
        if (r?.status !== 404) setStanje(r?.status === 401 ? "prijava" : "greska");
        return;
      }
      setSloj(o.sloj);
      setLink(o.link);
      setStanje("da");
    })();
    return () => {
      otkazano = true;
    };
  }, []);

  const sacuvaj = useCallback(async (id: string, kazna: Kazna | null) => {
    setPoruka(null);
    try {
      const r = await fetch("/api/admin/kazne", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, kazna }),
      });
      const o = (await r.json().catch(() => null)) as { sloj?: SlojIzmjena; greska?: string } | null;
      if (!r.ok || !o?.sloj) return o?.greska ?? "Nije sačuvano. Pokušajte ponovo.";
      setSloj(o.sloj);
      setPoruka(kazna ? "Sačuvano. Izmjena je na sajtu." : "Vraćeno na početno stanje.");
      return null;
    } catch {
      return "Nema veze sa serverom. Nije sačuvano.";
    }
  }, []);

  return {
    stanje,
    sloj,
    sacuvaj,
    poruka,
    kopirajLink: async () => {
      const cio = window.location.origin + link;
      try {
        await navigator.clipboard.writeText(cio);
        setPoruka("Link je kopiran. Ko ga ima, može da mijenja kazne na sajtu.");
      } catch {
        window.prompt("Kopirajte link:", cio);
      }
    },
  };
}

/** Traka pri dnu ekrana dok je uređivanje uključeno. */
export function TrakaUredjivanja({ u }: { u: Uredjivanje }) {
  if (u.stanje === "ne") return null;
  return (
    <div className="sticky bottom-3 z-30 rounded-xl border border-accent-line bg-surface p-4 shadow-soft">
      {u.stanje === "prijava" && (
        <p className="text-sm">
          Za izmjenu kazni otvorite ponovo link koji ste dobili, ili se{" "}
          <a href="/admin/kazne" className="font-semibold text-accent-2 underline underline-offset-4">
            prijavite lozinkom
          </a>
          .
        </p>
      )}
      {u.stanje === "greska" && (
        <p className="text-sm font-semibold text-err">Izmjena kazni trenutno ne radi. Osvježite stranicu za minut.</p>
      )}
      {u.stanje === "da" && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="status" className="min-w-0 flex-1 basis-56 text-sm">
            {u.poruka ?? "Uređivanje je uključeno. Sačuvana izmjena je odmah na sajtu."}
          </p>
          <Button variant="secondary" size="md" onClick={() => void u.kopirajLink()}>
            Kopiraj link
          </Button>
        </div>
      )}
    </div>
  );
}

export function DugmeIzmijeni({ naslov, onClick }: { naslov: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Izmijeni: ${naslov}`}
      className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-md border border-glass-line-strong px-3 text-sm font-semibold text-accent-2 transition-colors hover:border-accent-line hover:bg-glass-strong"
    >
      <Pencil aria-hidden="true" strokeWidth={1.75} className="h-4 w-4" />
      Izmijeni
    </button>
  );
}

const POLJE =
  "min-h-11 w-full rounded-md border border-glass-line-strong bg-glass px-3 py-2 text-base text-text focus:border-accent-2 focus:outline-none";

/** Prazno polje je „nema", ne nula. */
const broj = (v: string): number | null => (v.trim() === "" ? null : Number(v));

/** Forma na mjestu kazne u spisku. */
export function FormaNaMjestu({
  pocetna,
  izmijenjena,
  onSacuvaj,
  onOdustani,
}: {
  pocetna: Kazna;
  izmijenjena: boolean;
  /** Vraća tekst greške, ili `null` kad je sačuvano; `null` vraća početno stanje. */
  onSacuvaj: (k: Kazna | null) => Promise<string | null>;
  onOdustani: () => void;
}) {
  const [k, setK] = useState(pocetna);
  const postavi = <P extends keyof Kazna>(polje: P, v: Kazna[P]) => setK((s) => ({ ...s, [polje]: v }));
  const [ceka, setCeka] = useState(false);
  const [greska, setGreska] = useState<string | null>(null);
  const provjera = moziPotvrditi(k);
  const posalji = async (v: Kazna | null) => {
    setCeka(true);
    setGreska(null);
    const g = await onSacuvaj(v);
    // Kad uspije, roditelj sklanja formu.
    if (g === null) return;
    setGreska(g);
    setCeka(false);
  };
  // Fokus ide na formu, ne u polje: na telefonu bi se odmah otvorila tastatura.
  const forma = useRef<HTMLFormElement>(null);
  useEffect(() => forma.current?.focus({ preventScroll: true }), []);
  const id = (p: string) => `kazna-${pocetna.id}-${p}`;

  const tekst = (p: "naslov" | "clan" | "izvor" | "zatvor" | "zabrana_upravljanja", natpis: string, primjer = "") => (
    <div>
      <label htmlFor={id(p)} className="mb-1 block text-sm text-text-muted">
        {natpis}
      </label>
      <input id={id(p)} className={POLJE} value={k[p] ?? ""} placeholder={primjer} onChange={(e) => postavi(p, e.target.value)} />
    </div>
  );
  const broja = (p: "iznos_min" | "iznos_max" | "kazneni_poeni", natpis: string) => (
    <div>
      <label htmlFor={id(p)} className="mb-1 block text-sm text-text-muted">
        {natpis}
      </label>
      <input
        id={id(p)}
        type="number"
        inputMode="numeric"
        min={0}
        className={POLJE}
        value={k[p] ?? ""}
        onChange={(e) => postavi(p, broj(e.target.value))}
      />
    </div>
  );

  return (
    <form
      ref={forma}
      tabIndex={-1}
      aria-label={`Izmjena: ${pocetna.naslov}`}
      className="w-full space-y-3 outline-none"
      onSubmit={(e) => {
        e.preventDefault();
        if (provjera.moze && !ceka) void posalji(k);
      }}
    >
      {tekst("naslov", "Naziv")}
      <div className="grid grid-cols-2 gap-3">
        {broja("iznos_min", "Od (€)")}
        {broja("iznos_max", "Do (€)")}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {broja("kazneni_poeni", "Kazneni bodovi")}
        {tekst("zatvor", "Zatvor", "do 60 dana")}
      </div>
      {tekst("zabrana_upravljanja", "Zabrana", "zabrana upravljanja 3 mjeseca")}
      <div>
        <label htmlFor={id("objasnjenje")} className="mb-1 block text-sm text-text-muted">
          Objašnjenje
        </label>
        <textarea
          id={id("objasnjenje")}
          rows={4}
          className={POLJE}
          value={k.objasnjenje}
          onChange={(e) => postavi("objasnjenje", e.target.value)}
        />
      </div>
      <div>
        <label htmlFor={id("kategorija")} className="mb-1 block text-sm text-text-muted">
          Grupa
        </label>
        <select id={id("kategorija")} className={POLJE} value={k.kategorija} onChange={(e) => postavi("kategorija", e.target.value)}>
          {[...new Set([k.kategorija, ...KATEGORIJE])].map((c) => (
            <option key={c} className="bg-surface text-text">
              {c}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {tekst("clan", "Član zakona")}
        {tekst("izvor", "Izvor")}
      </div>
      {!provjera.moze && <p className="text-sm font-semibold text-err">Ne može da se sačuva: {provjera.razlozi.join(", ")}.</p>}
      {greska && (
        <p role="alert" className="text-sm font-semibold text-err">
          {greska}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="md" arrow={false} disabled={!provjera.moze || ceka}>
          {ceka ? "Čuvanje…" : "Sačuvaj"}
        </Button>
        <Button variant="secondary" size="md" onClick={onOdustani} disabled={ceka}>
          Odustani
        </Button>
        {izmijenjena && (
          <Button variant="ghost" onClick={() => void posalji(null)} disabled={ceka}>
            Vrati početno stanje
          </Button>
        )}
      </div>
    </form>
  );
}
