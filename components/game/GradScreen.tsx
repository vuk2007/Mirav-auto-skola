"use client";

import { Volume2, VolumeX } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { PenaltyLine } from "@/components/PenaltyLoader";
import { PENALTIES_ENABLED } from "@/lib/config";
import {
  CAR_LENGTH,
  CAR_WIDTH,
  DT,
  GRAD_BRZINA_PODRAZUMIJEVANA,
  GRAD_SAT_PRECICE,
  GRAD_HITNO_RITAM,
  GRAD_HITNO_RITAM_NIZAK,
  GRAD_IZVUKAO_SE,
  GRAD_ISPIT_NIVO,
  GRAD_MINI_RUTA,
  GRAD_RADNJE_KADAR,
  GRAD_SAT_TRAJE,
  GRAD_NPC_GUSTINA_NIVO,
  GRAD_START,
  GRAD_SUDAR_PONOVO,
  GRAD_NIVO,
  GRAD_POLA_KADRA,
  GRAD_ZAGLAVLJEN,
  GRAD_ZUM,
  HUD_HZ,
  KAMERA_NAPRIJED,
  KAMERA_NAPRIJED_BRZINA,
  type Level,
} from "@/lib/game/sim/config";
import type { Point } from "@/lib/game/sim/types";
import { najblizaIvica } from "@/lib/game/grad/mreza";
import { ucitajOverlay } from "@/lib/game/grad/ucitajOverlay";
import type { Zona } from "@/lib/game/grad/overlay";
import { procitaj } from "@/lib/game/grad/paket";
import { ulicaNa } from "@/lib/game/grad/povrsina";
import { noviSudija, sudi, type GradskiPrekrsaj } from "@/lib/game/grad/sudija";
import { svijetGrada } from "@/lib/game/grad/svijet";
import {
  autobusiUPolasku,
  hitnaZaSudiju,
  igracCekaSaobracaj,
  IGRAC,
  korakSaobracaja,
  noviSaobracaj,
  oduzetoPrvenstvo,
  parkirani,
  tijeloNpc,
  type Tijelo,
} from "@/lib/game/grad/saobracaj";
import { linijeAutobusa, type SiroveLinije } from "@/lib/game/grad/autobusi";
import { korakPjesaka, noviPjesaci, tijelaPjesaka, udaraPjesaka } from "@/lib/game/grad/pjesaci";
import { svjetloPjesaka } from "@/lib/game/grad/trotoari";
import type { Manevar } from "@/lib/game/grad/mreza";
import { polygonsOverlap, rectCorners } from "@/lib/game/sim/geometry";
import { kaznaPrekrsaja } from "@/lib/game/ui/gradKazne";
import { naslovPrekrsaja, praviloPrekrsaja } from "@/lib/game/ui/gradPrekrsaji";
import { createSound } from "@/lib/game/ui/sound";
import { korakSlobodno, pozaSlobodno, slobodnoNaIvici, type SlobodnoVozilo } from "@/lib/game/grad/slobodno";
import type { BojeDekora } from "@/lib/game/grad/dekor";
import type { Palete } from "@/lib/game/grad/zgrade";
import type { BojeOsvjetljenja, GradKadar, GradRenderer } from "@/lib/game/ui/gradRenderer";
import { pjesaciSata, saobracajSata, satIgre, satTekst } from "@/lib/game/grad/dan";
import { otvorena, radnjeGrada } from "@/lib/game/grad/radnje";
import { haptika } from "@/lib/game/ui/haptika";
import { zmigavacSvijetli } from "@/lib/game/ui/zmigavac";
import { dprUredjaja } from "@/lib/game/ui/renderer";
import { odredistaGrada, type Odrediste } from "@/lib/game/grad/odredista";
import { korakNavigacije, novaNavigacija, rutaDo, sljedeciManevar, type ManevarRute, type Navigacija } from "@/lib/game/grad/navigacija";
import { uliceOko } from "@/lib/game/grad/miniMapa";
import { dodajDanu, korakStatistike, novaStatistika, procitajDan, type DanVoznje } from "@/lib/game/grad/statistika";
import { ispitneRute, mjestoSidra, predjeneTacke, rutaIspita, rutaIspitaOd, zapisnikIspita } from "@/lib/game/grad/ispit";
import { zadaciGrada, type Zadatak } from "@/lib/game/grad/overlay";
import { najbolji, nasumicanCilj, ocjenaOdDo, tezina as tezinaOdDo, zapisiNajbolji, type Tezina } from "@/lib/game/grad/odDo";
import Brzinomjer from "./Brzinomjer";
import IzborCilja from "./grad/IzborCilja";
import { IzborIspita, ZapisnikIspitaKartica, type RezultatIspita } from "./grad/Ispit";
import { minSek, OdDoIzbor, OdDoRezultat, type RezultatOdDo } from "./grad/OdDo";
import MiniMapaGrada, { MINI_POLUPRECNIK, type MrljaUlica } from "./grad/MiniMapaGrada";
import Putokaz from "./grad/Putokaz";
import DriveControls from "./DriveControls";
import IgraOkvir from "./IgraOkvir";
import { useVolan } from "./useVolan";

/** Grad koji se vozi — za sada samo Podgorica (faza 6, stavka 3). */
const GRAD = "podgorica";

/**
 * Koliko brzo kamera sustiže smjer auta [s]. Kamera koja prati auto tačno
 * vrti cijeli grad sa svakim pokretom volana; ovako se okreće mekše.
 */
const KAMERA_SMIRENJE = 0.25;

type Faza = "ucitavam" | "voznja" | "greska" | "bezWebgl";

interface Hud {
  kmh: number;
  ulica: string;
  rikverc: boolean;
  /** Auto ne može dalje (ivičnjak, drugo vozilo) — kaže se kako se izvući. */
  zaglavljen: boolean;
  /** Sat igre (stavka 8d), npr. „08:15". */
  sat: string;
  fps: number | null;
  /** Samo `?debug=1`: broj drugih vozila i prosječan korak simulacije [ms] (mjerilo, stavka 7d). */
  vozila: number | null;
  /** Samo `?debug=1`: parkiranih uz ivičnjak (stavka 7e). */
  parkirano: number | null;
  /** Samo `?debug=1`: pješaka (stavka 8). */
  pjesaka: number | null;
  korakMs: number | null;
  /** Navigacija do cilja (stavka 9): sljedeći manevar, koliko do njega i do cilja. */
  nav: { manevar: ManevarRute | null; za: number; doCilja: number; cilj: string } | null;
  /** Mini mapa: auto, ostatak rute i cilj. */
  mini: { auto: { x: number; y: number; ugao: number }; ruta: Point[] | null; cilj: Point | null };
  /** Uzastopni minuti vožnje bez prekršaja (statistika slobodne vožnje). */
  cisto: number;
  /** Vožnja od–do u toku: koliko traje [s]. */
  odDo: number | null;
  /** Ispit u toku: pređenih obaveznih tačaka, koliko ih je, i koliko traje [s]. */
  ispit: { tacka: number; od: number; sekundi: number } | null;
}

/** Ostatak rute za mini mapu: od auta, najviše `GRAD_MINI_RUTA` metara. */
function ostatakRute(nav: Navigacija): Point[] {
  const { tacke, cum } = nav.ruta;
  const out: Point[] = [];
  for (let k = 0; k < tacke.length; k++) {
    if (cum[k]! < nav.s) continue;
    if (cum[k]! > nav.s + GRAD_MINI_RUTA) break;
    out.push(tacke[k]!);
  }
  return out;
}

/** Trzaj telefona pri udaru u ivičnjak [ms] — samo kad udar počne, ne dok struže. */
const UDAR_HAPTIKA = 30;
/** Trzaj telefona pri prekršaju [ms]. */
const PREKRSAJ_HAPTIKA = 80;
/** Koliko dugo se poruka navigacije vidi preko mape [ms]. */
const PORUKA_MS = 6000;
/** Kartica prekršaja stoji duže: naslov, pravilo i kazna treba da se pročitaju [ms]. */
const KARTICA_MS = 9000;

/**
 * Virtuelna vožnja kroz Podgoricu, u razmjeri 1:1 — faza 6.
 *
 * Grad sa drugim vozilima, pješacima, semaforima i sudijom; može se voziti
 * slobodno, do cilja, od–do ili ispitna ruta. Vozi se istim volanom
 * i gasom kao Ruta, ali slobodno (stavka 3c): volan okreće točkove i skreće se
 * gdje igrač skrene; kočnica držana u mjestu ubacuje rikverc.
 */
