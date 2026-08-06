import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { RefreshCw, Loader2 } from "lucide-react";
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
type DisplayQuestion = Question & { category_name: string };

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
  const [displayed, setDisplayed] = useState<DisplayQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const seenIds = useRef<Set<string>>(new Set());

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.category_name])),
    [categories],
  );

  function pick(cats: Category[], all: Question[]) {
    const chosen: Question[] = [];
    for (const cat of cats) {
      const pool = all.filter((q) => q.category_id === cat.id);
      let fresh = pool.filter((q) => !seenIds.current.has(q.id));
      if (fresh.length < cat.questions_to_display) {
        // Everything in this category has been shown — start a fresh cycle.
        pool.forEach((q) => seenIds.current.delete(q.id));
        fresh = pool;
      }
      const selected = shuffle(fresh).slice(0, cat.questions_to_display);
      selected.forEach((q) => seenIds.current.add(q.id));
      chosen.push(...selected);
    }
    const names = new Map(cats.map((c) => [c.id, c.category_name]));
    setDisplayed(
      shuffle(chosen).map((q) => ({ ...q, category_name: names.get(q.category_id) ?? "" })),
    );
  }

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [catRes, qRes] = await Promise.all([
        supabase.from("categories").select("id, category_name, questions_to_display"),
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

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card">
        <div className="mx-auto max-w-4xl px-5 py-8 text-center">
          <h1 className="font-display text-4xl tracking-[0.2em] text-foreground sm:text-5xl">
            NSS SCE
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">Panelist question board</p>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-5 py-8">
        {error && (
          <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
            {error}
          </div>
        )}

        {loading && !displayed.length && (
          <div className="space-y-4">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-36 w-full rounded-xl" />
            ))}
          </div>
        )}

        {!loading && !error && !displayed.length && (
          <p className="py-16 text-center text-muted-foreground">
            No questions yet. Add categories and questions in the admin panel.
          </p>
        )}

        <ol className="space-y-5">
          {displayed.map((q, i) => (
            <li
              key={q.id}
              className="rounded-xl border border-border bg-card p-5 shadow-[var(--shadow-card)]"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="rounded-full bg-accent px-3 py-1 text-xs font-medium uppercase tracking-wide text-accent-foreground">
                  {q.category_name}
                </span>
                <span className="text-xs text-muted-foreground">#{i + 1}</span>
              </div>
              <p className="mt-3 text-lg font-semibold leading-snug text-card-foreground">
                {q.question_text}
              </p>
              <div className="mt-3 border-l-2 border-primary/40 pl-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Answer
                </p>
                <p className="mt-1 whitespace-pre-wrap text-base leading-relaxed text-foreground">
                  {q.answer_text}
                </p>
              </div>
            </li>
          ))}
        </ol>

        <div className="sticky bottom-4 mt-10">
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
      </main>
    </div>
  );
}
