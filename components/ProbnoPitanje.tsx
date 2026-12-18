"use client";

import Image from "next/image";
import { useState } from "react";
import { imageSize } from "@/lib/imageSizes";
import type { Dict, Lang } from "@/lib/i18n";
import { bilingualOption, bilingualText } from "@/lib/questions";
import { OPTION_KEYS, type ChoiceQuestion, type OptionKey } from "@/lib/types";
import BilingualText from "./BilingualText";
import OptionButton from "./OptionButton";
import GlassPanel from "./ui/GlassPanel";
import SectionLabel from "./ui/SectionLabel";

/**
 * Pravo pitanje iz baze na početnoj: posjetilac odmah vidi kako vježba radi.
 * Ništa se ne boduje i ne pamti. Pitanje stiže sa servera (app/page.tsx), pa
 * se cijela baza zbog njega ne učitava.
 */
export default function ProbnoPitanje({ pitanje, t, lang }: { pitanje: ChoiceQuestion; t: Dict; lang: Lang }) {
  const [izabran, setIzabran] = useState<OptionKey | null>(null);
  const [w, h] = pitanje.image ? imageSize(pitanje.image) : [0, 0];

  return (
    <GlassPanel as="section" aria-label={t.tryQuestion}>
      <SectionLabel className="mb-4">{t.tryQuestion}</SectionLabel>
      <h2 className="font-display text-lg leading-snug font-semibold tracking-[-0.01em]">
        <BilingualText text={bilingualText(pitanje, lang)} />
      </h2>
      {pitanje.image && (
        <div className="mt-4 flex justify-center overflow-hidden rounded-lg border border-glass-line bg-white p-2">
          <Image
            src={`/web_images/${pitanje.image}`}
            alt=""
            width={w}
            height={h}
            loading="lazy"
            sizes={`${w}px`}
            style={{ maxWidth: w }}
            className="h-auto w-full object-contain"
          />
        </div>
      )}
      <div className="mt-4 space-y-2.5">
        {OPTION_KEYS.map((key) => (
          <OptionButton
            key={key}
            optionKey={key}
            text={bilingualOption(pitanje, key, lang)}
            selected={izabran === key}
            revealed={izabran !== null}
            isCorrect={pitanje.correct === key}
            disabled={izabran !== null}
            onSelect={setIzabran}
            t={t}
          />
        ))}
      </div>
    </GlassPanel>
  );
}
