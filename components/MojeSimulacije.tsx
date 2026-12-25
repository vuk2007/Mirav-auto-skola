import { EXAM_PASS_POINTS, EXAM_TOTAL_POINTS } from "@/lib/config";
import type { Dict, Lang } from "@/lib/i18n";
import { PROSJEK_OD, jePolozena, type PregledSimulacija } from "@/lib/prosjekIspita";
import GlassPanel from "./ui/GlassPanel";
import SectionLabel from "./ui/SectionLabel";

const OZNAKA = "font-display text-[0.6875rem] font-semibold tracking-[var(--tracking-label)] uppercase text-text-muted";

/** „24. 12." — bez imena mjeseci, da ne zavisi od jezika i browsera. */
const dan = (iso: string) => {
  const d = new Date(iso);
  return `${d.getDate()}. ${d.getMonth() + 1}.`;
};

/**
 * Prosjek posljednjih simulacija, na početnoj i na rezultatu. Kandidat ga
 * pokazuje instruktoru, koji po njemu procjenjuje da li je spreman za ispit.
 */
export default function MojeSimulacije({ pregled, t, lang }: { pregled: PregledSimulacija; t: Dict; lang: Lang }) {
  const { prosjek, polozeno, od, ukupno, posljednje } = pregled;
  const broj = lang === "en" ? String(prosjek) : String(prosjek).replace(".", ",");
  return (
    <GlassPanel as="section" aria-label={t.simsTitle}>
      <SectionLabel as="h2">{t.simsTitle}</SectionLabel>
      <dl className="mt-5 flex flex-wrap items-start gap-x-8 gap-y-4">
        <div>
          <dt className={OZNAKA}>{t.simsAverage}</dt>
          <dd className={`tabular mt-1 font-display text-3xl font-extrabold ${jePolozena(prosjek) ? "text-ok" : "text-err"}`}>
            {broj}
            <span className="text-lg text-text-muted">/{EXAM_TOTAL_POINTS}</span>
          </dd>
        </div>
        <div>
          <dt className={OZNAKA}>{t.passed}</dt>
          <dd className="tabular mt-1 font-display text-3xl font-extrabold">
            {polozeno}
            <span className="text-lg text-text-muted">/{od}</span>
          </dd>
        </div>
        <div>
          <dt className={OZNAKA}>{t.simsTotal}</dt>
          <dd className="tabular mt-1 font-display text-3xl font-extrabold">{ukupno}</dd>
        </div>
      </dl>
      <ol className="mt-5 grid grid-cols-5 gap-2" aria-label={t.simsLast}>
        {posljednje.map((s) => (
          <li key={s.date} className="rounded-md border border-glass-line px-1 py-2 text-center">
            <span className={`tabular block font-display text-lg leading-tight font-bold ${jePolozena(s.scored) ? "text-ok" : "text-err"}`}>
              {s.scored}
            </span>
            <span className="tabular block text-xs text-text-muted">{dan(s.date)}</span>
            <span className="sr-only">{jePolozena(s.scored) ? t.passed : t.failed}</span>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-xs leading-relaxed text-text-muted">
        {t.simsNote
          .replace("{n}", String(PROSJEK_OD))
          .replace("{pass}", String(EXAM_PASS_POINTS))
          .replace("{max}", String(EXAM_TOTAL_POINTS))}
      </p>
    </GlassPanel>
  );
}
