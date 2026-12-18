/**
 * Tanak omotač oko localStorage-a.
 *
 * Sve je u try/catch jer u <iframe>-u skladište trećih strana može biti
 * blokirano (Safari „Prevent cross-site tracking", privatni prozor, korporativne
 * politike). U tom slučaju kviz radi normalno, samo bez pamćenja.
 */

import type { Category } from "./categories";
import { EXAM_TOTAL_POINTS } from "./config";
import { isLang, type Lang } from "./i18n";
import type { PokazivaciRezim } from "./game/sim/types";
import { SAOBRACAJ_NIVO, type Level } from "./game/sim/config";

const KEY_LANG = "mirav.lang";
const KEY_BEST = "mirav.bestExam";
const KEY_PRACTICE = "mirav.practice";
const KEY_GAME = "mirav.game";
const KEY_SHIFT = "mirav.smjena";
const KEY_TRIP = "mirav.putovanje";
const KEY_INDICATORS = "mirav.pokazivaci";
const KEY_TRAFFIC = "mirav.saobracaj";

function read<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? null : (JSON.parse(raw) as T);
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Skladište nedostupno ili puno — pamćenje se tiho preskače.
  }
}

function remove(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignoriši
  }
}

// ── Jezik ───────────────────────────────────────────────────────────────────

export function loadLang(): Lang | null {
  const value = read<unknown>(KEY_LANG);
  return isLang(value) ? value : null;
}

export function saveLang(lang: Lang): void {
  write(KEY_LANG, lang);
}

// ── Najbolji rezultat simulacije ────────────────────────────────────────────

export interface BestExam {
  percent: number;
  scored: number;
  max: number;
  passed: boolean;
  /** ISO datum, radi prikaza „kad". */
  date: string;
}

export function loadBestExam(): BestExam | null {
  const v = read<Partial<BestExam>>(KEY_BEST);
  if (
    !v ||
    typeof v.percent !== "number" ||
    typeof v.scored !== "number" ||
    typeof v.max !== "number" ||
    typeof v.date !== "string" ||
    // Rezultat iz vremena kad test nije nosio tačno 80 bodova — ne poredi se.
    v.max !== EXAM_TOTAL_POINTS
  ) {
    return null;
  }
  return {
    percent: v.percent,
    scored: v.scored,
    max: v.max,
    passed: Boolean(v.passed),
    date: v.date,
  };
}

/** Upisuje rezultat samo ako je bolji od zapamćenog. */
export function saveBestExam(result: Omit<BestExam, "date">): void {
  const prev = loadBestExam();
  if (prev && prev.percent >= result.percent) return;
  write(KEY_BEST, { ...result, date: new Date().toISOString() });
}

// ── Nastavak vježbe ─────────────────────────────────────────────────────────

export interface PracticeState {
  category: Category;
  /** Redoslijed pitanja u sesiji — bez njega „nastavi" ne bi vratio isto pitanje. */
  ids: number[];
  index: number;
  correct: number;
  answered: number;
  /** Vježbaju se greške sa ispita, a ne kategorija. */
  mistakes?: boolean;
}

export function loadPractice(): PracticeState | null {
  const v = read<Partial<PracticeState>>(KEY_PRACTICE);
  if (
    !v ||
    typeof v.category !== "string" ||
    !Array.isArray(v.ids) ||
    v.ids.length === 0 ||
    !v.ids.every((id) => typeof id === "number") ||
    typeof v.index !== "number"
  ) {
    return null;
  }
  return {
    category: v.category as Category,
    ids: v.ids,
    index: v.index,
    correct: typeof v.correct === "number" ? v.correct : 0,
    answered: typeof v.answered === "number" ? v.answered : 0,
    mistakes: v.mistakes === true,
  };
}

export function savePractice(state: PracticeState): void {
  write(KEY_PRACTICE, state);
}

export function clearPractice(): void {
  remove(KEY_PRACTICE);
}

// ── Napredak u igri „Prođi raskrsnicu" ──────────────────────────────────────

export interface GameProgress {
  /** Da li je scenario ikad prošao bez ijednog prekršaja. */
  passed: boolean;
  /** Najbolje vrijeme prolaska [s]; `null` dok nije prošao. */
  bestTime: number | null;
  attempts: number;
}

export type GameProgressMap = Record<string, GameProgress>;

