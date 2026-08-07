import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  ChevronRight,
  Clock3,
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
const STORAGE_KEY = "nss-sce-panelist-board-state:v2";

type PersistedBoardState = {
  timerSeconds: number;
  timerDraft: string;
  roundKey: number;
  sessions: SessionMap;
  activeCategoryId: string | null;
};

function fmt(seconds: number) {
  const safe = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(safe / 60);
  const rest = safe % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

function hashString(input: string) {
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function seededRandom(seed: string) {
  let value = hashString(seed) || 1;

  return () => {
    value = Math.imul(1664525, value) + 1013904223;
    return ((value >>> 0) % 1000000000) / 1000000000;
  };
}

function seededShuffle<T>(input: T[], seed: string): T[] {
  const arr = [...input];
  const random = seededRandom(seed);

  for (let index = arr.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    const value = arr[index];
    arr[index] = arr[swapIndex] as T;
    arr[swapIndex] = value;
  }

  return arr;
}

function groupQuestionsByCategory(questions: Question[]) {
  const grouped = new Map<string, Question[]>();
  for (const question of questions) {
    const current = grouped.get(question.category_id);
    if (current) {
      current.push(question);
      continue;
    }
    grouped.set(question.category_id, [question]);
  }
  return grouped;
}

function readPersistedState(): Partial<PersistedBoardState> | null {
  if (typeof window === "undefined") return null;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<PersistedBoardState>;
    return {
      timerSeconds: typeof parsed.timerSeconds === "number" ? parsed.timerSeconds : undefined,
      timerDraft: typeof parsed.timerDraft === "string" ? parsed.timerDraft : undefined,
      roundKey: typeof parsed.roundKey === "number" ? parsed.roundKey : undefined,
      sessions: parsed.sessions && typeof parsed.sessions === "object" ? parsed.sessions : {},
      activeCategoryId:
        typeof parsed.activeCategoryId === "string" || parsed.activeCategoryId === null
          ? parsed.activeCategoryId
          : undefined,
    };
  } catch {
    return null;
  }
}

function writePersistedState(state: PersistedBoardState) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function buildDecks(
  categories: Category[],
  questionsByCategory: Map<string, Question[]>,
  reshuffleSeed: number,
): CategoryDeck[] {
  return categories
    .map((category) => {
      const pool = questionsByCategory.get(category.id) ?? [];
      if (!pool.length) return null;

      const take = Math.min(category.questions_to_display, pool.length);
      if (take < 1) return null;

      return {
        categoryId: category.id,
        categoryName: category.category_name,
        questions: seededShuffle(pool, `${reshuffleSeed}:${category.id}:${take}`).slice(0, take),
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

function sanitizeSessionMap(sessions: SessionMap, decks: CategoryDeck[]): SessionMap {
  const next: SessionMap = {};

  for (const deck of decks) {
    const session = sessions[deck.categoryId];
    if (!session) continue;

    next[deck.categoryId] = {
      index: Math.min(Math.max(session.index, 0), Math.max(0, deck.questions.length - 1)),
      elapsedMs: Math.max(0, session.elapsedMs || 0),
      runningSince:
        typeof session.runningSince === "number" && Number.isFinite(session.runningSince)
          ? session.runningSince
          : null,
    };
  }

  return next;
}

function Index() {
  const fetchBoardData = useServerFn(getBoardData);
  const initialState = useMemo(() => readPersistedState(), []);
  const [categories, setCategories] = useState<Category[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [roundKey, setRoundKey] = useState(() => initialState?.roundKey ?? 0);
  const [sessions, setSessions] = useState<SessionMap>(() => initialState?.sessions ?? {});
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(
    () => initialState?.activeCategoryId ?? null,
  );
  const [timerSeconds, setTimerSeconds] = useState(
    () => initialState?.timerSeconds ?? DEFAULT_TIMER_SECONDS,
  );
  const [timerDraft, setTimerDraft] = useState(
    () => initialState?.timerDraft ?? String(DEFAULT_TIMER_SECONDS),
  );
  const [now, setNow] = useState(() => Date.now());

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

  const questionGroups = useMemo(() => groupQuestionsByCategory(questions), [questions]);
  const decks = useMemo(
    () => buildDecks(categories, questionGroups, roundKey),
    [categories, questionGroups, roundKey],
  );
  const deckMap = useMemo(
    () => new Map(decks.map((deck) => [deck.categoryId, deck] as const)),
    [decks],
  );

  const activeDeck = activeCategoryId ? (deckMap.get(activeCategoryId) ?? null) : null;
  const activeSession = activeCategoryId ? sessions[activeCategoryId] : undefined;
  const currentIndex = activeSession?.index ?? 0;
  const currentQuestion = activeDeck?.questions[currentIndex] ?? null;
  const remainingMs =
    currentQuestion && activeSession
      ? Math.max(0, timerSeconds * 1000 - getSessionElapsed(activeSession, now))
      : 0;
  const remainingSeconds = currentQuestion ? Math.max(0, Math.ceil(remainingMs / 1000)) : 0;
  const progressPct = currentQuestion
    ? Math.max(0, Math.min(100, (remainingMs / (timerSeconds * 1000)) * 100))
    : 0;
  const activeCategoryIndex = activeDeck
    ? decks.findIndex((deck) => deck.categoryId === activeDeck.categoryId)
    : -1;
  const remainingQuestionsInRound = decks.reduce((total, deck) => {
    const session = sessions[deck.categoryId];
    if (!session) {
      return total + deck.questions.length;
    }

    return total + Math.max(0, deck.questions.length - (session.index + 1));
  }, 0);
  const roundComplete = decks.length > 0 && remainingQuestionsInRound === 0 && remainingSeconds === 0;

  useEffect(() => {
    if (!decks.length) {
      setSessions({});
      setActiveCategoryId(null);
      return;
    }

    const nowMs = Date.now();
    setSessions((current) => {
      const sanitized = sanitizeSessionMap(current, decks);
      const preferredCategoryId =
        activeCategoryId && deckMap.has(activeCategoryId) ? activeCategoryId : decks[0].categoryId;

      if (!sanitized[preferredCategoryId]) {
        sanitized[preferredCategoryId] = startSession(nowMs);
      }

      return sanitized;
    });

    setActiveCategoryId((current) => {
      if (current && deckMap.has(current)) return current;
      return decks[0].categoryId;
    });
  }, [activeCategoryId, deckMap, decks]);

  useEffect(() => {
    writePersistedState({
      timerSeconds,
      timerDraft,
      roundKey,
      sessions,
      activeCategoryId,
    });
  }, [activeCategoryId, roundKey, sessions, timerDraft, timerSeconds]);

  const findNextAvailableDeck = useCallback(
    (fromCategoryId: string, currentSessions: SessionMap) => {
      const startIndex = decks.findIndex((deck) => deck.categoryId === fromCategoryId);
      if (startIndex === -1) return null;

      for (let offset = 1; offset <= decks.length; offset += 1) {
        const deck = decks[(startIndex + offset) % decks.length];
        const session = currentSessions[deck.categoryId];

        if (!session) {
          return deck;
        }

        if (session.index + 1 < deck.questions.length) {
          return deck;
        }
      }

      return null;
    },
    [decks],
  );

  const refreshRound = useCallback(() => {
    setSessions({});
    setActiveCategoryId(null);
    setRoundKey((value) => value + 1);
    void load();
  }, [load]);

  const activateCategory = useCallback(
    (categoryId: string) => {
      const deck = deckMap.get(categoryId);
      if (!deck) return;

      const nowMs = Date.now();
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

    const activeDeckNow = decks[activeDeckIndex];
    const nowMs = Date.now();
    const activeSessionNow = sessions[activeCategoryId] ?? startSession(nowMs);

    if (activeSessionNow.index + 1 < activeDeckNow.questions.length) {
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
    if (!nextDeck) return;

    activateCategory(nextDeck.categoryId);
  }, [activateCategory, activeCategoryId, decks, findNextAvailableDeck, sessions]);

  useEffect(() => {
    if (loading || !currentQuestion || !activeSession) return;
    if (remainingSeconds > 0) return;

    const timeout = window.setTimeout(() => {
      advanceCurrentQuestion();
    }, 0);

    return () => window.clearTimeout(timeout);
  }, [activeSession, advanceCurrentQuestion, currentQuestion, loading, remainingSeconds]);

  useEffect(() => {
    if (!roundComplete || loading) return;

    const timeout = window.setTimeout(() => {
      refreshRound();
    }, 250);

    return () => window.clearTimeout(timeout);
  }, [loading, refreshRound, roundComplete]);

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

  const categoryCount = decks.length;
  const questionCount = activeDeck?.questions.length ?? 0;
  const activeCategoryLabel = activeDeck?.categoryName ?? "No category selected";
  const activeQuestionLabel =
    currentQuestion && questionCount > 0 ? `${currentIndex + 1} of ${questionCount}` : "0 of 0";
  const categoryLabel =
    activeCategoryIndex >= 0 ? `${activeCategoryIndex + 1} of ${categoryCount}` : "0 of 0";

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
                Compact category switching, persisted timer state, and a cleaner panelist flow.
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
            <section className="question-board__panel question-board__panel--selector">
              <div className="question-board__panel-head">
                <div>
                  <p className="question-board__kicker">Category selector</p>
                  <h2>Jump anywhere without losing your timer</h2>
                </div>
                <Sparkles className="question-board__panel-icon" />
              </div>

              <div className="question-board__selector-row">
                {loading ? (
                  <Skeleton className="h-12 w-full rounded-2xl" />
                ) : decks.length ? (
                  <div className="question-board__selector-wrap">
                    <label htmlFor="category-select" className="question-board__selector-label">
                      Active category
                    </label>
                    <select
                      id="category-select"
                      className="question-board__select"
                      value={activeCategoryId ?? ""}
                      onChange={(event) => activateCategory(event.target.value)}
                    >
                      {decks.map((deck) => (
                        <option key={deck.categoryId} value={deck.categoryId}>
                          {deck.categoryName}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <p className="question-board__empty-copy">
                    No categories are ready yet. Add categories and questions in MongoDB, then come
                    back here.
                  </p>
                )}

                <div className="question-board__mini-stats">
                  <div className="question-board__mini-stat">
                    <span>Active question</span>
                    <strong>{activeQuestionLabel}</strong>
                  </div>
                  <div className="question-board__mini-stat">
                    <span>Countdown</span>
                    <strong>{currentQuestion ? fmt(remainingSeconds) : "0:00"}</strong>
                  </div>
                </div>
              </div>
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
                <Button
                  variant="outline"
                  type="button"
                  onClick={() => {
                    setTimerSeconds(DEFAULT_TIMER_SECONDS);
                    setTimerDraft(String(DEFAULT_TIMER_SECONDS));
                  }}
                  disabled={loading}
                >
                  Reset 2m 30s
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

            {!loading && !error && decks.length > 0 && currentQuestion && !roundComplete && (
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

                <div className="question-board__story">
                  <section className="question-board__question-panel">
                    <p className="question-board__panel-copy-label">Question</p>
                    <h3 className="question-board__question">{currentQuestion.question_text}</h3>
                  </section>

                  <section className="question-board__answer">
                    <div className="question-board__answer-head">
                      <span className="question-board__answer-label">Answer</span>
                      <span className="question-board__answer-subtitle">
                        Visible for the panel without hiding the response
                      </span>
                    </div>
                    <p className="question-board__answer-text">{currentQuestion.answer_text}</p>
                  </section>
                </div>
              </article>
            )}

            {!loading && !error && decks.length > 0 && roundComplete && (
              <div className="question-board__notice question-board__notice--finished">
                <p className="question-board__kicker">Round complete</p>
                <h2>All questions in this round have been completed.</h2>
                <p>
                  Preparing the next shuffled set now. Your timer preferences stay exactly as they
                  are.
                </p>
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
              disabled={loading || !decks.length}
            >
              Next question
              <ChevronRight className="question-board__button-icon" />
            </Button>
            <Button
              type="button"
              onClick={refreshRound}
              disabled={loading || !decks.length}
              className="question-board__primary-button"
            >
              {loading ? (
                <Loader2 className="question-board__button-icon animate-spin" />
              ) : (
                <RefreshCw className="question-board__button-icon" />
              )}
              Load new set
            </Button>
          </div>
        </div>
      </footer>
    </div>
  );
}
