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

function Index() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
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
          const remaining = pool.filter((q) => !chosenIds.includes(q.id));
          queue = shuffle(remaining).map((q) => q.id);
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

  function reload() {
    if (!categories.length) {
      void load();
      return;
    }
    setLoading(true);
    setTimeout(() => {
      pick(categories, questions);
      setLoading(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }, 120);
  }

  const total = groups.reduce((n, g) => n + g.items.length, 0);

  return (
    <div className="min-h-screen bg-background pb-28">
      <header className="border-b border-border bg-card/80 backdrop-blur">
        <div className="mx-auto max-w-4xl px-5 py-10 text-center">
          <h1 className="font-display text-4xl tracking-[0.22em] text-foreground sm:text-5xl">
            NSS SCE
          </h1>
          <p className="mt-3 text-sm uppercase tracking-[0.3em] text-muted-foreground">
            Panelist question board
          </p>
          {total > 0 && (
            <p className="mt-4 text-xs text-muted-foreground">
              {total} question{total === 1 ? "" : "s"} across {groups.length} categor
              {groups.length === 1 ? "y" : "ies"}
            </p>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-5 py-8">
        {error && (
          <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
            {error}
          </div>
        )}

        {loading && !groups.length && (
          <div className="space-y-4">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-36 w-full rounded-2xl" />
            ))}
          </div>
        )}

        {!loading && !error && !groups.length && (
          <p className="py-16 text-center text-muted-foreground">
            No questions yet. Add categories and questions in the admin panel.
          </p>
        )}

        <div className={loading ? "space-y-10 opacity-50 transition-opacity" : "space-y-10"}>
          {groups.map((group) => (
            <section key={group.categoryId}>
              <div className="mb-4 flex items-center gap-3">
                <h2 className="font-display text-lg uppercase tracking-[0.18em] text-foreground">
                  {group.categoryName}
                </h2>
                <span className="h-px flex-1 bg-border" />
                <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-medium text-accent-foreground">
                  {group.items.length}
                </span>
              </div>

              <ol className="space-y-4">
                {group.items.map((q, i) => (
                  <li
                    key={q.id}
                    className="group rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-card)] transition-colors hover:border-primary/40"
                  >
                    <div className="flex gap-4">
                      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                        {i + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-lg font-semibold leading-snug text-card-foreground">
                          {q.question_text}
                        </p>
                        <div className="mt-3 rounded-lg border-l-2 border-primary/50 bg-muted/40 px-4 py-3">
                          <p className="text-[0.7rem] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                            Answer
                          </p>
                          <p className="mt-1 whitespace-pre-wrap text-base leading-relaxed text-foreground">
                            {q.answer_text}
                          </p>
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      </main>

      <div className="fixed inset-x-0 bottom-0 border-t border-border bg-background/85 px-5 py-4 backdrop-blur">
        <div className="mx-auto max-w-4xl">
          <Button
            size="lg"
            onClick={reload}
            disabled={loading}
            className="h-14 w-full text-base shadow-[var(--shadow-card)]"
          >
            {loading ? (
              <Loader2 className="mr-2 size-5 animate-spin" />
            ) : (
              <RefreshCw className="mr-2 size-5" />
            )}
            {loading ? "Loading…" : "Load New Questions"}
          </Button>
        </div>
      </div>
    </div>
  );
}