export function loadGameProgress(): GameProgressMap {
  const v = read<unknown>(KEY_GAME);
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  const out: GameProgressMap = {};
  for (const [id, raw] of Object.entries(v as Record<string, unknown>)) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Partial<GameProgress>;
    out[id] = {
      passed: Boolean(r.passed),
      bestTime: typeof r.bestTime === "number" ? r.bestTime : null,
      attempts: typeof r.attempts === "number" ? r.attempts : 0,
    };
  }
  return out;
}

/**
 * Upisuje ishod jednog pokušaja.
 *
 * `passed` se nikad ne gasi: jednom položen scenario ostaje položen, kao i
 * najbolje vrijeme. Kandidat vježba, a ne polaže — brisanje uspjeha zbog
 * lošijeg pokušaja bi ga samo odvraćalo od ponavljanja.
 */
export function saveGameAttempt(id: string, passed: boolean, time: number): GameProgressMap {
  const all = loadGameProgress();
  const prev = all[id] ?? { passed: false, bestTime: null, attempts: 0 };
  const next: GameProgress = {
    passed: prev.passed || passed,
    bestTime: passed ? Math.min(prev.bestTime ?? Infinity, time) : prev.bestTime,
    attempts: prev.attempts + 1,
  };
  if (next.bestTime !== null && !Number.isFinite(next.bestTime)) next.bestTime = null;
  const updated = { ...all, [id]: next };
  write(KEY_GAME, updated);
  return updated;
}

// ── Najbolja smjena ─────────────────────────────────────────────────────────

export interface BestShift {
  segments: number;
  bestStreak: number;
  date: string;
}

export function loadBestShift(): BestShift | null {
  const v = read<Partial<BestShift>>(KEY_SHIFT);
  if (!v || typeof v.segments !== "number" || typeof v.date !== "string") return null;
  return {
    segments: v.segments,
    bestStreak: typeof v.bestStreak === "number" ? v.bestStreak : 0,
    date: v.date,
  };
}

/** Upisuje samo bolji rezultat — mjeri se brojem pređenih segmenata. */
export function saveBestShift(result: Omit<BestShift, "date">): BestShift {
  const prev = loadBestShift();
  if (prev && prev.segments >= result.segments) return prev;
  const next = { ...result, date: new Date().toISOString() };
  write(KEY_SHIFT, next);
  return next;
}

// ── Putovanje ───────────────────────────────────────────────────────────────

/**
 * Putovanje se pamti cijelo, a ne samo rezultat.
 *
 * Razlog je što ono i nema rezultat: sastoji se od toga gdje si stigao i šta
 * si usput vidio, pa je nastavak jedino što ima smisla ponuditi. Provjera
 * ispravnosti je u `lib/game/trip/trip.ts` — ovdje se samo čita i piše.
 */
export function loadTrip(): unknown {
  return read<unknown>(KEY_TRIP);
}

export function saveTrip(state: unknown): void {
  write(KEY_TRIP, state);
}

export function clearTrip(): void {
  remove(KEY_TRIP);
}

// ── Pokazivači u putovanju i ruti ───────────────────────────────────────────

/**
 * Ko pali pokazivač. Pamti se jer je to navika, a ne izbor po vožnji.
 *
 * Bez zapamćenog izbora važi automatski, kako i zadatak traži — a sve što nije
 * tačno `"rucni"` čita se kao automatski, pa ni pokvaren zapis ne može da uključi
 * suđenje koje igrač nije izabrao.
 */
export function loadPokazivaci(): PokazivaciRezim {
  return read<unknown>(KEY_INDICATORS) === "rucni" ? "rucni" : "auto";
}

export function savePokazivaci(rezim: PokazivaciRezim): void {
  write(KEY_INDICATORS, rezim);
}

// ── Gustina saobraćaja u putovanju i ruti ───────────────────────────────────

/**
 * Nivo saobraćaja na putu. Pamti se kao i pokazivači: to je izbor igrača, a ne
 * pojedine vožnje. Sve što nije cijeli broj od 1 do 5 čita se kao podrazumijevani
 * nivo, pa ni pokvaren zapis ne može da napravi nivo koji ne postoji.
 */
export function loadSaobracaj(): Level {
  const v = read<unknown>(KEY_TRAFFIC);
  return v === 1 || v === 2 || v === 3 || v === 4 || v === 5 ? v : SAOBRACAJ_NIVO;
}

export function saveSaobracaj(nivo: Level): void {
  write(KEY_TRAFFIC, nivo);
}
