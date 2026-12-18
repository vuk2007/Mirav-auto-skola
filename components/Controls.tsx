"use client";

import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import { CATEGORIES, type Category } from "@/lib/categories";
import { EXAM_WARNING_SECONDS } from "@/lib/config";
import type { Dict } from "@/lib/i18n";
import type { Mode } from "@/lib/types";
import CategoryChips from "./CategoryChips";
import GlassPanel from "./ui/GlassPanel";
import ProgressBar from "./ui/ProgressBar";
import Timer from "./ui/Timer";

interface ControlsProps {
  mode: Mode;
  /** `null` kad se vježbaju greške sa ispita — tada nijedna kategorija nije izabrana. */
  category: Category | null;
  onCategoryChange: (category: Category) => void;
  /** Redni broj pitanja (vježba) ili stranice (ispit). */
  position: number;
  positionTotal: number;
  /** Broj pitanja u tekućem skupu. */
  poolSize: number;
  correctCount: number;
  answeredCount: number;
  /** Preostalo vrijeme u sekundama; null ako tajmer ne radi. */
  secondsLeft: number | null;
  t: Dict;
}

/**
 * Traka iznad pitanja, u jednom redu da pitanje odmah bude na ekranu.
 *
 * Vježba: izabrana kategorija (klik otvara izbor) i rezultat. Ispit: broj
 * odgovorenih i tajmer (crven u zadnjim minutima); traka ostaje pri vrhu dok
 * se stranica testa skroluje. U iframe-u na mirav.me nema skrola unutar
 * okvira, pa tamo traka ostaje na svom mjestu.
 */
export default function Controls({
  mode,
  category,
  onCategoryChange,
  position,
  positionTotal,
  poolSize,
  correctCount,
  answeredCount,
  secondsLeft,
  t,
}: ControlsProps) {
  const isPractice = mode === "vjezba";
  const warning = secondsLeft !== null && secondsLeft <= EXAM_WARNING_SECONDS;
  const [izbor, setIzbor] = useState(false);
  const izborId = useId();
  const naziv = CATEGORIES.find((c) => c.value === category);

  return (
    <GlassPanel
      as="section"
      padding="none"
      solid={!isPractice}
      className={`px-4 py-3 sm:px-5 ${isPractice ? "" : "sticky top-2 z-20 shadow-soft"}`}
      aria-label={isPractice ? t.categoryLabel : t.progress}
    >
      <div className="mb-2.5 flex items-center justify-between gap-4">
        {/* Filter kategorija — samo u vježbi; ispit uvijek vuče iz cijele baze. */}
        {isPractice && (
          <button
            type="button"
            aria-expanded={izbor}
            aria-controls={izbor ? izborId : undefined}
            onClick={() => setIzbor(!izbor)}
            className="-my-1 inline-flex min-h-11 min-w-0 items-center gap-2 text-left font-display text-[0.8125rem] font-bold tracking-[0.08em] uppercase transition-colors hover:text-accent-2"
          >
            <span className="sr-only">{t.categoryLabel}: </span>
            <span className="min-w-0">{naziv ? t[naziv.key] : t.mistakesLabel}</span>
            <ChevronDown
              aria-hidden="true"
              strokeWidth={2}
              className={`h-4 w-4 flex-none text-accent-2 transition-transform duration-200 ${izbor ? "rotate-180" : ""}`}
            />
          </button>
        )}

        <p className="flex items-baseline gap-2">
          <span className="text-sm text-text-muted">{isPractice ? t.correctLabel : t.answeredLabel}</span>
          <span className="tabular font-display text-lg font-bold whitespace-nowrap">
            <span className={isPractice ? "text-ok" : ""}>{isPractice ? correctCount : answeredCount}</span>
            <span className="mx-0.5 text-text-muted">/</span>
            <span>{isPractice ? answeredCount : poolSize}</span>
          </span>
        </p>

        {secondsLeft !== null && <Timer seconds={secondsLeft} warning={warning} ariaLabel={t.remaining} />}
      </div>

      {isPractice && izbor && (
        <div id={izborId} className="mb-4 border-t border-glass-line pt-3">
          <CategoryChips
            category={category}
            onChange={(c) => {
              onCategoryChange(c);
              setIzbor(false);
            }}
            t={t}
          />
        </div>
      )}

      <ProgressBar
        current={position}
        total={positionTotal}
        label={`${isPractice ? t.question : t.pageLabel} ${position} / ${positionTotal}`}
        ariaLabel={t.progress}
      />
    </GlassPanel>
  );
}
