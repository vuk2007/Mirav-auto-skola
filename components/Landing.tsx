"use client";

import { ArrowRight, BookOpen, ClipboardCheck, Gamepad2, Signpost, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { Category } from "@/lib/categories";
import { EXAM_MINUTES, EXAM_PASS_POINTS, EXAM_QUESTION_COUNT, EXAM_TOTAL_POINTS } from "@/lib/config";
import type { Dict, Lang } from "@/lib/i18n";
import type { PregledSimulacija } from "@/lib/prosjekIspita";
import type { BestExam, PracticeState } from "@/lib/storage";
import type { ChoiceQuestion } from "@/lib/types";
import CategoryChips from "./CategoryChips";
import GradKartica from "./GradKartica";
import MojeSimulacije from "./MojeSimulacije";
import ProbnoPitanje from "./ProbnoPitanje";
import Button from "./ui/Button";
import SectionLabel from "./ui/SectionLabel";

interface LandingProps {
  t: Dict;
  lang: Lang;
  /** Pitanje za probu, samo na širokom ekranu; ugrađena verzija ga nema. */
  primjer?: ChoiceQuestion;
  onStartPractice: (category?: Category) => void;
  onResumePractice: () => void;
  onStartExam: () => void;
  onStartSimulator: () => void;
  onStartGame: () => void;
  /** Virtuelna vožnja kroz Podgoricu — otvara se odmah, bez spiska situacija. */
  onStartGrad: () => void;
  /** Sačuvana vježba, ako postoji — nudi „Nastavi gdje si stao". */
  saved: PracticeState | null;
  best: BestExam | null;
  /** Prosjek simulacija; `null` dok nema nijedne. */
  simulacije: PregledSimulacija | null;
  /** Učitavanje baze poslije klika na „Počni". */
  starting: boolean;
}

/**
 * Početna: naslov i uvod, pa četiri režima kao jednake kartice na koje se
 * klikne cijela, ispod njih posebna kartica virtuelne vožnje kroz Podgoricu, pa
 * vježba po kategoriji (jedan klik). Svaki režim
 * se pominje samo jednom. Na širokom ekranu desno od naslova stoji pravo
 * pitanje za probu.
 *
 * Raspored prati širinu samog bloka (container queries), ne prozora: u
 * ugrađenoj verziji na mirav.me blok je uži od prozora. Brojevi dolaze iz
 * lib/config.ts, da tekst ne odluta od stvarnih parametara ispita.
 */
export default function Landing({
  t,
  lang,
  primjer,
  onStartPractice,
  onResumePractice,
  onStartExam,
  onStartSimulator,
  onStartGame,
  onStartGrad,
  saved,
  best,
  simulacije,
  starting,
}: LandingProps) {
  const ispitMeta = `${EXAM_QUESTION_COUNT} ${t.metaQuestions} · ${EXAM_MINUTES} ${t.metaMinutes} · ${t.metaPass} ${EXAM_PASS_POINTS}/${EXAM_TOTAL_POINTS}`;

  return (
    <div className="@container">
      <div className={primjer ? "@4xl:grid @4xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] @4xl:items-start @4xl:gap-12" : ""}>
        <div>
          <SectionLabel second={t.heroLabel2}>{t.heroLabel1}</SectionLabel>

          <h1 className="mt-5 font-display text-[2.125rem] leading-[1.05] font-extrabold tracking-[var(--tracking-tight-display)] @md:text-[2.75rem] @5xl:text-[3.25rem]">
            <span className="block text-text">{t.heroTitle1}</span>
            <span className="block text-accent-2">{t.heroTitle2}</span>
          </h1>

          <p className="mt-4 max-w-md text-[1.0625rem] leading-relaxed text-text-muted">{t.heroLead}</p>

          {saved && (
            <Button variant="secondary" size="md" onClick={onResumePractice} disabled={starting} arrow className="mt-6">
              {t.practiceResume}{" "}
              <span className="tabular font-body text-xs font-normal tracking-normal normal-case">
                ({saved.index + 1}/{saved.ids.length})
              </span>
            </Button>
          )}

          <section className="mt-8 grid gap-3 @xl:grid-cols-2">
            <Rezim
              glavna
              icon={BookOpen}
              naslov={t.practiceTitle}
              meta={t.practiceMeta}
              radnja={t.practiceStart}
              onClick={() => onStartPractice()}
              disabled={starting}
            />
            <Rezim
              icon={ClipboardCheck}
              naslov={t.examTitle}
              meta={ispitMeta}
              radnja={t.examStart}
              onClick={onStartExam}
              disabled={starting}
            >
              {best && (
                <span className={`tabular mt-1 block text-sm font-semibold ${best.passed ? "text-ok" : "text-err"}`}>
                  {t.bestResult}: {best.scored}/{best.max}
                </span>
              )}
            </Rezim>
            <Rezim
              icon={Signpost}
              naslov={t.simTitle}
              meta={t.simMeta}
              radnja={t.simStart}
              onClick={onStartSimulator}
              disabled={starting}
            />
            <Rezim
              icon={Gamepad2}
              naslov={t.gameTitle}
              meta={t.gameMeta}
              radnja={t.gameOpen}
              onClick={onStartGame}
              disabled={starting}
            />
          </section>

          {simulacije && (
            <div className="mt-3">
              <MojeSimulacije pregled={simulacije} t={t} lang={lang} />
            </div>
          )}

          <div className="mt-3">
            <GradKartica t={t} onClick={onStartGrad} disabled={starting} />
          </div>

          <p className="mt-3 min-h-5 text-sm text-text-muted" aria-live="polite">
            {starting ? t.loading : ""}
          </p>

          <section className="mt-5">
            <h2 className="mb-3 text-lg">{t.practiceByCategory}</h2>
            <CategoryChips onChange={onStartPractice} disabled={starting} t={t} />
          </section>

          <p className="mt-8 text-xs leading-relaxed text-text-muted">{t.examLimitationNote}</p>
        </div>

        {primjer && (
          <div className="hidden @4xl:block">
            <ProbnoPitanje pitanje={primjer} t={t} lang={lang} />
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Kartica režima; cijela je dugme, u jednom redu (ikonica, naslov, strelica).
 * Natpis radnje („Počni ispit") čuju samo čitači ekrana.
 * `glavna` je puna plava i jedina takva na ekranu.
 */
function Rezim({
  icon: Ikona,
  naslov,
  meta,
  radnja,
  glavna = false,
  onClick,
  disabled,
  children,
}: {
  icon: LucideIcon;
  naslov: string;
  meta: string;
  radnja: string;
  glavna?: boolean;
  onClick: () => void;
  disabled: boolean;
  children?: ReactNode;
}) {
  const tiho = glavna ? "text-white/85" : "text-text-muted";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`group flex w-full items-center gap-4 rounded-xl border p-4 text-left transition-[background,border-color,box-shadow] duration-200 ease-[var(--ease-izlaz)] disabled:opacity-60 ${
        glavna
          ? "border-transparent bg-gradient-to-b from-accent to-accent-deep text-white shadow-glow hover:to-accent"
          : "border-glass-line bg-glass text-text hover:border-accent-line hover:bg-glass-strong"
      }`}
    >
      <span
        aria-hidden="true"
        className={`inline-flex h-12 w-12 flex-none items-center justify-center rounded-full border ${
          glavna ? "border-white/45 text-white" : "border-accent-line text-accent-2"
        }`}
      >
        <Ikona strokeWidth={1.5} className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-base leading-snug font-bold">{naslov}</span>
        <span className={`mt-1 block text-sm leading-snug first-letter:uppercase ${tiho}`}>{meta}</span>
        {children}
      </span>
      <span className="sr-only">{radnja}</span>
      <ArrowRight
        aria-hidden="true"
        strokeWidth={1.75}
        className="h-5 w-5 flex-none transition-transform duration-200 ease-[var(--ease-izlaz)] group-hover:translate-x-1"
      />
    </button>
  );
}
