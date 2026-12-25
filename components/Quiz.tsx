"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { filterByCategory, type Category } from "@/lib/categories";
import {
  EXAM_MINUTES,
  EXAM_TIMER_ENABLED,
  EXAM_PAGE_COUNT,
  EXAM_PASS_POINTS,
  PENALTIES_ENABLED,
  PRACTICE_QUESTION_LIMIT,
} from "@/lib/config";
import {
  buildExam,
  byIds,
  examCards,
  examPoints,
  isHelperLang,
  ExamBuildError,
  type ExamSlot,
  isAnswerCorrect,
  loadQuestions,
  questionPoints,
  sample,
  shuffle,
} from "@/lib/questions";
import {
  clearPractice,
  loadBestExam,
  loadExams,
  loadPractice,
  saveBestExam,
  saveExam,
  savePractice,
  type BestExam,
  type PracticeState,
} from "@/lib/storage";
import { NAJMANJE_ODGOVORA, pregledSimulacija, type PregledSimulacija } from "@/lib/prosjekIspita";
import type {
  Answer,
  AnswerRecord,
  ChoiceQuestion,
  Mode,
  OptionKey,
  Question,
  Screen,
} from "@/lib/types";
import { buildScenarios, type SimScenario } from "@/lib/simulator";
import { ArrowLeft, Check, Flag, X } from "lucide-react";
import { useApp } from "./AppProvider";
import LangSwitch from "./LangSwitch";
import TemaSwitch from "./TemaSwitch";
import Controls from "./Controls";
import { LinkKazne } from "./PenaltyLoader";
import ExamBriefing from "./ExamBriefing";
import ExamPage, { examQuestionAnchor } from "./ExamPage";
import { ExamLanguageModal, ExamLanguageStrip } from "./ExamLanguageNotice";
import SimulatorShell from "./sim/SimulatorShell";
import { GamePage } from "./game/GameLoader";
import Landing from "./Landing";
import QuestionCard from "./QuestionCard";
import QuestionNav from "./QuestionNav";
import ResultCard from "./ResultCard";
import Button from "./ui/Button";
import GlassPanel from "./ui/GlassPanel";

interface QuizProps {
  /** Ugrađena verzija drži razmake manjim. */
  compact?: boolean;
  /** Pitanje za probu na početnoj (samo široki ekran); bez njega se ne crta. */
  primjer?: ChoiceQuestion;
}

