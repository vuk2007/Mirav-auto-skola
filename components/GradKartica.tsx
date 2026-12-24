"use client";

import Image from "next/image";
import { ArrowRight } from "lucide-react";
import type { Dict } from "@/lib/i18n";

/**
 * Ulaz u virtuelnu vožnju kroz Podgoricu: posebna kartica sa kadrom iz igre, na
 * početnoj i na vrhu stranice igre. Klik bilo gdje na njoj otvara vožnju, a
 * dugme nosi natpis radnje. Raspored prati širinu mjesta na kojem stoji
 * (container queries): slika je gore, a kad ima širine, desno.
 */
export default function GradKartica({ t, onClick, disabled = false }: { t: Dict; onClick: () => void; disabled?: boolean }) {
  return (
    <section
      aria-label={t.gradTitle}
      className="@container group relative overflow-hidden rounded-xl border border-accent-line bg-glass transition-[background,border-color] duration-200 ease-[var(--ease-izlaz)] hover:border-accent-2 hover:bg-glass-strong"
    >
      <div className="flex flex-col @lg:flex-row-reverse">
        <div className="relative h-36 flex-none overflow-hidden @lg:h-auto @lg:w-[42%]">
          <Image
            src="/igra/podgorica.jpg"
            alt=""
            fill
            sizes="(min-width: 640px) 300px, 100vw"
            className="object-cover transition-transform duration-500 ease-[var(--ease-izlaz)] motion-safe:group-hover:scale-[1.03]"
          />
        </div>
        <div className="flex min-w-0 flex-1 flex-col items-start p-5">
          <h2 className="font-display text-lg leading-snug font-bold">{t.gradTitle}</h2>
          <p className="mt-2 text-sm leading-relaxed text-text-muted">{t.gradDesc}</p>
          <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            className="mt-4 inline-flex min-h-11 items-center gap-3 text-left font-display text-[0.8125rem] font-bold tracking-[var(--tracking-caps)] text-accent-2 uppercase after:absolute after:inset-0 after:rounded-xl disabled:opacity-60"
          >
            {t.gradStart}
            <ArrowRight
              aria-hidden="true"
              strokeWidth={1.75}
              className="h-5 w-5 flex-none transition-transform duration-200 ease-[var(--ease-izlaz)] group-hover:translate-x-1"
            />
          </button>
        </div>
      </div>
    </section>
  );
}
