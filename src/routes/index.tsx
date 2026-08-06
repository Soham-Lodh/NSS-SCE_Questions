import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RefreshCw, Loader2, ChevronRight, Plus, Timer } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";


export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "NSS SCE — Panelist Question Board" },
      {
        name: "description",
        content:
          "Random interview questions with answers for NSS SCE panelists, grouped by category and refreshed on demand.",
      },
      { property: "og:title", content: "NSS SCE — Panelist Question Board" },
      {
        property: "og:description",
        content: "Random interview questions with answers for NSS SCE panelists.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

type Category = { id: string; category_name: string; questions_to_display: number };
type Question = {
  id: string;
  question_text: string;
  answer_text: string;
  category_id: string;
};
type Group = { categoryId: string; categoryName: string; items: Question[] };

function shuffle<T>(input: T[]): T[] {
  const arr = [...input];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i] as T;
    arr[i] = arr[j] as T;
    arr[j] = tmp;
  }
  return arr;
}

const DURATION = 150; // 2.5 minutes

function fmt(s: number) {
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

function Index() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [remaining, setRemaining] = useState(DURATION);
  const [finished, setFinished] = useState(false);
  // Per-category queue of not-yet-shown question ids; refilled (reshuffled) when exhausted.
  const queues = useRef<Map<string, string[]>>(new Map());

  function pick(cats: Category[], all: Question[]) {
    const next: Group[] = [];

    for (const cat of cats) {
      const pool = all.filter((q) => q.category_id === cat.id);
      if (!pool.length) continue;

      const take = Math.min(cat.questions_to_display, pool.length);
      const poolIds = new Set(pool.map((q) => q.id));
      let queue = (queues.current.get(cat.id) ?? []).filter((id) => poolIds.has(id));

      const chosenIds: string[] = [];
      while (chosenIds.length < take) {
        if (!queue.length) {
          // New cycle: reshuffle, avoiding an immediate repeat of what we just picked.
          const remainingPool = pool.filter((q) => !chosenIds.includes(q.id));
          queue = shuffle(remainingPool).map((q) => q.id);
          if (!queue.length) break;
        }
        chosenIds.push(queue.shift() as string);
      }
      queues.current.set(cat.id, queue);

      const byId = new Map(pool.map((q) => [q.id, q]));
      const items = chosenIds
        .map((id) => byId.get(id))
        .filter((q): q is Question => Boolean(q));
      if (items.length) next.push({ categoryId: cat.id, categoryName: cat.category_name, items });
    }

    setGroups(next);
    setIndex(0);
    setRemaining(DURATION);
    setFinished(false);
  }

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [catRes, qRes] = await Promise.all([
        supabase
          .from("categories")
          .select("id, category_name, questions_to_display")
          .order("category_name"),
        supabase.from("questions").select("id, question_text, answer_text, category_id"),
      ]);
      if (catRes.error) throw catRes.error;
      if (qRes.error) throw qRes.error;
      setCategories(catRes.data ?? []);
      setQuestions(qRes.data ?? []);
      pick(catRes.data ?? [], qRes.data ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load questions.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Flat list, grouped so all questions of a category come one after another.
  const flat = useMemo(
    () =>
      groups.flatMap((g) =>
        g.items.map((q) => ({ ...q, categoryName: g.categoryName })),
      ),
    [groups],
  );

  const current = flat[index];

  const next = useCallback(() => {
    setIndex((i) => {
      if (i + 1 >= flat.length) {
        setFinished(true);
        return i;
      }
      setRemaining(DURATION);
      return i + 1;
    });
  }, [flat.length]);

  useEffect(() => {
    if (loading || finished || !flat.length) return;
    const id = window.setInterval(() => {
      setRemaining((r) => {
        if (r <= 1) {
          next();
          return 0;
        }
        return r - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [loading, finished, flat.length, next]);

  function nextSet() {
    if (!categories.length) {
      void load();
      return;
    }
    pick(categories, questions);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const pct = Math.max(0, Math.min(100, (remaining / DURATION) * 100));

  return (
    <div className="min-h-screen bg-background pb-40">
      <header className="border-b border-border bg-card/80 backdrop-blur">
        <div className="mx-auto max-w-3xl px-5 py-8 text-center">
          <h1 className="font-display text-4xl tracking-[0.22em] text-foreground sm:text-5xl">
            NSS SCE
          </h1>
          <p className="mt-3 text-sm uppercase tracking-[0.3em] text-muted-foreground">
            Panelist question board
          </p>
          {flat.length > 0 && (
            <p className="mt-4 text-xs text-muted-foreground">
              Question {Math.min(index + 1, flat.length)} of {flat.length}
            </p>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 py-8">
        {error && (
          <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
            {error}
          </div>
        )}

        {loading && (
          <div className="space-y-4">
            {[0, 1].map((i) => (
              <Skeleton key={i} className="h-40 w-full rounded-2xl" />
            ))}
          </div>
        )}

        {!loading && !error && !flat.length && (
          <p className="py-16 text-center text-muted-foreground">
            No questions yet. Add categories and questions in the admin panel.
          </p>
        )}

        {!loading && current && (
          <article className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-card)]">
            <div className="flex items-center gap-3">
              <span className="rounded-full bg-accent px-3 py-1 text-xs font-medium uppercase tracking-[0.18em] text-accent-foreground">
                {current.categoryName}
              </span>
              <span className="h-px flex-1 bg-border" />
              <span className="flex items-center gap-1.5 font-display text-lg tabular-nums text-foreground">
                <Timer className="size-4 text-muted-foreground" />
                {fmt(remaining)}
              </span>
            </div>

            <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-1000 ease-linear"
                style={{ width: `${pct}%` }}
              />
            </div>

            <p className="mt-6 text-2xl font-semibold leading-snug text-card-foreground">
              {current.question_text}
            </p>
            <div className="mt-5 rounded-lg border-l-2 border-primary/50 bg-muted/40 px-4 py-3">
              <p className="text-[0.7rem] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                Answer
              </p>
              <p className="mt-1 whitespace-pre-wrap text-base leading-relaxed text-foreground">
                {current.answer_text}
              </p>
            </div>
          </article>
        )}

        {finished && (
          <p className="mt-6 text-center text-sm text-muted-foreground">
            All {flat.length} questions completed. Generate the next set to continue.
          </p>
        )}
      </main>

      <div className="fixed inset-x-0 bottom-0 border-t border-border bg-background/85 px-5 py-4 backdrop-blur">
        <div className="mx-auto flex max-w-3xl flex-col gap-3 sm:flex-row">
          {!finished && (
            <>
              <Button
                variant="outline"
                size="lg"
                className="h-14 flex-1 text-base"
                onClick={() => setRemaining((r) => r + 10)}
                disabled={loading || !flat.length}
              >
                <Plus className="mr-2 size-5" /> Extend 10s
              </Button>
              <Button
                size="lg"
                className="h-14 flex-1 text-base shadow-[var(--shadow-card)]"
                onClick={next}
                disabled={loading || !flat.length}
              >
                Next question <ChevronRight className="ml-2 size-5" />
              </Button>
            </>
          )}
          {finished && (
            <Button
              size="lg"
              className="h-14 w-full text-base shadow-[var(--shadow-card)]"
              onClick={nextSet}
            >
              {loading ? (
                <Loader2 className="mr-2 size-5 animate-spin" />
              ) : (
                <RefreshCw className="mr-2 size-5" />
              )}
              Generate Next Set
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