export default function Quiz({ compact = false, primjer }: QuizProps) {
  // Jezik i „nazad na početak" dolaze iz konteksta — dijeli ih zaglavlje sa logom.
  const { lang, t, homeNonce, setLiteratureOpen } = useApp();

  const [screen, setScreen] = useState<Screen>("landing");
  const [mode, setMode] = useState<Mode>("vjezba");
  const [category, setCategory] = useState<Category>("sve");
  /** Vježbaju se greške sa posljednjeg ispita, pa kategorija ne važi. */
  const [mistakes, setMistakes] = useState(false);

  /** Baza se učitava tek kad korisnik pokrene režim — landing je odmah vidljiv. */
  const [allQuestions, setAllQuestions] = useState<Question[] | null>(null);
  const pendingLoad = useRef<Promise<Question[]> | null>(null);
  /** Sprječava dvostruko bodovanje ako tajmer okine dok se ekran već mijenja. */
  const finishedOnce = useRef(false);
  const [starting, setStarting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [pool, setPool] = useState<Question[]>([]);
  /**
   * Sastav ispita — po jedan unos za svako pitanje, sa segmentom i oznakom da
   * li je podpitanje. `pool` ostaje ravan niz pitanja da vježba i simulator ne
   * moraju znati ništa o segmentima.
   */
  const [examSlots, setExamSlots] = useState<ExamSlot[]>([]);
  const [scenarios, setScenarios] = useState<SimScenario[]>([]);
  const [index, setIndex] = useState(0);
  /** Otvorena stranica simulacije ispita (1-bazirana); vježba koristi `index`. */
  const [examPage, setExamPage] = useState(1);
  /**
   * Broj pitanja do kojeg treba skrolovati kad se stranica iscrta (skok iz
   * „Pregleda pitanja"); 0 = na vrh stranice testa.
   */
  const [scrollTarget, setScrollTarget] = useState<{ number: number } | null>(null);
  const examTopRef = useRef<HTMLDivElement>(null);
  const practiceTopRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [answers, setAnswers] = useState<Map<number, Answer>>(new Map());
  const [drafts, setDrafts] = useState<Map<number, string>>(new Map());
  const [timedOut, setTimedOut] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  /** Apsolutni trenutak isteka ispita (epoch ms) — vidi efekat tajmera niže. */
  const [deadline, setDeadline] = useState<number | null>(null);

  /** Kumulativni skor vježbe — preživljava premješavanje kad se krug završi. */
  const [practiceStats, setPracticeStats] = useState({ correct: 0, answered: 0 });

  const [best, setBest] = useState<BestExam | null>(null);
  const [simulacije, setSimulacije] = useState<PregledSimulacija | null>(null);
  const [saved, setSaved] = useState<PracticeState | null>(null);

  const isPractice = mode === "vjezba";
  const isSimulator = mode === "simulator";
  const isGame = mode === "igra";
  /** Igra otvorena karticom virtuelne vožnje: pravo u grad, bez spiska situacija. */
  const [igraGrad, setIgraGrad] = useState(false);

  // ── Upozorenje o jeziku ispita (EN/RU) ─────────────────────────────────────
  /**
   * Otvoreno upozorenje i šta se radi poslije potvrde. Na EN/RU vježba i ispit
   * kreću tek kad kandidat potvrdi; usred sesije potvrda samo zatvara modal.
   * Ništa se ne pamti — upozorenje ide pri svakom pokretanju.
   */
  const [languageNotice, setLanguageNotice] = useState<{ then: () => void } | null>(null);

  const withLanguageNotice = useCallback(
    (start: () => void) => {
      if (isHelperLang(lang)) setLanguageNotice({ then: start });
      else start();
    },
    [lang],
  );

  // ── Učitavanje zapamćenog stanja (samo na klijentu) ───────────────────────
  // Jezik čita LangProvider; ovdje se vraćaju rezultat i sačuvana vježba.
  useEffect(() => {
    setBest(loadBestExam());
    setSimulacije(pregledSimulacija(loadExams()));
    setSaved(loadPractice());
  }, []);

  /** Učitava bazu najviše jednom, bez obzira koliko puta se pozove. */
  const ensureQuestions = useCallback(async (): Promise<Question[]> => {
    if (allQuestions) return allQuestions;
    pendingLoad.current ??= loadQuestions();
    try {
      const qs = await pendingLoad.current;
      setAllQuestions(qs);
      return qs;
    } catch (err) {
      // Neuspjeh se ne pamti: inače bi svaki sljedeći pokušaj odmah vratio istu
      // grešku, i kad se mreža vrati, sve do osvježavanja stranice.
      pendingLoad.current = null;
      throw err;
    }
  }, [allQuestions]);

  const resetSession = useCallback(() => {
    setIndex(0);
    setExamPage(1);
    setScrollTarget(null);
    setExamSlots([]);
    setAnswers(new Map());
    setDrafts(new Map());
    setTimedOut(false);
    setPracticeStats({ correct: 0, answered: 0 });
    finishedOnce.current = false;
  }, []);

  // ── Pokretanje režima ─────────────────────────────────────────────────────
  const startPractice = useCallback(
    async (resume: PracticeState | null, izabrana: Category = "sve") => {
      setStarting(true);
      setLoadError(null);
      try {
        const qs = await ensureQuestions();
        resetSession();

        if (resume) {
          const restored = byIds(qs, resume.ids);
          // Ako se baza u međuvremenu promijenila, kreni iz početka.
          if (restored.length === resume.ids.length) {
            setCategory(resume.category);
            setMistakes(resume.mistakes === true);
            setPool(restored);
            setIndex(Math.min(resume.index, restored.length - 1));
            setPracticeStats({ correct: resume.correct, answered: resume.answered });
            setMode("vjezba");
            setSecondsLeft(null);
            setDeadline(null);
            setScreen("kviz");
            return;
          }
          clearPractice();
          setSaved(null);
        }

        setCategory(izabrana);
        setMistakes(false);
        setPool(sample(filterByCategory(qs, izabrana), PRACTICE_QUESTION_LIMIT));
        setMode("vjezba");
        setSecondsLeft(null);
        setDeadline(null);
        setScreen("kviz");
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : "Nepoznata greška.");
      } finally {
        setStarting(false);
      }
    },
    [ensureQuestions, resetSession],
  );

  /** Vježba samo onih pitanja koja na ispitu nijesu riješena tačno. */
  const startMistakes = useCallback(
    (questions: readonly Question[]) => {
      resetSession();
      setCategory("sve");
      setMistakes(true);
      setPool(shuffle(questions));
      setMode("vjezba");
      setSecondsLeft(null);
      setDeadline(null);
      setScreen("kviz");
    },
    [resetSession],
  );

  const startSimulator = useCallback(async () => {
    setStarting(true);
    setLoadError(null);
    try {
      const qs = await ensureQuestions();
      resetSession();
      setScenarios(buildScenarios(qs));
      setMode("simulator");
      setSecondsLeft(null);
      setDeadline(null);
      setScreen("kviz");
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Nepoznata greška.");
    } finally {
      setStarting(false);
    }
  }, [ensureQuestions, resetSession]);

  /**
   * Igra ne treba bazu pitanja — raskrsnice i scenariji su u kodu, pa se ekran
   * mijenja odmah, bez učitavanja i bez `starting`.
   */
  const startGame = useCallback((grad = false) => {
    setLoadError(null);
    setIgraGrad(grad);
    resetSession();
    setMode("igra");
    setSecondsLeft(null);
    setDeadline(null);
    setScreen("kviz");
  }, [resetSession]);

  /**
   * Sastavlja ispit i vodi na uputstvo. Test se izvlači **prije** uputstva, pa
   * nedostatak pitanja u bazi (`ExamBuildError`) izlazi odmah, a ne poslije
   * uputstva.
   */
  const prepareExam = useCallback(async () => {
    setStarting(true);
    setLoadError(null);
    try {
      const qs = await ensureQuestions();
      resetSession();
      const slots = buildExam(qs);
      setExamSlots(slots);
      setPool(slots.map((slot) => slot.question));
      setMode("simulacija");
      setSecondsLeft(null);
      setDeadline(null);
      setScreen("uputstvo");
    } catch (err) {
      setLoadError(
        err instanceof ExamBuildError
          ? `Ispit nije moguće sastaviti: ${err.message}`
          : err instanceof Error
            ? err.message
            : "Nepoznata greška.",
      );
    } finally {
      setStarting(false);
    }
  }, [ensureQuestions, resetSession]);

  /** Pokreće već sastavljen ispit — zove se sa uputstva, poslije potvrde. */
  const startExam = useCallback(() => {
    if (EXAM_TIMER_ENABLED) {
      setDeadline(Date.now() + EXAM_MINUTES * 60 * 1000);
      setSecondsLeft(EXAM_MINUTES * 60);
    } else {
      setDeadline(null);
      setSecondsLeft(null);
    }
    setScreen("kviz");
  }, []);

  // ── Promjena kategorije u toku vježbe ─────────────────────────────────────
  const changeCategory = useCallback(
    (next: Category) => {
      setCategory(next);
      setMistakes(false);
      if (screen === "kviz" && isPractice && allQuestions) {
        resetSession();
        setPool(sample(filterByCategory(allQuestions, next), PRACTICE_QUESTION_LIMIT));
      }
    },
    [screen, isPractice, allQuestions, resetSession],
  );

  // ── Bodovani zapisi ───────────────────────────────────────────────────────
  const records = useMemo(() => {
    // Na ispitu bodovi idu po mjestu na testu, u vježbi iz kataloga.
    const slotPoints = new Map(examSlots.map((s) => [s.question.id, s.points]));
    const map = new Map<number, AnswerRecord>();
    for (const q of pool) {
      const answer = answers.get(q.id);
      if (!answer) continue;
      const correct = isAnswerCorrect(q, answer);
      map.set(q.id, {
        questionId: q.id,
        answer,
        correct,
        points: correct ? (slotPoints.get(q.id) ?? questionPoints(q)) : 0,
      });
    }
    return map;
  }, [pool, answers, examSlots]);

  /** Zaključuje ispit, boduje i pamti rezultat. */
  const finishExam = useCallback(
    (viaTimeout: boolean) => {
      if (finishedOnce.current) return;
      finishedOnce.current = true;

      const max = examPoints(examSlots);
      const scored = pool.reduce((s, q) => s + (records.get(q.id)?.points ?? 0), 0);
      const percent = max > 0 ? Math.round((scored / max) * 100) : 0;
      saveBestExam({ percent, scored, max, passed: scored >= EXAM_PASS_POINTS });
      setBest(loadBestExam());
      if (records.size >= NAJMANJE_ODGOVORA) setSimulacije(pregledSimulacija(saveExam(scored)));
      if (viaTimeout) setTimedOut(true);
      setSecondsLeft(null);
      setDeadline(null);
      setScreen("rezultat");
    },
    [pool, records, examSlots],
  );

  // ── Tajmer ispita ─────────────────────────────────────────────────────────
  const finishRef = useRef(finishExam);
  finishRef.current = finishExam;

  /**
   * Preostalo vrijeme se računa iz apsolutnog roka, a NE oduzimanjem po otkucaju
   * intervala: browseri prigušuju setInterval u pozadinskim tabovima (i do jednom
   * u minutu), pa bi brojanje otkucaja dalo kandidatu znatno više od zadatog vremena.
   * Ovako sat ostaje tačan i sam se ispravi kad se tab vrati u prvi plan.
   */
  useEffect(() => {
    if (screen !== "kviz" || mode !== "simulacija" || deadline === null) return;

    const tick = () => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining === 0) finishRef.current(true);
    };

    tick();
    const id = window.setInterval(tick, 500);
    const onVisible = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [screen, mode, deadline]);

  // ── Pamćenje vježbe ───────────────────────────────────────────────────────
  useEffect(() => {
    if (screen !== "kviz" || !isPractice || pool.length === 0) return;
    savePractice({
      category,
      ids: pool.map((q) => q.id),
      index,
      correct: practiceStats.correct,
      answered: practiceStats.answered,
      mistakes,
    });
  }, [screen, isPractice, pool, index, category, practiceStats, mistakes]);

  // ── Odgovaranje ───────────────────────────────────────────────────────────
  const current = pool[index];
  const currentAnswer = current ? answers.get(current.id) : undefined;
  const revealed = isPractice && currentAnswer !== undefined;
  const currentCorrect =
    current && currentAnswer ? isAnswerCorrect(current, currentAnswer) : false;

  const recordAnswer = useCallback(
    (question: Question, answer: Answer) => {
      const isFirstAnswer = !answers.has(question.id);
      setAnswers((prev) => new Map(prev).set(question.id, answer));

      if (isPractice && isFirstAnswer) {
        const correct = isAnswerCorrect(question, answer);
        setPracticeStats((prev) => ({
          correct: prev.correct + (correct ? 1 : 0),
          answered: prev.answered + 1,
        }));
      }
    },
    [answers, isPractice],
  );

  /** Izbor odgovora u vježbi — odmah se otkriva tačan odgovor. */
  const handleSelectOption = useCallback(
    (key: OptionKey) => {
      if (!current || revealed) return;
      recordAnswer(current, { kind: "choice", value: key });
    },
    [current, revealed, recordAnswer],
  );

  /** Odgovor na ispitu — može se mijenjati sve do predaje. */
  const handleExamAnswer = useCallback(
    (question: Question, answer: Answer) => recordAnswer(question, answer),
    [recordAnswer],
  );

  /**
   * Unos redoslijeda na ispitu se pamti u hodu, bez potvrde. Obrisan unos
   * vraća pitanje u „bez odgovora", da pregled pitanja ne laže.
   */
  const handleExamOrdering = useCallback(
    (question: Question, value: string) => {
      setDrafts((prev) => new Map(prev).set(question.id, value));
      if (value.trim() === "") {
        setAnswers((prev) => {
          const next = new Map(prev);
          next.delete(question.id);
          return next;
        });
      } else {
        recordAnswer(question, { kind: "ordering", value });
      }
    },
    [recordAnswer],
  );

  /** Otvara stranicu testa i skroluje na njen vrh ili do traženog pitanja. */
  const openExamPage = useCallback((page: number, number = 0) => {
    setExamPage(Math.min(Math.max(page, 1), EXAM_PAGE_COUNT));
    setScrollTarget({ number });
  }, []);

  // Skrol tek kad je nova stranica iscrtana — prije toga cilj ne postoji u DOM-u.
  useEffect(() => {
    if (!scrollTarget) return;
    const el =
      scrollTarget.number > 0
        ? document.getElementById(examQuestionAnchor(scrollTarget.number))
        : examTopRef.current;
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
    setScrollTarget(null);
  }, [scrollTarget, examPage]);

  /**
   * Prelazak na EN/RU usred vježbe ili ispita: upozorenje jednom, kao
   * obavještenje. Tajmer teče dalje i odgovori ostaju — modal samo prekrije
   * ekran dok se ne potvrdi.
   */
  const prevLang = useRef(lang);
  useEffect(() => {
    if (prevLang.current === lang) return;
    prevLang.current = lang;
    const inSession = screen === "kviz" && (mode === "vjezba" || mode === "simulacija");
    if (inSession && isHelperLang(lang)) setLanguageNotice({ then: () => {} });
  }, [lang, screen, mode]);

  // Svaki ekran kreće od vrha: dugmad za prelaz često stoje nisko na strani.
  const prevScreen = useRef(screen);
  useEffect(() => {
    if (prevScreen.current === screen) return;
    prevScreen.current = screen;
    // U iframe-u se skroluje roditeljska strana, pa tamo cilja sam blok kviza.
    if (compact) rootRef.current?.scrollIntoView({ block: "start" });
    else window.scrollTo({ top: 0 });
  }, [screen, compact]);

  /** Unos redoslijeda u vježbi — odgovor je tek potvrda (`handleOrderingSubmit`). */
  const handleOrderingChange = useCallback(
    (value: string) => {
      if (!current || revealed) return;
      setDrafts((prev) => new Map(prev).set(current.id, value));
    },
    [current, revealed],
  );

  const handleOrderingSubmit = useCallback(() => {
    if (!current || revealed) return;
    const value = drafts.get(current.id) ?? "";
    if (value.trim() === "") return;
    recordAnswer(current, { kind: "ordering", value });
  }, [current, revealed, drafts, recordAnswer]);

  /** Vježba je neograničena: kad se krug završi, pitanja se premiješaju iz početka. */
  const handleNext = useCallback(() => {
    // Dugme stoji pri dnu ekrana, pa sljedeće pitanje mora krenuti od svog vrha.
    const vrh = practiceTopRef.current;
    if (vrh && vrh.getBoundingClientRect().top < 0) vrh.scrollIntoView({ block: "start" });
    if (index + 1 < pool.length) {
      setIndex(index + 1);
      return;
    }
    setPool((prev) => shuffle(prev));
    setIndex(0);
    setAnswers(new Map());
    setDrafts(new Map());
  }, [index, pool.length]);

  // ── Povratak na landing ───────────────────────────────────────────────────
  const backToLanding = useCallback(() => {
    // Potvrda samo za ispit u toku — vježba i simulator se ne gube.
    if (screen === "kviz" && mode === "simulacija" && answers.size > 0) {
      if (!window.confirm(t.confirmLeaveExam)) return;
    }
    setSecondsLeft(null);
    setDeadline(null);
    setScreen("landing");
    setSaved(loadPractice());
    setBest(loadBestExam());
    setSimulacije(pregledSimulacija(loadExams()));
  }, [screen, mode, answers.size, t.confirmLeaveExam]);

  // Klik na logo u zaglavlju vraća na landing, uz istu potvrdu kao dugme Nazad.
  const backRef = useRef(backToLanding);
  backRef.current = backToLanding;
  useEffect(() => {
    if (homeNonce === 0) return; // početna vrijednost, ne reaguj na montiranje
    backRef.current();
  }, [homeNonce]);

  // ── Prikaz ────────────────────────────────────────────────────────────────
  const answeredIds = useMemo(
    () => new Set([...answers.keys()]),
    [answers],
  );
  const answeredInPool = pool.filter((q) => answers.has(q.id)).length;
  // Uputstvo i ispit izlaze iz uske kolone; „Nazad" ide sa njima, da lijeva ivica bude ista.
  const siroko = screen === "uputstvo" || (screen === "kviz" && !isPractice && !isSimulator && !isGame);

  return (
    <div
      ref={rootRef}
      className={`${compact ? "space-y-4" : "space-y-5"} ${screen === "landing" ? "" : "mx-auto w-full max-w-3xl"}`}
    >
      {/*
        Gornja traka. Na sajtu jezik, literatura i kazne stoje u zaglavlju, pa
        ovdje ostaje samo „Nazad". Ugrađena verzija (/embed) nema zaglavlje, pa
        traka tamo nosi i jezik i linkove.
      */}
      {(compact || screen !== "landing") && (
        <div className={`flex flex-wrap items-center gap-y-2 ${compact ? "gap-x-3" : "gap-x-5"} ${siroko ? "exam-wide" : ""}`}>
          {screen !== "landing" && (
            <button
              type="button"
              onClick={backToLanding}
              className="group inline-flex min-h-11 items-center gap-2 font-display text-[0.6875rem] font-semibold tracking-[var(--tracking-caps)] text-text-muted uppercase transition-colors hover:text-text"
            >
              <ArrowLeft
                aria-hidden="true"
                strokeWidth={1.5}
                className="h-4 w-4 transition-transform duration-200 group-hover:-translate-x-0.5"
              />
              {t.back}
            </button>
          )}

          {compact && (
            <>
              {/* Spisak kazni; link izostaje kad je prikaz isključen ili kad nema
                  nijedne potvrđene kazne. */}
              <div className="ml-auto flex items-center gap-5">
                {PENALTIES_ENABLED && <LinkKazne t={t} noviTab />}
                <button
                  type="button"
                  onClick={() => setLiteratureOpen(true)}
                  className="inline-flex min-h-11 items-center font-display text-[0.6875rem] font-semibold tracking-[var(--tracking-caps)] text-text-muted uppercase transition-colors hover:text-text"
                >
                  {t.literature}
                </button>
              </div>
              {/* Jezik i tema zajedno: kad ne stanu u red, prelaze zajedno. */}
              <div className="flex flex-none items-center gap-2">
                <LangSwitch />
                <TemaSwitch />
              </div>
            </>
          )}
        </div>
      )}

      {loadError && (
        <GlassPanel role="alert" className="border-err-line">
          <h2 className="mb-1 text-lg font-bold text-err">{t.loadErrorTitle}</h2>
          <p className="text-sm text-text-muted">{loadError}</p>
        </GlassPanel>
      )}

      {screen === "landing" && (
        <Landing
          t={t}
          lang={lang}
          primjer={primjer}
          onStartPractice={(c) => withLanguageNotice(() => void startPractice(null, c))}
          onResumePractice={() => withLanguageNotice(() => void startPractice(saved))}
          onStartExam={() => void prepareExam()}
          onStartSimulator={() => void startSimulator()}
          onStartGame={() => startGame()}
          // Ugrađena verzija je okvir visok koliko sadržaj, pa bi volan bio ispod
          // ekrana: vožnja se tamo otvara u novoj kartici, preko cijelog ekrana.
          onStartGrad={() => {
            if (compact) window.open(`/igra?grad=1&jezik=${lang}`, "_blank", "noopener");
            else startGame(true);
          }}
          saved={saved}
          best={best}
          simulacije={simulacije}
          starting={starting}
        />
      )}

      {/* Uputstvo se čita prije svake simulacije — i prve i svake sljedeće. */}
      {screen === "uputstvo" && (
        <div className="exam-wide">
          <ExamBriefing
            t={t}
            lang={lang}
            onStart={() => withLanguageNotice(startExam)}
            starting={starting}
          />
        </div>
      )}

      {screen === "kviz" && isSimulator && (
        <SimulatorShell photoScenarios={scenarios} t={t} lang={lang} />
      )}

      {screen === "kviz" && isGame && <GamePage showLanguage={false} izlazIzGrada={igraGrad ? backToLanding : undefined} />}

      {screen === "kviz" && !isSimulator && !isGame && (
        <div ref={practiceTopRef} className={`scroll-mt-2 space-y-4 ${siroko ? "exam-wide" : ""}`}>
          <Controls
            mode={mode}
            category={mistakes ? null : category}
            onCategoryChange={changeCategory}
            position={isPractice ? index + 1 : examPage}
            positionTotal={isPractice ? pool.length : EXAM_PAGE_COUNT}
            poolSize={pool.length}
            correctCount={practiceStats.correct}
            answeredCount={isPractice ? practiceStats.answered : answeredInPool}
            secondsLeft={secondsLeft}
            t={t}
          />

          {isPractice ? (
            pool.length === 0 ? (
              <GlassPanel>
                <p className="text-sm text-text-muted">{t.noQuestions}</p>
              </GlassPanel>
            ) : current ? (
              <>
                <ExamLanguageStrip lang={lang} />

                <QuestionCard
                  key={current.id}
                  question={current}
                  selected={currentAnswer?.kind === "choice" ? currentAnswer.value : null}
                  orderingValue={drafts.get(current.id) ?? ""}
                  revealed={revealed}
                  correct={currentCorrect}
                  showOrderingSubmit
                  onSelectOption={handleSelectOption}
                  onOrderingChange={handleOrderingChange}
                  onOrderingSubmit={handleOrderingSubmit}
                  t={t}
                  lang={lang}
                />

                {/* Ishod i „Sljedeće" ostaju pri dnu ekrana čim je odgovor dat. */}
                {revealed && (
                  <div className={`sticky bottom-0 z-20 flex items-center justify-between gap-3 border-t border-glass-line bg-surface pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-soft sm:bottom-3 sm:mx-0 sm:rounded-xl sm:border sm:px-5 sm:pb-3 ${compact ? "-mx-3 px-3" : "-mx-4 px-4"}`}>
                    <p
                      className={`flex min-w-0 items-center gap-2 font-display text-sm leading-tight font-bold sm:text-base ${
                        currentCorrect ? "text-ok" : "text-err"
                      }`}
                      role="status"
                    >
                      {currentCorrect ? (
                        <Check aria-hidden="true" strokeWidth={2} className="h-5 w-5 flex-none" />
                      ) : (
                        <X aria-hidden="true" strokeWidth={2} className="h-5 w-5 flex-none" />
                      )}
                      <span className="sm:hidden">{currentCorrect ? t.correctAnswerLabel : t.reviewWrong}</span>
                      <span className="hidden sm:inline">{currentCorrect ? t.correctFeedback : t.wrongFeedback}</span>
                    </p>
                    <Button size="md" onClick={handleNext} className="max-w-[64%] flex-none">
                      {index + 1 < pool.length ? t.next : t.newRound}
                    </Button>
                  </div>
                )}
              </>
            ) : null
          ) : (
            <>
              {/* Simulacija ispita: stranica po stranica, kao pravi test. */}
              <div ref={examTopRef} className="scroll-mt-28">
                <ExamLanguageStrip lang={lang} />
              </div>

              <ExamPage
                key={examPage}
                cards={examCards(examSlots, examPage)}
                answers={answers}
                drafts={drafts}
                onAnswer={handleExamAnswer}
                onOrderingChange={handleExamOrdering}
                t={t}
                lang={lang}
              />

              {/* Na uskom ekranu listanje dijeli red, a predaja ide punom širinom ispod. */}
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  variant="secondary"
                  size="md"
                  icon={<ArrowLeft aria-hidden="true" strokeWidth={1.75} />}
                  onClick={() => openExamPage(examPage - 1)}
                  disabled={examPage === 1}
                  className="flex-1 sm:flex-none"
                >
                  {t.prevPage}
                </Button>

                {examPage < EXAM_PAGE_COUNT && (
                  <Button size="md" onClick={() => openExamPage(examPage + 1)} className="flex-1 sm:flex-none">
                    {t.nextPage}
                  </Button>
                )}

                {/* Na zadnjoj stranici nema „Sljedeće", pa predaja postaje glavna radnja. */}
                <Button
                  variant={examPage === EXAM_PAGE_COUNT ? "primary" : "secondary"}
                  size="md"
                  arrow={false}
                  icon={<Flag aria-hidden="true" strokeWidth={1.75} />}
                  onClick={() => finishExam(false)}
                  className="basis-full sm:ml-auto sm:basis-auto"
                >
                  {t.finishExam}
                </Button>
              </div>

              <QuestionNav
                slots={examSlots}
                answeredIds={answeredIds}
                currentPage={examPage}
                onJump={(slot) => openExamPage(slot.page, slot.number)}
                t={t}
              />
            </>
          )}
        </div>
      )}

      {screen === "rezultat" && (
        <ResultCard
          questions={pool}
          slots={examSlots}
          records={records}
          timedOut={timedOut}
          simulacije={simulacije}
          onPracticeMistakes={(qs) => withLanguageNotice(() => startMistakes(qs))}
          onRestart={() => void prepareExam()}
          onBackToLanding={backToLanding}
          onOpenLiterature={() => setLiteratureOpen(true)}
          t={t}
          lang={lang}
        />
      )}


      {languageNotice && (
        <ExamLanguageModal
          lang={lang}
          onConfirm={() => {
            const { then } = languageNotice;
            setLanguageNotice(null);
            then();
          }}
        />
      )}
    </div>
  );
}
