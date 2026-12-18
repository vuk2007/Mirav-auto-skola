"use client";

import { CATEGORIES, type Category } from "@/lib/categories";
import type { Dict } from "@/lib/i18n";

/**
 * Kategorije pitanja kao red chipova.
 *
 * U vježbi su izbor: `category` je izabrana (ili `null` ako nijedna nije) i
 * ima plavu ivicu. Na početnoj se `category` izostavlja: tada su obična dugmad
 * koja odmah pokreću vježbu, a „Sve" se ne nudi jer to radi kartica Vježba.
 */
export default function CategoryChips({
  category,
  onChange,
  disabled = false,
  t,
}: {
  category?: Category | null;
  onChange: (c: Category) => void;
  disabled?: boolean;
  t: Dict;
}) {
  const izbor = category !== undefined;
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={t.categoryLabel}>
      {CATEGORIES.filter((c) => izbor || c.value !== "sve").map((c) => (
        <button
          key={c.value}
          type="button"
          onClick={() => onChange(c.value)}
          disabled={disabled}
          aria-pressed={izbor ? category === c.value : undefined}
          className={`min-h-11 rounded-full border px-4 font-display text-[0.75rem] font-semibold tracking-[0.06em] uppercase transition-colors duration-200 ${
            category === c.value
              ? "border-accent-2 bg-accent-soft text-text"
              : "border-glass-line text-text-muted hover:border-glass-line-strong hover:text-text"
          }`}
        >
          {t[c.key]}
        </button>
      ))}
    </div>
  );
}
