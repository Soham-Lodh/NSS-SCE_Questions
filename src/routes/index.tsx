import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  ChevronRight,
  Clock3,
  Layers3,
  Loader2,
  RefreshCw,
  Sparkles,
  TimerReset,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { getBoardData } from "@/lib/board.functions";
import type {
  Category,
  CategoryDeck,
  Question,
  Session,
  SessionMap,
} from "@/frontend/types";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "NSS SCE Panelist Deck" },
      {
        name: "description",
        content:
          "A premium panelist question board for NSS SCE with category switching, live countdowns, and configurable timers.",
      },
      { property: "og:title", content: "NSS SCE Panelist Deck" },
      {
        property: "og:description",
        content:
          "A polished question board for panelists with category-based navigation and live timing.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "icon", href: "/NSS-Logo.webp", type: "image/webp" },
      { rel: "apple-touch-icon", href: "/NSS-Logo.webp" },
    ],
  }),
  component: Index,
});

const DEFAULT_TIMER_SECONDS = 150;
const MIN_TIMER_SECONDS = 15;

function shuffle<T>(input: T[]): T[] {
  const arr = [...input];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const value = arr[i];
    arr[i] = arr[j] as T;
    arr[j] = value;
  }
  return arr;
}

function fmt(seconds: number) {
  const safe = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(safe / 60);
  const rest = safe % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

function buildDecks(
  categories: Category[],
  questions: Question[],
  reshuffleSeed: number,
): CategoryDeck[] {
  void reshuffleSeed;

  return categories
    .map((category) => {
      const pool = questions.filter((question) => question.category_id === category.id);
      if (!pool.length) return null;

      const take = Math.min(category.questions_to_display, pool.length);
      if (take < 1) return null;

      return {
        categoryId: category.id,
        categoryName: category.category_name,
        questions: shuffle(pool).slice(0, take),
      };
    })
    .filter((deck): deck is CategoryDeck => Boolean(deck));
}

function getSessionElapsed(session: Session, nowMs: number) {
  return session.elapsedMs + (session.runningSince ? nowMs - session.runningSince : 0);
}

function startSession(nowMs: number): Session {
  return {
    index: 0,
    elapsedMs: 0,
    runningSince: nowMs,
  };
}

function Index() {
  const fetchBoardData = useServerFn(getBoardData);
  const [categories, setCategories] = useState<Category[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [roundKey, setRoundKey] = useState(0);
  const [sessions, setSessions] = useState<SessionMap>({});
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null);
  const [timerSeconds, setTimerSeconds] = useState(DEFAULT_TIMER_SECONDS);
  const [timerDraft, setTimerDraft] = useState(String(DEFAULT_TIMER_SECONDS));
  const [now, setNow] = useState(() => Date.now());
  const [finished, setFinished] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchBoardData();
      setCategories(data.categories ?? []);
      setQuestions(data.questions ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load questions.");
    } finally {
      setLoading(false);
    }
  }, [fetchBoardData]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => window.clearInterval(id);
  }, []);

  const decks = useMemo(
    () => buildDecks(categories, questions, roundKey),
    [categories, questions, roundKey],
  );
  const deckMap = useMemo(
    () => new Map(decks.map((deck) => [deck.categoryId, deck] as const)),
    [decks],
  );

  const activeDeck = activeCategoryId ? (deckMap.get(activeCategoryId) ?? null) : null;
  const activeSession = activeCategoryId ? sessions[activeCategoryId] : undefined;
  const currentIndex = activeSession?.index ?? 0;
  const currentQuestion = activeDeck?.questions[currentIndex] ?? null;
  const currentCategoryPosition = activeDeck
    ? decks.findIndex((deck) => deck.categoryId === activeDeck.categoryId)
    : -1;
  const remainingMs =
    currentQuestion && activeSession ? Math.max(0, timerSeconds * 1000 - getSessionElapsed(activeSession, now)) : 0;
  const remainingSeconds = currentQuestion ? Math.max(0, Math.ceil(remainingMs / 1000)) : 0;
  const progressPct = currentQuestion
    ? Math.max(0, Math.min(100, (remainingMs / (timerSeconds * 1000)) * 100))
    : 0;

  useEffect(() => {
    if (!decks.length) {
      setSessions({});
      setActiveCategoryId(null);
      setFinished(false);
      return;
    }

    const firstCategoryId = decks[0].categoryId;
    const nowMs = Date.now();
    setSessions({
      [firstCategoryId]: startSession(nowMs),
    });
    setActiveCategoryId(firstCategoryId);
    setFinished(false);
  }, [decks]);

  const findNextAvailableDeck = useCallback(
    (fromCategoryId: string, currentSessions: SessionMap) => {
      const startIndex = decks.findIndex((deck) => deck.categoryId === fromCategoryId);
      if (startIndex === -1) return null;

      for (let offset = 1; offset <= decks.length; offset += 1) {
        const deck = decks[(startIndex + offset) % decks.length];
        const session = currentSessions[deck.categoryId];
        if (!session) return deck;
        if (session.index + 1 < deck.questions.length) return deck;
      }

      return null;
    },
    [decks],
  );

  const activateCategory = useCallback(
    (categoryId: string) => {
      const deck = deckMap.get(categoryId);
      if (!deck) return;

      const nowMs = Date.now();
      setFinished(false);
      setSessions((current) => {
        const next = { ...current };
        if (activeCategoryId && activeCategoryId !== categoryId) {
          const activeSessionNow = next[activeCategoryId];
          if (activeSessionNow?.runningSince !== null) {
            next[activeCategoryId] = {
              ...activeSessionNow,
              elapsedMs: getSessionElapsed(activeSessionNow, nowMs),
              runningSince: null,
            };
          }
        }

        const targetSession = next[categoryId] ?? startSession(nowMs);
        next[categoryId] = {
          ...targetSession,
          runningSince: targetSession.runningSince ?? nowMs,
        };
        return next;
      });
      setActiveCategoryId(categoryId);
    },
    [activeCategoryId, deckMap],
  );

  const advanceCurrentQuestion = useCallback(() => {
    if (!activeCategoryId) return;

    const activeDeckIndex = decks.findIndex((deck) => deck.categoryId === activeCategoryId);
    if (activeDeckIndex === -1) return;

    const activeDeck = decks[activeDeckIndex];
    const nowMs = Date.now();
    const activeSessionNow = sessions[activeCategoryId] ?? startSession(nowMs);

    if (activeSessionNow.index + 1 < activeDeck.questions.length) {
      setFinished(false);
      setSessions((current) => ({
        ...current,
        [activeCategoryId]: {
          index: activeSessionNow.index + 1,
          elapsedMs: 0,
          runningSince: nowMs,
        },
      }));
      return;
    }

    const nextDeck = findNextAvailableDeck(activeCategoryId, sessions);
    if (!nextDeck) {
      setFinished(true);
      return;
    }

    activateCategory(nextDeck.categoryId);
  }, [activateCategory, activeCategoryId, decks, findNextAvailableDeck, sessions]);

  useEffect(() => {
    if (loading || finished || !currentQuestion || !activeSession) return;
    if (remainingSeconds > 0) return;

    const timeout = window.setTimeout(() => {
      advanceCurrentQuestion();
    }, 0);

    return () => window.clearTimeout(timeout);
  }, [activeSession, advanceCurrentQuestion, currentQuestion, finished, loading, remainingSeconds]);

  useEffect(() => {
    if (!decks.length) return;

    const allExhausted = decks.every((deck) => {
      const session = sessions[deck.categoryId];
      if (!session) return false;
      return session.index >= deck.questions.length - 1;
    });

    if (allExhausted && currentQuestion && remainingSeconds === 0) {
      setFinished(true);
    }
  }, [currentQuestion, decks, remainingSeconds, sessions]);

  function commitTimer(nextValue = timerDraft) {
    const parsed = Number(nextValue);
    if (!Number.isFinite(parsed)) {
      setTimerDraft(String(timerSeconds));
      return;
    }

    const clamped = Math.max(MIN_TIMER_SECONDS, Math.round(parsed));
    setTimerSeconds(clamped);
    setTimerDraft(String(clamped));
  }

  function bumpTimer(delta: number) {
    const next = Math.max(MIN_TIMER_SECONDS, timerSeconds + delta);
    setTimerSeconds(next);
    setTimerDraft(String(next));
  }

  function regenerateRound() {
    setRoundKey((value) => value + 1);
  }

  const categoryCount = decks.length;
  const questionCount = activeDeck?.questions.length ?? 0;
  const activeCategoryLabel = activeDeck?.categoryName ?? "No category selected";
  const activeQuestionLabel =
    currentQuestion && questionCount > 0 ? `${currentIndex + 1} of ${questionCount}` : "0 of 0";
  const categoryLabel =
    currentCategoryPosition >= 0 ? `${currentCategoryPosition + 1} of ${categoryCount}` : "0 of 0";

  return (
    <div className="question-board">
      <div className="question-board__aurora" aria-hidden="true" />
      <div className="question-board__grain" aria-hidden="true" />

      <div className="question-board__shell">
        <header className="question-board__topbar">
          <div className="question-board__brand">
            <div className="question-board__logo-wrap">
              <img className="question-board__logo" src="/NSS-Logo.webp" alt="NSS SCE logo" />
            </div>
            <div className="question-board__brand-copy">
              <p className="question-board__eyebrow">
                <Sparkles className="question-board__eyebrow-icon" />
                NSS SCE panelist console
              </p>
              <h1 className="question-board__title">Question board</h1>
              <p className="question-board__subtitle">
                Category switching with paused timers, revisits, and a configurable live timer.
              </p>
            </div>
          </div>

          <div className="question-board__stats">
            <article className="question-board__stat">
              <span>Question progress</span>
              <strong>{activeQuestionLabel}</strong>
            </article>
            <article className="question-board__stat">
              <span>Category</span>
              <strong>
                {categoryLabel}{" "}
                {activeCategoryLabel !== "No category selected" && `· ${activeCategoryLabel}`}
              </strong>
            </article>
            <article className="question-board__stat question-board__stat--timer">
              <span>Countdown</span>
              <strong>{currentQuestion ? fmt(remainingSeconds) : "0:00"}</strong>
            </article>
          </div>
        </header>

        <main className="question-board__layout">
          <aside className="question-board__rail">
            <section className="question-board__panel question-board__panel--categories">
              <div className="question-board__panel-head">
                <div>
                  <p className="question-board__kicker">Pick a category</p>
                  <h2>Move across the deck</h2>
                </div>
                <Layers3 className="question-board__panel-icon" />
              </div>

              {loading ? (
                <div className="question-board__stack">
                  {[0, 1, 2].map((item) => (
                    <Skeleton key={item} className="h-16 w-full rounded-2xl" />
                  ))}
                </div>
              ) : decks.length ? (
                <div className="question-board__categories">
                  {decks.map((deck, index) => {
                    const session = sessions[deck.categoryId];
                    const currentPosition = session?.index ?? 0;
                    const isActive = deck.categoryId === activeCategoryId;
                    const timeLeft =
                      isActive && currentQuestion
                        ? fmt(remainingSeconds)
                        : session
                          ? fmt(
                              Math.max(
                                0,
                                timerSeconds - Math.floor(getSessionElapsed(session, now) / 1000),
                              ),
                            )
                          : fmt(timerSeconds);

                    return (
                      <button
                        key={deck.categoryId}
                        type="button"
                        className={`question-board__category ${isActive ? "question-board__category--active" : ""}`}
                        onClick={() => activateCategory(deck.categoryId)}
                      >
                        <span className="question-board__category-index">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <span className="question-board__category-copy">
                          <strong>{deck.categoryName}</strong>
                          <span>
                            Question {Math.min(currentPosition + 1, deck.questions.length)} of{" "}
                            {deck.questions.length}
                          </span>
                        </span>
                        <span className="question-board__category-chip">
                          <Clock3 className="question-board__category-chip-icon" />
                          {timeLeft}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="question-board__empty-copy">
                  No categories are ready yet. Add categories and questions in MongoDB, then come
                  back here.
                </p>
              )}
            </section>

            <section className="question-board__panel question-board__panel--timer">
              <div className="question-board__panel-head">
                <div>
                  <p className="question-board__kicker">Timer control</p>
                  <h2>Set your countdown window</h2>
                </div>
                <TimerReset className="question-board__panel-icon" />
              </div>

              <div className="question-board__timer-grid">
                <Button
                  variant="outline"
                  type="button"
                  onClick={() => bumpTimer(10)}
                  disabled={loading}
                >
                  +10s
                </Button>
                <Button
                  variant="outline"
                  type="button"
                  onClick={() => bumpTimer(30)}
                  disabled={loading}
                >
                  +30s
                </Button>
              </div>

              <form
                className="question-board__timer-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  commitTimer();
                }}
              >
                <div className="question-board__timer-input-row">
                  <div className="question-board__timer-field">
                    <label htmlFor="custom-timer">Custom timer</label>
                    <Input
                      id="custom-timer"
                      type="number"
                      min={MIN_TIMER_SECONDS}
                      step={5}
                      value={timerDraft}
                      onChange={(event) => setTimerDraft(event.target.value)}
                      onBlur={() => commitTimer()}
                      disabled={loading}
                    />
                  </div>
                  <Button type="submit" disabled={loading}>
                    Apply
                  </Button>
                </div>
                <p className="question-board__timer-note">
                  This duration drives the visible countdown for the active category only.
                </p>
              </form>
            </section>
          </aside>

          <section className="question-board__stage">
            {error && (
              <div className="question-board__notice question-board__notice--error">
                <strong>Could not load questions.</strong>
                <p>{error}</p>
                <Button type="button" onClick={load}>
                  Retry
                </Button>
              </div>
            )}

            {loading && (
              <div className="question-board__card question-board__card--loading">
                <Skeleton className="h-6 w-40 rounded-full" />
                <Skeleton className="mt-4 h-3 w-full rounded-full" />
                <Skeleton className="mt-8 h-10 w-3/4 rounded-2xl" />
                <Skeleton className="mt-6 h-28 w-full rounded-3xl" />
                <Skeleton className="mt-4 h-40 w-full rounded-3xl" />
              </div>
            )}

            {!loading && !error && !decks.length && (
              <div className="question-board__notice">
                <p className="question-board__kicker">Nothing to show yet</p>
                <h2>Add categories and questions first</h2>
                <p>
                  Once MongoDB has content, this board will create a fresh shuffled round
                  automatically.
                </p>
              </div>
            )}

            {!loading && !error && decks.length > 0 && currentQuestion && !finished && (
              <article className="question-board__card">
                <div className="question-board__card-head">
                  <div className="question-board__card-head-copy">
                    <p className="question-board__kicker">Live prompt</p>
                    <h2>{activeCategoryLabel}</h2>
                  </div>

                  <span className="question-board__timer-badge">
                    <Clock3 className="question-board__timer-badge-icon" />
                    {fmt(remainingSeconds)}
                  </span>
                </div>

                <div className="question-board__card-meta">
                  <span>
                    Question <strong>{activeQuestionLabel}</strong>
                  </span>
                  <span>
                    Category <strong>{categoryLabel}</strong>
                  </span>
                </div>

                <div className="question-board__progress">
                  <div className="question-board__progress-track">
                    <div
                      className="question-board__progress-fill"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>

                <h3 className="question-board__question">{currentQuestion.question_text}</h3>

                <section className="question-board__answer">
                  <div className="question-board__answer-head">
                    <span className="question-board__answer-label">Answer</span>
                    <span className="question-board__answer-subtitle">
                      Visible for the panel without hiding the response
                    </span>
                  </div>
                  <p className="question-board__answer-text">{currentQuestion.answer_text}</p>
                </section>
              </article>
            )}

            {!loading && !error && decks.length > 0 && finished && (
              <div className="question-board__notice question-board__notice--finished">
                <p className="question-board__kicker">Round complete</p>
                <h2>All active questions in this round have been visited.</h2>
                <p>Generate a new round to reshuffle the decks and continue the panel flow.</p>
              </div>
            )}
          </section>
        </main>
      </div>

      <footer className="question-board__footer">
        <div className="question-board__footer-inner">
          <div className="question-board__footer-copy">
            <p className="question-board__kicker">Panelist controls</p>
            <strong>Move, time, and shuffle without leaving the page.</strong>
          </div>

          <div className="question-board__footer-actions">
            <Button
              type="button"
              variant="outline"
              onClick={advanceCurrentQuestion}
              disabled={loading || !decks.length || finished}
            >
              Next question
              <ChevronRight className="question-board__button-icon" />
            </Button>
            <Button
              type="button"
              onClick={regenerateRound}
              disabled={loading || !decks.length}
              className="question-board__primary-button"
            >
              {loading ? (
                <Loader2 className="question-board__button-icon animate-spin" />
              ) : (
                <RefreshCw className="question-board__button-icon" />
              )}
              New round
            </Button>
          </div>
        </div>
      </footer>
    </div>
  );
}