export default function GradScreen({ onExit }: { onExit: () => void }) {
  const { t } = useApp();
  // Petlja čita tekstove kroz ref — jezik se može promijeniti usred vožnje.
  const tRef = useRef(t);
  tRef.current = t;
  // Žmigavac pali igrač (Q/E i dugmad) — sudija ga traži pri skretanju (5e).
  const volan = useVolan(true, { pokazivacRukom: true });
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [faza, setFaza] = useState<Faza>("ucitavam");
  const [hud, setHud] = useState<Hud>({
    kmh: 0,
    ulica: "",
    rikverc: false,
    zaglavljen: false,
    sat: "",
    fps: null,
    vozila: null,
    parkirano: null,
    pjesaka: null,
    korakMs: null,
    nav: null,
    mini: { auto: { x: 0, y: 0, ugao: 0 }, ruta: null, cilj: null },
    cisto: 0,
    odDo: null,
    ispit: null,
  });
  // Zadaci (stavka 9): odredišta grada, cilj vožnje i poruke navigacije.
  const [odredista, setOdredista] = useState<Odrediste[]>([]);
  const [izborCilja, setIzborCilja] = useState(false);
  const [cilj, setCilj] = useState<Odrediste | null>(null);
  /**
   * Novi cilj iz menija — petlja ga preuzme u sljedećem kadru (`null` — bez
   * cilja). Sa `odDo` počinje vožnja od–do te težine; `nasumicno` — cilj bira
   * petlja, po mjestu auta.
   */
  const zahtjevCiljaRef = useRef<{ o: Odrediste | null; odDo?: Tezina; nasumicno?: boolean } | null>(null);
  // Vožnja od–do (stavka 9): težina vožnje u toku, izbor težine, izbor cilja
  // za nju, i rezultat na cilju (dok se vidi, simulacija stoji).
  const [odDo, setOdDo] = useState<Tezina | null>(null);
  const [odDoIzbor, setOdDoIzbor] = useState(false);
  const [ciljZaOdDo, setCiljZaOdDo] = useState<Tezina | null>(null);
  const [rezultat, setRezultat] = useState<RezultatOdDo | null>(null);
  const zadnjaTezinaRef = useRef<Tezina>("srednje");
  const pauzaRef = useRef(false);
  // Dok je otvoren meni ili neki izbor preko platna, vožnja stoji: igrač tada
  // ne vidi put i ne drži volan.
  const [meniOtvoren, setMeniOtvoren] = useState(false);
  const izborPauzaRef = useRef(false);
  // Zvuk: motor, sudar i klik pokazivača. `AudioContext` se otvara tek na prvi ton.
  const [muted, setMuted] = useState(false);
  const zvuk = useMemo(() => createSound(), []);
  useEffect(() => zvuk.setMuted(muted), [zvuk, muted]);
  useEffect(() => () => zvuk.close(), [zvuk]);
  // Sa sakrivenim tabom petlja stoji, pa bi motor ostao da bruji na zadnjem tonu.
  useEffect(() => {
    const sakriven = () => {
      if (document.hidden) zvuk.engineOff();
    };
    document.addEventListener("visibilitychange", sakriven);
    return () => document.removeEventListener("visibilitychange", sakriven);
  }, [zvuk]);
  // Ispitna ruta (stavka 9c): rute iz editora i dužina svake, ispit u toku
  // (petlja ga preuzme pri novom pokušaju — start je na mjestu iz editora) i
  // zapisnik na cilju.
  const [ispitne, setIspitne] = useState<Zadatak[]>([]);
  const [duzineIspita, setDuzineIspita] = useState<Record<string, number | null>>({});
  const [izborIspita, setIzborIspita] = useState(false);
  izborPauzaRef.current = meniOtvoren || izborCilja || odDoIzbor || izborIspita;
  const [ispit, setIspit] = useState<Zadatak | null>(null);
  const ispitRef = useRef<Zadatak | null>(null);
  const [zapisnik, setZapisnik] = useState<RezultatIspita | null>(null);
  const [poruka, setPoruka] = useState<string | null>(null);
  const [ulice, setUlice] = useState<MrljaUlica | null>(null);
  const [dan, setDan] = useState<DanVoznje>({ km: 0, cisteMinute: 0, prekrsaja: 0 });
  const [ogranicenje, setOgranicenje] = useState<number | null>(null);
  // Sudija (stavka 5d): prekršaji ove vožnje, zadnji se kratko prikaže.
  const [prekrsaji, setPrekrsaji] = useState<GradskiPrekrsaj[]>([]);
  const [kartica, setKartica] = useState<GradskiPrekrsaj | null>(null);
  // Udaren pješak (stavka 8): vožnja je gotova — posebna kartica, pa ponovo.
  const [udaren, setUdaren] = useState<GradskiPrekrsaj | null>(null);
  const [pokusaj, setPokusaj] = useState(0);
  const [nivo, setNivo] = useState<Level>(GRAD_NIVO);
  const nivoRef = useRef<Level>(GRAD_NIVO);
  /** Vrijeme simulacije — po njemu trepću i lampica pored volana i žmigavac na autu. */
  const simTRef = useRef(0);
  nivoRef.current = nivo;
  const inputRef = volan.inputRef;
  // Udaljavanje kadra — da se grad može pregledati, ne samo voziti. Ide kroz
  // `ref`, jer ga petlja čita svakog kadra.
  const [zum, setZum] = useState(0);
  const zumRef = useRef(0);
  zumRef.current = zum;
  // Vrijeme (stavka 4d): kiša mijenja i kočenje. Doba dana teče samo
  // (stavka 8d, 24 min = 24 h): sat igre je početni sat + vrijeme simulacije;
  // dugmad samo pomjere sat (`GRAD_SAT_PRECICE`).
  const [kisa, setKisa] = useState(false);
  const uslovRef = useRef({ kisa });
  uslovRef.current = { kisa };
  // Početni sat [h]: lokalno vrijeme uređaja, ili `?debug=1&sat=8` (mjerilo, QA).
  const pocetakSataRef = useRef<number | null>(null);
  const sat = () => satIgre(pocetakSataRef.current ?? 12, simTRef.current);
  /** Upis statistike u današnji zbir — i pri izlasku sa ekrana. */
  const upisiDanRef = useRef<(() => void) | null>(null);
  const izaberiCilj = (o: Odrediste | null, tez?: Tezina) => {
    setCilj(o);
    setIzborCilja(false);
    setCiljZaOdDo(null);
    setOdDo(o && tez ? tez : null);
    zahtjevCiljaRef.current = { o, odDo: tez };
  };
  /** Ispit: nova vožnja sa starta rute (čist sudija), nivo ispita. */
  const pocniIspit = (z: Zadatak) => {
    ispitRef.current = z;
    setIspit(z);
    setIzborIspita(false);
    setZapisnik(null);
    setCilj(null);
    setOdDo(null);
    setNivo(GRAD_ISPIT_NIVO);
    setKartica(null);
    setPrekrsaji([]);
    setFaza("ucitavam");
    setPokusaj((x) => x + 1);
  };
  const prekiniIspit = () => {
    ispitRef.current = null;
    setIspit(null);
    zahtjevCiljaRef.current = { o: null };
  };
  /** Vožnja od–do: težina postavlja nivo saobraćaja i sudije; cilj nasumičan ili izabran. */
  const pocniOdDo = (tez: Tezina, o: Odrediste | null) => {
    zadnjaTezinaRef.current = tez;
    setOdDoIzbor(false);
    setNivo(tezinaOdDo(tez).nivo);
    if (o) izaberiCilj(o, tez);
    else {
      setCilj(null);
      setIzborCilja(false);
      setCiljZaOdDo(null);
      setOdDo(tez);
      zahtjevCiljaRef.current = { o: null, odDo: tez, nasumicno: true };
    }
  };
  const pomjeriSat = (h: number) => {
    pocetakSataRef.current = h - simTRef.current / GRAD_SAT_TRAJE;
  };

  useEffect(() => {
    if (!poruka) return;
    const id = window.setTimeout(() => setPoruka(null), PORUKA_MS);
    return () => window.clearTimeout(id);
  }, [poruka]);

  useEffect(() => {
    if (!kartica) return;
    const id = window.setTimeout(() => setKartica(null), KARTICA_MS);
    return () => window.clearTimeout(id);
  }, [kartica]);

  useEffect(() => {
    let otkazano = false;
    let renderer: GradRenderer | null = null;
    let raf = 0;
    let observer: ResizeObserver | null = null;
    const debug = new URLSearchParams(window.location.search).get("debug") === "1";

    const pokreni = async () => {
      const json = async <T,>(url: string): Promise<T> => {
        const r = await fetch(url);
        if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
        return (await r.json()) as T;
      };
      // Izgled zgrada je podatak: palete i zone (sa paletom po zoni).
      const [spisak, palete, zone, overlay, linije] = await Promise.all([
        json<Record<string, { fajl: string }>>("/data/grad/gradovi.json"),
        json<Palete & { dekor: BojeDekora; osvjetljenje: BojeOsvjetljenja }>("/data/grad/palete.json"),
        json<{ zone: Zona[] }>(`/data/grad/cityZones/${GRAD}.json`),
        ucitajOverlay(GRAD),
        // Autobuske linije (stavka 8c); bez njih autobusi idu bulevarima.
        json<SiroveLinije>(`/data/grad/linije/${GRAD}.json`).catch(() => null),
      ]);
      const fajl = spisak[GRAD]?.fajl;
      if (!fajl) throw new Error(`nema paketa za ${GRAD}`);
      const odgovor = await fetch(`/data/grad/${fajl}`);
      if (!odgovor.ok) throw new Error(`paket grada: HTTP ${odgovor.status}`);
      // OSM paket, pa ručne izmjene iz editora (stavka 6) — jedan model po
      // kojem se crta i sudi (stavka 5).
      const svijet = svijetGrada(procitaj(await odgovor.arrayBuffer()), overlay, zone.zone);
      const { paket, mreza, povrsina, raskrsnice, crtez, zaSudiju } = svijet;
      const sudija = noviSudija(nivoRef.current);
      // Odredišta (stavka 9): javni objekti iz OSM-a, za cilj vožnje.
      const svaOdredista = odredistaGrada(svijet);
      setOdredista(svaOdredista);
      const rute = overlay ? ispitneRute(zadaciGrada(overlay)) : [];
      setIspitne(rute);
      setDuzineIspita(Object.fromEntries(rute.map((z) => [z.id, rutaIspita(svijet, z)?.duzina ?? null])));
      setDan(procitajDan());
      let prijavljeno = 0;
      const parametarSata = debug ? Number(new URLSearchParams(window.location.search).get("sat") ?? NaN) : NaN;
      if (pocetakSataRef.current === null) {
        const d = new Date();
        pocetakSataRef.current = Number.isFinite(parametarSata) ? parametarSata : d.getHours() + d.getMinutes() / 60;
      } else {
        // Nova vožnja (poslije udara): dan teče dalje, ne vraća se na početak.
        pocetakSataRef.current = sat();
      }
      simTRef.current = 0;
      // Drugi učesnici (stavka 7): vozila sa ciljem oko igrača — po nivou i
      // satu (gužva ujutru i popodne, noću rijetko; stavka 8d).
      // Mjerilo: `?debug=1&gustina=3` — gustina van zona (0–3), npr. 40 vozila,
      // i tada bez obzira na doba dana (mjeri se puni grad u svako doba).
      const gustinaParam = debug ? Number(new URLSearchParams(window.location.search).get("gustina") ?? NaN) : NaN;
      const gustina = () => GRAD_NPC_GUSTINA_NIVO[nivoRef.current] * (Number.isFinite(gustinaParam) ? 1 : saobracajSata(sat()));
      const saobracaj = noviSaobracaj(svijet, 1, gustina());
      if (Number.isFinite(gustinaParam)) saobracaj.gustinaVanZona = gustinaParam;
      // Pješaci (stavka 8): po gustini zone × doba dana. Mjerilo:
      // `?debug=1&pjesaci=3` — gustina pješaka van zona (0–3), npr. 60, u svako doba.
      const pjesaciParam = debug ? Number(new URLSearchParams(window.location.search).get("pjesaci") ?? NaN) : NaN;
      const gustinaPjesaka = () => (Number.isFinite(pjesaciParam) ? 1 : pjesaciSata(sat()));
      const pjesaci = noviPjesaci(svijet, 1, gustinaPjesaka());
      saobracaj.pjesaci = pjesaci;
      saobracaj.linije = linijeAutobusa(svijet, linije);
      // Izlozi radnji (stavka 8d): otvorene po satu igre. Spisak u kadru se
      // računa ponovo tek kad se kamera pomjeri 5 m ili prođe minut igre —
      // inače isti niz (renderer ga tada ne crta ponovo).
      // `?debug=1&radnje=0` — bez izloga (mjerilo: koliko koštaju).
      const bezRadnji = debug && new URLSearchParams(window.location.search).get("radnje") === "0";
      const radnje = bezRadnji ? [] : radnjeGrada(svijet, pjesaci.mreza);
      let uKadru: { x: number; y: number; ugao: number; boja: number; otvorena: boolean }[] = [];
      let kadarRadnji = { x: Infinity, y: Infinity, minut: -1 };
      const radnjeKadra = (x: number, y: number) => {
        const minut = Math.floor(sat() * 60);
        if (Math.abs(x - kadarRadnji.x) < 5 && Math.abs(y - kadarRadnji.y) < 5 && minut === kadarRadnji.minut) return uKadru;
        kadarRadnji = { x, y, minut };
        const h = sat();
        uKadru = radnje
          .filter((r) => Math.abs(r.x - x) < GRAD_RADNJE_KADAR && Math.abs(r.y - y) < GRAD_RADNJE_KADAR)
          .map((r) => ({ x: r.x, y: r.y, ugao: r.ugao, boja: r.boja, otvorena: otvorena(r.vrijeme, h) }));
        return uKadru;
      };
      if (Number.isFinite(pjesaciParam)) pjesaci.gustinaVanZona = pjesaciParam;
      // `?debug=1&hitno=20` — hitno vozilo u prosjeku na ovoliko s (QA).
      const hitnoParam = debug ? Number(new URLSearchParams(window.location.search).get("hitno") ?? NaN) : NaN;
      // `?debug=1&hitnoPrsten=1` — hitno iz prstena oko igrača, ne iza njega (QA sklanjanja).
      const hitnoPrsten = debug && new URLSearchParams(window.location.search).get("hitnoPrsten") === "1";
      // Samo `?debug=1`, za QA snimke: parkirani auti i kamera na zadatoj tački.
      let kameraQa: Point | null = null;
      if (debug) {
        (window as unknown as { __grad?: object }).__grad = {
          parkirani: () => parkirani(saobracaj).map((p) => ({ x: p.x, y: p.y })),
          vozila: () => saobracaj.npc.map((n) => ({ x: n.x, y: n.y, ugao: n.ugao, v: n.v })),
          // Auto na zadato mjesto (QA sudara).
          postavi: (x: number, y: number, ugao: number) => {
            st.x = x;
            st.y = y;
            st.ugao = ugao;
            st.v = 0;
          },
          pjesaci: () => pjesaci.lista.map((x) => ({ x: x.x, y: x.y, stanje: x.stanje })),
          // Autobusi (stavka 8c): gdje su, stoje li na stajalištu, polaze li.
          autobusi: () =>
            saobracaj.npc
              .filter((n) => n.autobus)
              .map((n) => ({ x: n.x, y: n.y, linija: n.autobus!.ref, stoji: n.autobus!.stojiOd !== null, polazi: !!n.autobus!.polazi })),
          // Hitna vozila (stavka 8e): gdje su i koja, i ko se pred njima sklonio.
          hitna: () =>
            saobracaj.npc
              .filter((n) => n.hitno)
              .map((n) => ({
                x: n.x,
                y: n.y,
                vrsta: n.hitno,
                v: n.v,
                razlog: n.razlog,
                sklonjeni: saobracaj.npc
                  .filter((o) => o.razlog.vrsta === "hitno" && o.razlog.kome === n.id && o.bok > 0.5)
                  .map((o) => ({ x: o.x, y: o.y })),
              })),
          // Stanje sudije oko hitnih vozila (stavka 8e): da li ga vidi iza, i zašto ne sudi.
          sudijaHitno: () => ({
            hitnoIza: sudija.hitnoIza,
            hitni: [...sudija.hitni.entries()],
            prolaz: sudija.prolaz?.r ?? null,
            prilaz: sudija.prilaz ? { r: sudija.prilaz.r, doLinije: sudija.prilaz.doLinije, svjetlo: sudija.prilaz.svjetlo } : null,
            uKoloni: igracCekaSaobracaj(saobracaj, tijeloIgraca(), sudija.prolaz?.r ?? sudija.prilaz?.r ?? null),
            igrac: { x: st.x, y: st.y, ugao: st.ugao, v: st.v },
          }),
          // Pješak prelazi ulicu `ispred` m pred autom (QA kartice udara).
          pjesakIspred: (ispred: number) => {
            const x = pjesaci.lista[0];
            if (!x) return false;
            const c = Math.cos(st.ugao);
            const s = Math.sin(st.ugao);
            const px = st.x + c * ispred;
            const py = st.y + s * ispred;
            x.vanZebre = { k: x.k, d: x.d, a: { x: px + s * 4, y: py - c * 4 }, b: { x: px - s * 4, y: py + c * 4 }, u: 0 };
            x.stanje = "prelazi";
            return true;
          },
          kamera: (p: Point | null) => {
            kameraQa = p;
          },
          // Navigacija javlja dolazak u sljedećem koraku (QA kartice od–do).
          stigni: () => {
            if (nav) nav.stigao = true;
            return nav !== null;
          },
        };
      }
      /** Zadnji sudar sa svakim vozilom [s] — isti se ne prijavljuje ponovo odmah. */
      const sudari = new Map<number, number>();
      // Oduzeto prvenstvo: na kraju prolaza igrača kroz raskrsnicu — da li je
      // neko ko je imao prednost (ili je već bio u njoj) morao naglo kočiti
      // zbog njega. Manevar igrača se tad zna.
      let ulazak: { r: number; t: number } | null = null;
      // Traka u prstenu dvotračnog kružnog toka, zadnja koju je sudija
      // zabilježio: ostaje i poslije izlaza (sudija tada briše `prsten`), do
      // ulaska u sljedeći prsten.
      let trakaPrstena: "unutra" | "spolja" | null = null;
      sudija.naUlazu = (r) => {
        ulazak = { r, t: koraka_ * DT };
      };
      sudija.dnevnik = (p) => {
        const k = oduzetoPrvenstvo(saobracaj, {
          r: p.r,
          ulaz: p.ulaz,
          izlaz: p.izlaz,
          manevar: p.manevar as Manevar,
          od: ulazak?.r === p.r ? ulazak.t - 3 : p.t - 10,
          do_: p.t,
          izUnutrasnje: trakaPrstena === "unutra",
          ulazak: ulazak?.r === p.r ? ulazak.t : undefined,
        });
        if (k) sudija.prekrsaji.push({ vrsta: "rightOfWay", ozbiljnost: "fail", t: p.t, x: st.x, y: st.y, detalji: { vozilo: k.id } });
        saobracaj.kocenja = saobracaj.kocenja.filter((k) => k.t > p.t - 30);
      };
      if (otkazano) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      // Pixi se učitava tek ovdje — ostatak igre ga ne plaća u početnom paketu.
      const { createGradRenderer } = await import("@/lib/game/ui/gradRenderer");
      renderer = await createGradRenderer(canvas, paket, povrsina, { palete, zone: svijet.zone }, { raskrsnice, crtez, produzeci: zaSudiju.produzeci, pjesackiSemafori: zaSudiju.pjesackiSemafori, prelazi: pjesaci.mreza.prelazi });
      if (otkazano) {
        renderer?.destroy();
        return;
      }
      if (!renderer) {
        setFaza("bezWebgl");
        return;
      }

      // Start: bulevar kod Trga nezavisnosti (`GRAD_START`). Za
      // provjeru (`?debug=1&gdje=x,y`) start je najbliža ulica zadatoj tački.
      const gdje = debug ? new URLSearchParams(window.location.search).get("gdje")?.split(",").map(Number) : undefined;
      const tacka = gdje && gdje.length === 2 && gdje.every(Number.isFinite) ? { x: gdje[0]!, y: gdje[1]! } : GRAD_START;
      // Ispit: start na mjestu iz editora, u pravcu sidra.
      const zadatakIspita = ispitRef.current;
      const mjestoIspita = zadatakIspita ? mjestoSidra(svijet, zadatakIspita.start) : null;
      const start = mjestoIspita ? { ivica: mjestoIspita.korak.ivica, s: mjestoIspita.s } : najblizaIvica(mreza, tacka);
      if (!start) throw new Error("mreža nema nijednu voznu ulicu");
      const smjerStarta = mjestoIspita?.korak.smjer ?? 1;
      const st: SlobodnoVozilo = slobodnoNaIvici(povrsina, start.ivica, smjerStarta, smjerStarta === 1 ? start.s : mreza.ivice[start.ivica]!.duzina - start.s);
      // Jednosmjerna sa više traka: `pocetniBok` je sredina kolovoza, a slobodna
      // vožnja počinje u desnoj traci, ne na liniji između traka.
      const ivS = mreza.ivice[start.ivica]!;
      const trakaS = ivS.trakeNaprijed + ivS.trakeNazad;
      if (!mjestoIspita && !ivS.kruzni && ivS.smjer === 1 && trakaS > 1) {
        const pomak = (ivS.sirina * (trakaS - 1)) / (2 * trakaS);
        st.x -= Math.sin(st.ugao) * pomak;
        st.y += Math.cos(st.ugao) * pomak;
      }
      const tijeloIgraca = (): Tijelo => ({
        id: IGRAC,
        x: st.x,
        y: st.y,
        ugao: st.ugao,
        v: st.v,
        duzina: CAR_LENGTH,
        sirina: CAR_WIDTH,
        nivo: mreza.ivice[sudija.ivicaAuta ?? start.ivica]!.nivo,
      });
      // Prvo popunjavanje saobraćaja dok se još učitava.
      korakSaobracaja(saobracaj, { x: st.x, y: st.y }, tijeloIgraca());
      let prije = pozaSlobodno(st);
      let sada = prije;
      let ugaoKamere = Math.atan2(sada.heading.y, sada.heading.x);

      let cssW = 0;
      let cssH = 0;
      const resize = () => {
        const r = canvas.getBoundingClientRect();
        cssW = r.width;
        cssH = r.height;
        renderer?.resize(cssW, cssH, dprUredjaja());
      };
      resize();
      observer = new ResizeObserver(resize);
      observer.observe(canvas);
      setFaza("voznja");
      volan.release();

      let zadnji = 0;
      let acc = 0;
      let zadnjiHud = 0;
      let kadrova = 0;
      let odFps = performance.now();
      let fps: number | null = null;
      // Vrijeme simulacije (igrač, saobraćaj, sudija) po koraku, za `?debug=1`.
      let simMs = 0;
      let simKoraka = 0;
      let bioUdar = false;
      /** Koliko dugo auto pokušava, a ne može dalje [s]. */
      let zaglavljenT = 0;
      let zadnjiTreptaj: boolean | null = null;
      /** Koraci simulacije od početka — njima teče vrijeme semafora, ne satom. */
      let koraka_ = 0;
      let ulica = start.ivica;
      let gotovo = false;
      // Navigacija (stavka 9): ruta do cilja; nova kad igrač ode sa nje.
      let nav: Navigacija | null = null;
      // Vožnja od–do u toku: od kada [s], dužina prve rute (po njoj je
      // referentno vrijeme) i od kojeg prekršaja se broji.
      let odDoV: { tezina: Tezina; t0: number; duzina: number; od: number } | null = null;
      // Ispit u toku: ruta kroz obavezne tačke i koliko ih je pređeno.
      let ispitV: { z: Zadatak; predjeno: number; tacka: number } | null = null;
      const rutaI = zadatakIspita ? rutaIspita(svijet, zadatakIspita) : null;
      if (zadatakIspita && rutaI) {
        nav = novaNavigacija(rutaI);
        ispitV = { z: zadatakIspita, predjeno: 0, tacka: 0 };
      } else if (zadatakIspita) {
        ispitRef.current = null;
        setIspit(null);
        setPoruka(tRef.current.gradNavNoRoute);
      }
      // Cilj iz prethodne vožnje (poslije udara pješaka) ostaje — vožnja
      // od–do ne (udar je kraj vožnje).
      if (cilj && !ispitV) zahtjevCiljaRef.current = { o: cilj };
      setOdDo(null);
      pauzaRef.current = false;
      // Statistika slobodne vožnje i dio koji je već upisan u današnji zbir.
      const stat = novaStatistika();
      let upisano = { metara: 0, cisteMinute: 0, prekrsaja: 0 };
      let zadnjiUpis = 0;
      const upisiDan = () => {
        const razlika = { km: (stat.metara - upisano.metara) / 1000, cisteMinute: stat.cisteMinute - upisano.cisteMinute, prekrsaja: stat.prekrsaja - upisano.prekrsaja };
        upisano = { metara: stat.metara, cisteMinute: stat.cisteMinute, prekrsaja: stat.prekrsaja };
        if (razlika.km > 0 || razlika.cisteMinute > 0 || razlika.prekrsaja > 0) setDan(dodajDanu(razlika));
      };
      upisiDanRef.current = upisiDan;
      let mrlja: MrljaUlica | null = null;
      const kadar = (now: number) => {
        raf = requestAnimationFrame(kadar);
        const dt = zadnji === 0 ? 0 : Math.min(0.25, (now - zadnji) / 1000);
        zadnji = now;
        acc += dt;
        let koraka = 0;
        const stoji = gotovo || pauzaRef.current || izborPauzaRef.current;
        if (stoji) acc = 0;
        const zahtjev = zahtjevCiljaRef.current;
        if (zahtjev) {
          zahtjevCiljaRef.current = null;
          // Novi cilj (ili bez cilja) prekida ispit.
          ispitV = null;
          let o = zahtjev.o;
          if (zahtjev.nasumicno && zahtjev.odDo) {
            o = nasumicanCilj(svaOdredista, st.x, st.y, zahtjev.odDo, Math.random);
            setCilj(o);
            if (!o) setPoruka(tRef.current.gradOdDoNoTarget);
          }
          const r = o ? rutaDo(svijet, st.x, st.y, st.ugao, o) : null;
          nav = r ? novaNavigacija(r) : null;
          odDoV = r && zahtjev.odDo ? { tezina: zahtjev.odDo, t0: koraka_ * DT, duzina: r.duzina, od: sudija.prekrsaji.length } : null;
          if (o && !r) setPoruka(tRef.current.gradNavNoRoute);
          if (zahtjev.odDo && !r) {
            setOdDo(null);
            setCilj(null);
          }
        }
        while (acc >= DT && koraka < 8) {
          const t0Koraka = debug ? performance.now() : 0;
          prije = sada;
          const prijeKoraka = { x: st.x, y: st.y, ugao: st.ugao };
          let dodir = false;
          korakSlobodno(povrsina, st, inputRef.current, { kisa: uslovRef.current.kisa });
          saobracaj.gustina = gustina();
          // Hitna vozila (stavka 8e): oko jednom u 5 min, na nivou 1–2 rjeđe.
          saobracaj.hitnoRitam = Number.isFinite(hitnoParam) ? hitnoParam : nivoRef.current <= 2 ? GRAD_HITNO_RITAM_NIZAK : GRAD_HITNO_RITAM;
          saobracaj.hitnoUPrstenu = hitnoPrsten;
          if (sudija.prsten) trakaPrstena = sudija.prsten.uzorci.at(-1)?.traka ?? null;
          korakSaobracaja(saobracaj, { x: st.x, y: st.y }, tijeloIgraca(), {
            tijelo: tijeloIgraca(),
            ivica: sudija.ivica,
            smjer: sudija.smjer,
            zmigavac: inputRef.current.indicator,
            trakaUPrstenu: trakaPrstena,
          });
          if (saobracaj.kocenja.length > 200) saobracaj.kocenja.splice(0, 100);
          // Pješaci vide vozila (i igrača): na prelaz ne stupaju ispred onoga ko ih ugrožava.
          pjesaci.gustina = gustinaPjesaka();
          pjesaci.sat = sat();
          korakPjesaka(pjesaci, { x: st.x, y: st.y }, [...saobracaj.npc.map(tijeloNpc), tijeloIgraca()]);
          // Udar pješaka: trenutan kraj vožnje i posebna kartica (zadatak, odjeljak 6).
          const tijeloAuta = { x: st.x, y: st.y, ugao: st.ugao, duzina: CAR_LENGTH, sirina: CAR_WIDTH };
          const pjesak = pjesaci.lista.find((x) => Math.abs(x.x - st.x) < CAR_LENGTH && Math.abs(x.y - st.y) < CAR_LENGTH && udaraPjesaka(tijeloAuta, x));
          if (pjesak) {
            const p: GradskiPrekrsaj = { vrsta: "pedestrianCollision", ozbiljnost: "fail", t: koraka_ * DT, x: st.x, y: st.y, detalji: { pjesak: pjesak.id } };
            sudija.prekrsaji.push(p);
            st.v = 0;
            gotovo = true;
            setUdaren(p);
            setPrekrsaji([...sudija.prekrsaji]);
            prijavljeno = sudija.prekrsaji.length;
            haptika(PREKRSAJ_HAPTIKA);
            break;
          }
          // Sudar sa drugim vozilom: prekršaj, i auto staje.
          const ja = rectCorners({ x: st.x, y: st.y }, { x: Math.cos(st.ugao), y: Math.sin(st.ugao) }, CAR_LENGTH, CAR_WIDTH);
          const nivoIgraca = tijeloIgraca().nivo;
          // Sudar i sa parkiranim autom uz ivičnjak (stavka 7e).
          for (const n of [...saobracaj.npc.map(tijeloNpc), ...parkirani(saobracaj)]) {
            if (n.nivo !== nivoIgraca || Math.hypot(n.x - st.x, n.y - st.y) > (CAR_LENGTH + n.duzina) / 2 + 0.5) continue;
            const drugi = rectCorners({ x: n.x, y: n.y }, { x: Math.cos(n.ugao), y: Math.sin(n.ugao) }, n.duzina, n.sirina);
            if (!polygonsOverlap(ja, drugi)) continue;
            st.v = 0;
            dodir = true;
            // Auto ostaje gdje je bio prije dodira: dok se preklapa, svaki korak bi
            // ga opet zaustavio, pa se ni rikvercom ne bi izvukao.
            const { x, y, ugao } = prijeKoraka;
            if (!polygonsOverlap(rectCorners({ x, y }, { x: Math.cos(ugao), y: Math.sin(ugao) }, CAR_LENGTH, CAR_WIDTH), drugi)) {
              st.x = x;
              st.y = y;
              st.ugao = ugao;
            }
            const t = koraka_ * DT;
            if (t - (sudari.get(n.id) ?? -Infinity) > GRAD_SUDAR_PONOVO) {
              sudija.prekrsaji.push({ vrsta: "collision", ozbiljnost: "fail", t, x: st.x, y: st.y, detalji: {} });
              zvuk.crash();
            }
            sudari.set(n.id, t);
          }
          koraka_ += 1;
          sudija.nivo = nivoRef.current;
          // Stoji zbog saobraćaja (kolona, čeka da prođe drugi) — nije parkiranje.
          const zbogSaobracaja = igracCekaSaobracaj(saobracaj, tijeloIgraca(), sudija.prolaz?.r ?? sudija.prilaz?.r ?? null);
          sudi(zaSudiju, sudija, st, koraka_ * DT, inputRef.current.indicator, zbogSaobracaja, pjesaci, autobusiUPolasku(saobracaj), hitnaZaSudiju(saobracaj, IGRAC));
          simTRef.current = koraka_ * DT;
          korakStatistike(stat, st.v, DT, sudija.prekrsaji.length - stat.prekrsaja);
          if (nav) {
            const { novaRuta } = korakNavigacije(nav, st.x, st.y, koraka_ * DT);
            if (ispitV) {
              const tacka = predjeneTacke(nav, ispitV.predjeno, ispitV.z.tacke.length);
              if (tacka > ispitV.tacka) setPoruka(tRef.current.gradExamPoint.replace("{k}", String(tacka)).replace("{n}", String(ispitV.z.tacke.length)));
              ispitV.tacka = tacka;
            }
            if (nav.stigao && ispitV) {
              // Na cilju ispita: zapisnik cijele vožnje (svaki ispit je nova vožnja).
              setZapisnik({ ime: ispitV.z.ime, zapisnik: zapisnikIspita(sudija.prekrsaji), sekundi: koraka_ * DT, metara: stat.metara });
              ispitV = null;
              nav = null;
              pauzaRef.current = true;
            } else if (nav.stigao) {
              if (odDoV) {
                // Na cilju od–do: ocjena, najbolji rezultat, i stanka dok se gleda.
                const nove = sudija.prekrsaji.slice(odDoV.od);
                const upozorenja = nove.filter((p) => p.ozbiljnost === "minor").length;
                const padova = nove.length - upozorenja;
                const sekundi = koraka_ * DT - odDoV.t0;
                const ocjena = ocjenaOdDo(odDoV.tezina, odDoV.duzina, sekundi, upozorenja, padova);
                const ime = nav.ruta.cilj.ime;
                const prije = najbolji(ime, odDoV.tezina);
                const rekord = zapisiNajbolji(ime, odDoV.tezina, ocjena.bodovi);
                setRezultat({ cilj: ime, tezina: odDoV.tezina, sekundi, upozorenja, padova, ocjena, prije, rekord });
                setOdDo(null);
                odDoV = null;
                pauzaRef.current = true;
              } else setPoruka(tRef.current.gradNavArrived.replace("{cilj}", nav.ruta.cilj.ime));
              setCilj(null);
              nav = null;
            } else if (novaRuta) {
              // Ispit: nova ruta kroz tačke koje još nisu pređene.
              if (ispitV) ispitV.predjeno = ispitV.tacka;
              const r = ispitV ? rutaIspitaOd(svijet, ispitV.z, st.x, st.y, st.ugao, ispitV.predjeno) : rutaDo(svijet, st.x, st.y, st.ugao, nav.ruta.cilj);
              if (r) {
                nav = novaNavigacija(r);
                setPoruka(tRef.current.gradNavRerouting);
              } else nav.vanOd = koraka_ * DT;
            }
          }
          sada = pozaSlobodno(st);
          if (st.udar && !bioUdar) haptika(UDAR_HAPTIKA);
          bioUdar = st.udar;
          if (Math.abs(st.v) > GRAD_IZVUKAO_SE) zaglavljenT = 0;
          else if ((st.udar || dodir) && st.v === 0) zaglavljenT += DT;
          acc -= DT;
          koraka += 1;
          if (debug) {
            simMs += performance.now() - t0Koraka;
            simKoraka += 1;
          }
        }
        if (koraka === 8) acc = 0;
        if (stoji) {
          zvuk.engineOff();
          zadnjiTreptaj = null;
        } else {
          // U rikvercu je kočnica gas.
          zvuk.engine(Math.abs(st.v), st.rikverc ? inputRef.current.brake : inputRef.current.throttle);
          // Klik u ritmu u kojem trepću lampica i žmigavac na autu.
          const svijetli = inputRef.current.indicator ? zmigavacSvijetli(simTRef.current) : null;
          if (svijetli !== null && svijetli !== zadnjiTreptaj) zvuk.tick(svijetli);
          zadnjiTreptaj = svijetli;
        }
        const alfa = acc / DT;
        const pos: Point = {
          x: prije.pos.x + (sada.pos.x - prije.pos.x) * alfa,
          y: prije.pos.y + (sada.pos.y - prije.pos.y) * alfa,
        };
        const cilj = Math.atan2(sada.heading.y, sada.heading.x);
        let razlika = cilj - ugaoKamere;
        while (razlika > Math.PI) razlika -= 2 * Math.PI;
        while (razlika < -Math.PI) razlika += 2 * Math.PI;
        ugaoKamere += razlika * Math.min(1, dt / KAMERA_SMIRENJE);

        // Kamera kao na otvorenom putu: pravac vožnje nagore, igrač na 62 %
        // visine, i niže što se brže vozi. Unazad kamera ostaje iza auta.
        const naprijed = KAMERA_NAPRIJED * Math.min(1, Math.max(0, st.v) / KAMERA_NAPRIJED_BRZINA);
        const hx = Math.cos(ugaoKamere);
        const hy = Math.sin(ugaoKamere);
        const k: GradKadar = {
          wx: kameraQa?.x ?? pos.x,
          wy: kameraQa?.y ?? pos.y,
          cx: cssW / 2,
          cy: cssH * (0.62 + naprijed),
          rot: -Math.PI / 2 - Math.atan2(-hy, -hx),
          scale: Math.min(cssW, cssH) / (2 * GRAD_POLA_KADRA * GRAD_ZUM[zumRef.current]!),
        };
        renderer?.draw({
          kadar: k,
          simT: koraka_ * DT,
          vozila: [
            ...saobracaj.npc.map((n) => ({
              pos: { x: n.x, y: n.y },
              heading: { x: Math.cos(n.ugao), y: Math.sin(n.ugao) },
              boja: n.boja,
              koci: n.a < -0.5 || n.v < 0.1,
              zmigavac: n.zmigavac,
              duzina: n.plan.vozilo.duzina,
              sirina: n.plan.vozilo.sirina,
              autobus: !!n.autobus,
              hitno: n.hitno,
            })),
            // Parkirani: ugašena svjetla.
            ...parkirani(saobracaj).map((p) => ({
              pos: { x: p.x, y: p.y },
              heading: { x: Math.cos(p.ugao), y: Math.sin(p.ugao) },
              boja: p.boja,
              koci: false,
              zmigavac: null,
            })),
          ],
          pjesaci: tijelaPjesaka(pjesaci).map((p) => ({ pos: { x: p.x, y: p.y }, ugao: p.ugao, boja: p.boja, korak: p.korak, stoji: p.stoji })),
          // Svjetla za pješake na prelazima sa semaforom oko kamere.
          pjesackaSvjetla: pjesaci.mreza.prelazi.flatMap((p) => {
            if (!p.semafor || Math.abs(p.centar.x - k.wx) > 120 || Math.abs(p.centar.y - k.wy) > 120) return [];
            const s = svjetloPjesaka(svijet, p, koraka_ * DT)!.stanje;
            const ux = (p.b.x - p.a.x) / p.duzina;
            const uy = (p.b.y - p.a.y) / p.duzina;
            // Na trotoaru, malo iza kraja prelaza, i u stranu od zebre.
            return [
              { x: p.a.x - ux * 0.6 - uy * 2, y: p.a.y - uy * 0.6 + ux * 2, stanje: s },
              { x: p.b.x + ux * 0.6 + uy * 2, y: p.b.y + uy * 0.6 - ux * 2, stanje: s },
            ];
          }),
          radnje: radnjeKadra(k.wx, k.wy),
          osvjetljenje: { ...uslovRef.current, sat: sat(), sekunde: now / 1000 },
          igrac: {
            pos,
            heading: sada.heading,
            koci: inputRef.current.brake > 0,
            rikverc: st.rikverc,
            tocak: st.tocak,
            zmigavac: inputRef.current.indicator,
          },
        });

        kadrova += 1;
        if (now - odFps > 1000) {
          fps = (1000 * kadrova) / (now - odFps);
          kadrova = 0;
          odFps = now;
        }
        if (now - zadnjiHud > 1000 / HUD_HZ) {
          zadnjiHud = now;
          // Van ulice (ne bi trebalo da se desi) ostaje zadnja poznata.
          ulica = ulicaNa(povrsina, st.x, st.y) ?? ulica;
          const iv = mreza.ivice[ulica]!;
          setHud({
            kmh: Math.abs(st.v) * 3.6,
            ulica: iv.ime,
            rikverc: st.rikverc,
            zaglavljen: zaglavljenT >= GRAD_ZAGLAVLJEN,
            sat: satTekst(sat()),
            fps: debug ? fps : null,
            vozila: debug ? saobracaj.npc.length : null,
            parkirano: debug ? saobracaj.mjesta.filter((z) => z.parkirano).length : null,
            pjesaka: debug ? pjesaci.lista.length : null,
            korakMs: debug && simKoraka > 0 ? simMs / simKoraka : null,
            nav: nav
              ? (() => {
                  const sl = sljedeciManevar(nav);
                  return { manevar: sl?.manevar ?? null, za: sl?.za ?? 0, doCilja: nav.ruta.duzina - nav.s, cilj: nav.ruta.cilj.ime };
                })()
              : null,
            mini: {
              auto: { x: st.x, y: st.y, ugao: st.ugao },
              ruta: nav ? ostatakRute(nav) : null,
              cilj: nav ? nav.ruta.cilj.ulaz : null,
            },
            cisto: stat.niz,
            odDo: odDoV ? koraka_ * DT - odDoV.t0 : null,
            ispit: ispitV ? { tacka: ispitV.tacka, od: ispitV.z.tacke.length, sekundi: koraka_ * DT } : null,
          });
          // Ulice mini mape: ponovo tek kad auto ode dalje od pola kruga.
          if (!mrlja || Math.hypot(st.x - mrlja.centar.x, st.y - mrlja.centar.y) > MINI_POLUPRECNIK / 2) {
            mrlja = uliceOko(mreza, { x: st.x, y: st.y }, MINI_POLUPRECNIK * 1.6);
            setUlice(mrlja);
          }
          if (now - zadnjiUpis > 5000) {
            zadnjiUpis = now;
            upisiDan();
          }
          simMs = 0;
          simKoraka = 0;
          // Ograničenje po kojem sudija sudi: znak, zona, OSM, ili ono u naselju.
          setOgranicenje(sudija.ogranicenje || GRAD_BRZINA_PODRAZUMIJEVANA);
          if (sudija.prekrsaji.length > prijavljeno) {
            const novi = sudija.prekrsaji.slice(prijavljeno);
            prijavljeno = sudija.prekrsaji.length;
            setPrekrsaji([...sudija.prekrsaji]);
            setKartica(novi[novi.length - 1]!);
            haptika(PREKRSAJ_HAPTIKA);
          }
        }
      };
      raf = requestAnimationFrame(kadar);
    };

    pokreni().catch(() => {
      if (!otkazano) setFaza("greska");
    });
    return () => {
      otkazano = true;
      upisiDanRef.current?.();
      upisiDanRef.current = null;
      cancelAnimationFrame(raf);
      zvuk.engineOff();
      observer?.disconnect();
      renderer?.destroy();
    };
    // Petlja se pokreće jednom po otvaranju ekrana (i iznova poslije udara
    // pješaka — `pokusaj`); `volan` i `inputRef` su stabilni za cijeli život
    // komponente.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pokusaj]);

  /** Meni podešavanja (redizajn za telefon): sve što nije vožnja, van platna. */
  const podesavanja = (zatvori: () => void) => (
    <>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {ispit ? (
          <button
            type="button"
            onClick={() => {
              prekiniIspit();
              zatvori();
            }}
            className="rounded-md border border-glass-line bg-surface px-2 py-1 font-semibold">
            {t.gradExamCancel}
          </button>
        ) : (
          ispitne.length > 0 && (
            <button
              type="button"
              onClick={() => {
                volan.release();
                zatvori();
                setIzborIspita(true);
              }}
              disabled={faza !== "voznja"}
              className="rounded-md border border-accent-2 bg-surface px-3 py-1 font-semibold text-accent-2 disabled:opacity-40"
            >
              {t.gradExam}
            </button>
          )
        )}
        <button
          type="button"
          onClick={() => {
            volan.release();
            zatvori();
            setIzborCilja(true);
          }}
          disabled={faza !== "voznja" || ispit !== null}
          className="rounded-md border border-accent-2 bg-accent px-3 py-1 font-semibold text-white disabled:opacity-40"
        >
          {cilj ? `${t.gradNavDestination}: ${cilj.ime}` : t.gradNavChoose}
        </button>
        {(cilj || odDo) && (
          <button
            type="button"
            onClick={() => {
              izaberiCilj(null);
              zatvori();
            }}
            className="rounded-md border border-glass-line bg-surface px-2 py-1 font-semibold">
            {odDo ? t.gradOdDoCancel : t.gradNavClear}
          </button>
        )}
        {!odDo && (
          <button
            type="button"
            onClick={() => {
              volan.release();
              zatvori();
              setOdDoIzbor(true);
            }}
            disabled={faza !== "voznja" || ispit !== null}
            className="rounded-md border border-accent-2 bg-surface px-3 py-1 font-semibold text-accent-2 disabled:opacity-40"
          >
            {t.gradOdDo}
          </button>
        )}
        <span className="text-text-muted">
          {t.gradStatToday
            .replace("{km}", dan.km.toFixed(1))
            .replace("{cisto}", String(dan.cisteMinute))
            .replace("{prekrsaji}", String(dan.prekrsaja))}
        </span>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
        <fieldset className="flex items-center gap-1">
          <legend className="sr-only">{t.gradTimeOfDay}</legend>
          <span className="mr-1 text-text-muted" aria-hidden>
            {t.gradTimeOfDay}:
          </span>
          {/* Dan teče sam (stavka 8d); dugmad pomjere sat na to doba. */}
          {(
            [
              ["jutro", t.gradMorning],
              ["dan", t.gradDay],
              ["sumrak", t.gradDusk],
              ["noc", t.gradNight],
            ] as const
          ).map(([d, ime]) => (
            <button
              key={d}
              type="button"
              onClick={() => pomjeriSat(GRAD_SAT_PRECICE[d])}
              aria-label={`${ime} (${satTekst(GRAD_SAT_PRECICE[d])})`}
              className="rounded-md border border-glass-line bg-surface px-2 py-1 font-semibold"
            >
              {ime}
            </button>
          ))}
        </fieldset>
        <fieldset className="flex items-center gap-1">
          <legend className="sr-only">{t.gradLevel}</legend>
          <span className="mr-1 text-text-muted" aria-hidden>
            {t.gradLevel}:
          </span>
          {([1, 2, 3, 4, 5] as const).map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={nivo === n}
              onClick={() => setNivo(n)}
              // Za vožnju od–do nivo je dio težine.
              disabled={odDo !== null || ispit !== null}
              className={`h-8 w-8 rounded-md border font-semibold disabled:opacity-40 ${nivo === n ? "border-accent-2 bg-accent text-white" : "border-glass-line bg-surface"}`}
            >
              {n}
            </button>
          ))}
        </fieldset>
        <fieldset className="flex items-center gap-1">
          <legend className="sr-only">{t.gradWeather}</legend>
          <span className="mr-1 text-text-muted" aria-hidden>
            {t.gradWeather}:
          </span>
          {(
            [
              [false, t.gradSun],
              [true, t.gradRain],
            ] as const
          ).map(([k, ime]) => (
            <button
              key={ime}
              type="button"
              aria-pressed={kisa === k}
              onClick={() => setKisa(k)}
              className={`rounded-md border px-2 py-1 font-semibold ${kisa === k ? "border-accent-2 bg-accent text-white" : "border-glass-line bg-surface"}`}
            >
              {ime}
            </button>
          ))}
        </fieldset>
      </div>
      {kisa && <p className="text-sm font-semibold">{t.gradRainNote}</p>}
      <p className="text-sm text-text-muted">{t.gradHint}</p>
    </>
  );

  return (
    <IgraOkvir
      izlaz={{
        label: t.gradExit,
        onClick: () => {
          volan.release();
          onExit();
        },
      }}
      naslov={t.gradCity}
      naMeni={setMeniOtvoren}
      naOtvaranje={() => volan.release()}
      podesavanja={(zatvori) => podesavanja(zatvori)}
      kontrole={
        <DriveControls
          volan={volan}
          steerLabel={t.gameSteer}
          throttleLabel={t.gameThrottle}
          brakeLabel={t.gameBrake}
          className=""
          indicator={{
            label: t.gameIndicator,
            leftLabel: t.gameIndicatorLeft,
            rightLabel: t.gameIndicatorRight,
            rezim: "rucni",
            autoLabel: t.gameIndicatorAuto,
            autoShort: t.gameIndicatorAutoShort,
            stanje: () => ({ strana: inputRef.current.indicator, svijetli: zmigavacSvijetli(simTRef.current) }),
          }}
        />
      }
    >
      <div className="absolute inset-0">
        <canvas
          // Novi canvas za svaki pokušaj: stari WebGL kontekst je uništen sa rendererom.
          key={pokusaj}
          ref={canvasRef}
          role="img"
          aria-label={t.gradTitle}
          className="block h-full w-full bg-[#e8e4dc] touch-none select-none"
        />
        {faza !== "voznja" && (
          <div className="absolute inset-0 flex items-center justify-center p-4 text-center">
            <p className="rounded-md border border-glass-line bg-surface px-3 py-2 text-sm font-semibold">
              {faza === "ucitavam" ? t.gradLoading : faza === "bezWebgl" ? t.gradNoWebgl : t.gradFailed}
            </p>
          </div>
        )}
        {faza === "voznja" && udaren && (
          <div className="absolute inset-0 flex items-center justify-center bg-bg/40 p-4">
            <div role="alertdialog" aria-labelledby="udaren-naslov" className="max-w-sm rounded-md border border-err-line bg-bg p-4 text-center shadow-soft">
              <p id="udaren-naslov" className="font-display text-lg font-bold text-err">
                {t.gradHitTitle}
              </p>
              <p className="mt-2 text-sm">{t.gradHitText}</p>
              <p className="mt-2 text-sm text-text-muted">{praviloPrekrsaja(udaren, t)}</p>
              <button
                type="button"
                onClick={() => {
                  setUdaren(null);
                  setKartica(null);
                  setPrekrsaji([]);
                  setFaza("ucitavam");
                  setPokusaj((x) => x + 1);
                }}
                className="mt-4 rounded-md border border-accent-2 bg-accent px-4 py-2 font-semibold text-white"
              >
                {t.gradHitAgain}
              </button>
            </div>
          </div>
        )}
        {faza === "voznja" && kartica && !udaren && !zapisnik && !rezultat && (
          <div
            role="alert"
            // Puna podloga: ispod je mapa, pa se preko providne ne čita.
            className={`absolute top-2 right-2 z-[5] w-[calc(100%-10.75rem)] max-w-[18rem] rounded-md border border-l-4 bg-surface p-2.5 text-xs leading-snug shadow-soft ${
              kartica.ozbiljnost === "fail" ? "border-err" : "border-glass-line-strong"
            }`}
          >
            <p className={`font-display text-sm leading-tight font-bold ${kartica.ozbiljnost === "fail" ? "text-err" : "text-text"}`}>
              {naslovPrekrsaja(kartica, t)}
            </p>
            <p className="mt-1">{praviloPrekrsaja(kartica, t)}</p>
            {PENALTIES_ENABLED && <PenaltyLine penaltyRef={kaznaPrekrsaja(kartica)} t={t} />}
          </div>
        )}
        {faza === "voznja" && (
          <div className="absolute right-2 bottom-2 flex gap-1">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? t.gameSoundOff : t.gameSoundOn}
              className="mr-1 inline-flex h-9 w-9 items-center justify-center rounded-md border border-glass-line bg-surface"
            >
              {muted ? <VolumeX aria-hidden="true" strokeWidth={1.75} className="h-4 w-4" /> : <Volume2 aria-hidden="true" strokeWidth={1.75} className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setZum((z) => Math.min(GRAD_ZUM.length - 1, z + 1))}
              disabled={zum === GRAD_ZUM.length - 1}
              aria-label={t.gradZoomOut}
              className="h-9 w-9 rounded-md border border-glass-line bg-surface text-lg font-bold disabled:opacity-40"
            >
              −
            </button>
            <button
              type="button"
              onClick={() => setZum((z) => Math.max(0, z - 1))}
              disabled={zum === 0}
              aria-label={t.gradZoomIn}
              className="h-9 w-9 rounded-md border border-glass-line bg-surface text-lg font-bold disabled:opacity-40"
            >
              +
            </button>
          </div>
        )}
        {faza === "voznja" && (
          // Na telefonu uska kolona, da put ostane vidljiv; položen telefon nema
          // visine, pa se sve ređa u red i ne stiže do mini mape.
          <div className="pointer-events-none absolute top-2 left-2 flex flex-col items-start gap-1.5 sm:gap-2 [@media(max-height:500px)]:max-w-[calc(100%-19.5rem)] [@media(max-height:500px)]:flex-row [@media(max-height:500px)]:flex-wrap">
            <div className="flex items-start gap-2">
              <Brzinomjer brzina={hud.kmh} ogranicenje={ogranicenje} t={t} />
              {hud.rikverc && (
                <p
                  className="rounded-md border border-glass-line bg-surface/85 backdrop-blur-md px-2 py-1 text-xs font-bold"
                  aria-live="polite"
                >
                  R · {t.gradReverse}
                </p>
              )}
            </div>
            <div className="max-w-[9.5rem] rounded-md border border-glass-line bg-surface/85 px-2 py-1 text-xs leading-snug font-semibold backdrop-blur-md sm:max-w-[16rem]">
              <p>
                <span aria-label={t.gradClock}>{hud.sat}</span> · <span className="sr-only">{t.gradStreet}: </span>
                {hud.ulica || t.gradUnnamed}
                {hud.fps !== null ? ` · ${hud.fps.toFixed(0)} fps` : ""}
                {hud.vozila !== null ? ` · ${hud.vozila} vozila` : ""}
                {hud.parkirano !== null ? ` · ${hud.parkirano} parkirano` : ""}
                {hud.pjesaka !== null ? ` · ${hud.pjesaka} pješaka` : ""}
                {hud.korakMs !== null ? ` · korak ${hud.korakMs.toFixed(2)} ms` : ""}
              </p>
              <p className="text-text-muted" aria-live="polite">
                {t.gradViolations}: {prekrsaji.length}
                <span className="hidden sm:inline"> · {t.gradStatClean.replace("{n}", String(hud.cisto))}</span>
              </p>
            </div>
            {/* Na telefonu isto piše u podešavanjima, uz izbor vremena. */}
            {kisa && (
              <p className="hidden sm:block [@media(max-height:500px)]:hidden max-w-[16rem] rounded-md border border-glass-line bg-surface/85 backdrop-blur-md px-2 py-1 text-xs font-semibold">
                {t.gradRainNote}
              </p>
            )}
            {hud.ispit && (
              <p className="rounded-md border border-accent-2 bg-accent px-2 py-1 text-xs font-bold text-white tabular-nums">
                {t.gradExamHud
                  .replace("{k}", String(hud.ispit.tacka))
                  .replace("{n}", String(hud.ispit.od))
                  .replace("{vrijeme}", minSek(hud.ispit.sekundi))}
              </p>
            )}
            {hud.odDo !== null && (
              <p className="rounded-md border border-accent-2 bg-accent px-2 py-1 text-xs font-bold text-white tabular-nums">
                {t.gradOdDoTimer.replace("{vrijeme}", minSek(hud.odDo))}
              </p>
            )}
            {hud.nav && <Putokaz manevar={hud.nav.manevar} za={hud.nav.za} doCilja={hud.nav.doCilja} cilj={hud.nav.cilj} t={t} />}
          </div>
        )}
        {faza === "voznja" && (
          <div className="pointer-events-none absolute bottom-2 left-2">
            <MiniMapaGrada ulice={ulice} auto={hud.mini.auto} ruta={hud.mini.ruta} cilj={hud.mini.cilj} t={t} />
          </div>
        )}
        {faza === "voznja" && hud.zaglavljen && !udaren && !zapisnik && !rezultat && (
          <p
            role="status"
            // Na položenom telefonu dolje, između mape i dugmadi — gore je kartica prekršaja.
            className="pointer-events-none absolute top-[40%] [@media(max-height:500px)]:top-auto [@media(max-height:500px)]:bottom-2 [@media(max-height:500px)]:translate-y-0 left-1/2 w-max max-w-[min(20rem,calc(100%-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-md border border-accent-2 bg-surface px-3 py-2 text-center text-sm font-semibold shadow-soft"
          >
            {t.gradStuck}
          </p>
        )}
        {faza === "voznja" && poruka && !kartica && (
          <p role="status" className="absolute top-2 right-2 max-w-[min(18rem,calc(100%-10.75rem))] rounded-md border border-accent-2 bg-bg px-2 py-1 text-xs font-semibold shadow-soft">
            {poruka}
          </p>
        )}
        {faza === "voznja" && izborCilja && (
          <IzborCilja
            odredista={ciljZaOdDo ? odredista.filter((o) => o.kategorija !== "znamenitost") : odredista}
            izaberi={(o) => (ciljZaOdDo ? pocniOdDo(ciljZaOdDo, o) : izaberiCilj(o))}
            nasumicno={() => {
              if (ciljZaOdDo) {
                pocniOdDo(ciljZaOdDo, null);
                return;
              }
              const lista = odredista.filter((o) => o.kategorija !== "znamenitost");
              if (lista.length > 0) izaberiCilj(lista[Math.floor(Math.random() * lista.length)]!);
            }}
            zatvori={() => {
              setIzborCilja(false);
              setCiljZaOdDo(null);
            }}
            t={t}
          />
        )}
        {faza === "voznja" && odDoIzbor && (
          <OdDoIzbor
            pocetna={zadnjaTezinaRef.current}
            nasumicno={(tez) => pocniOdDo(tez, null)}
            izaberi={(tez) => {
              zadnjaTezinaRef.current = tez;
              setOdDoIzbor(false);
              setCiljZaOdDo(tez);
              setIzborCilja(true);
            }}
            zatvori={() => setOdDoIzbor(false)}
            t={t}
          />
        )}
        {faza === "voznja" && izborIspita && (
          <IzborIspita rute={ispitne} duzine={duzineIspita} izaberi={pocniIspit} zatvori={() => setIzborIspita(false)} t={t} />
        )}
        {faza === "voznja" && zapisnik && !udaren && (
          <ZapisnikIspitaKartica
            r={zapisnik}
            ponovo={() => {
              if (ispit) pocniIspit(ispit);
            }}
            zatvori={() => {
              setZapisnik(null);
              pauzaRef.current = false;
              ispitRef.current = null;
              setIspit(null);
            }}
            t={t}
          />
        )}
        {faza === "voznja" && rezultat && !udaren && (
          <OdDoRezultat
            r={rezultat}
            ponovo={() => {
              setRezultat(null);
              pauzaRef.current = false;
              pocniOdDo(rezultat.tezina, null);
            }}
            zatvori={() => {
              setRezultat(null);
              pauzaRef.current = false;
            }}
            t={t}
          />
        )}
      </div>
    </IgraOkvir>
  );
}
