import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, LogOut, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  adminLogin,
  adminVerify,
  deleteAll,
  deleteCategory,
  deleteQuestion,
  saveCategory,
  saveQuestion,
} from "@/lib/admin.functions";
import { ImportDialog } from "@/components/ImportDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Admin Panel — NSS SCE Question Board" },
      {
        name: "description",
        content: "Manage categories and questions for the NSS SCE panelist question board.",
      },
      { property: "og:title", content: "Admin Panel — NSS SCE Question Board" },
      { property: "og:description", content: "Manage categories and questions." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AdminPage,
});

const TOKEN_KEY = "nss_admin_token";

type Category = { id: string; category_name: string; questions_to_display: number };
type Question = {
  id: string;
  question_text: string;
  answer_text: string;
  category_id: string;
};

function AdminPage() {
  const [token, setToken] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);
  const verify = useServerFn(adminVerify);

  useEffect(() => {
    const stored = localStorage.getItem(TOKEN_KEY);
    if (!stored) {
      setChecking(false);
      return;
    }
    verify({ data: { token: stored } })
      .then((res) => {
        if (res.valid) setToken(stored);
        else localStorage.removeItem(TOKEN_KEY);
      })
      .catch(() => localStorage.removeItem(TOKEN_KEY))
      .finally(() => setChecking(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!token) {
    return (
      <LoginView
        onSuccess={(t) => {
          localStorage.setItem(TOKEN_KEY, t);
          setToken(t);
        }}
      />
    );
  }

  return (
    <Panel
      token={token}
      onLogout={() => {
        localStorage.removeItem(TOKEN_KEY);
        setToken(null);
      }}
    />
  );
}

function LoginView({ onSuccess }: { onSuccess: (token: string) => void }) {
  const login = useServerFn(adminLogin);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await login({ data: { username, password } });
      onSuccess(res.token);
      toast.success("Signed in");
    } catch {
      setError("Invalid username or password");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-5">
      <form
        onSubmit={submit}
        className="w-full max-w-sm rounded-xl border border-border bg-card p-6 shadow-[var(--shadow-card)]"
      >
        <h1 className="text-center font-display text-2xl tracking-[0.15em]">NSS SCE</h1>
        <p className="mt-1 text-center text-sm text-muted-foreground">Admin sign in</p>
        <div className="mt-6 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="username">Username</Label>
            <Input
              id="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button type="submit" className="w-full" disabled={busy}>
            {busy && <Loader2 className="mr-2 size-4 animate-spin" />}
            Sign in
          </Button>
        </div>
      </form>
    </div>
  );
}

function Panel({ token, onLogout }: { token: string; onLogout: () => void }) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const [c, q] = await Promise.all([
      supabase
        .from("categories")
        .select("id, category_name, questions_to_display")
        .order("category_name"),
      supabase
        .from("questions")
        .select("id, question_text, answer_text, category_id")
        .order("created_at", { ascending: false }),
    ]);
    if (c.error || q.error) toast.error("Failed to load data");
    setCategories(c.data ?? []);
    setQuestions(q.data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-4">
          <h1 className="font-display text-xl tracking-[0.15em]">NSS SCE Admin</h1>
          <Button variant="outline" size="sm" onClick={onLogout}>
            <LogOut className="mr-2 size-4" /> Logout
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-8">
        {loading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="size-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <Tabs defaultValue="categories">
            <TabsList>
              <TabsTrigger value="categories">Categories</TabsTrigger>
              <TabsTrigger value="questions">Questions</TabsTrigger>
            </TabsList>
            <TabsContent value="categories" className="mt-6">
              <CategoriesTab token={token} categories={categories} reload={load} />
            </TabsContent>
            <TabsContent value="questions" className="mt-6">
              <QuestionsTab
                token={token}
                categories={categories}
                questions={questions}
                reload={load}
              />
            </TabsContent>
          </Tabs>
        )}
        <DangerZone token={token} reload={load} />
      </main>
    </div>
  );
}

function DangerZone({ token, reload }: { token: string; reload: () => Promise<void> }) {
  const wipe = useServerFn(deleteAll);
  const [scope, setScope] = useState<"questions" | "everything" | null>(null);
  const [busy, setBusy] = useState(false);

  async function confirm() {
    if (!scope) return;
    setBusy(true);
    try {
      await wipe({ data: { token, scope } });
      toast.success(scope === "questions" ? "All questions deleted" : "All data deleted");
      await reload();
    } catch {
      toast.error("Failed to delete");
    } finally {
      setBusy(false);
      setScope(null);
    }
  }

  return (
    <div className="mt-12 rounded-xl border border-destructive/40 bg-destructive/5 p-5">
      <h2 className="font-display text-sm uppercase tracking-[0.18em] text-destructive">
        Danger zone
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Bulk deletion cannot be undone.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button variant="outline" onClick={() => setScope("questions")}>
          <Trash2 className="mr-2 size-4" /> Delete all questions
        </Button>
        <Button variant="destructive" onClick={() => setScope("everything")}>
          <Trash2 className="mr-2 size-4" /> Delete all questions & categories
        </Button>
      </div>

      <AlertDialog open={!!scope} onOpenChange={(o) => !o && setScope(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {scope === "everything"
                ? "Delete every question and category?"
                : "Delete every question?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the data and cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirm} disabled={busy}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}



function CategoriesTab({
  token,
  categories,
  reload,
}: {
  token: string;
  categories: Category[];
  reload: () => Promise<void>;
}) {
  const save = useServerFn(saveCategory);
  const remove = useServerFn(deleteCategory);
  const [editing, setEditing] = useState<Category | null>(null);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [count, setCount] = useState("1");
  const [busy, setBusy] = useState(false);
  const [toDelete, setToDelete] = useState<Category | null>(null);

  function openNew() {
    setEditing(null);
    setName("");
    setCount("1");
    setOpen(true);
  }

  function openEdit(cat: Category) {
    setEditing(cat);
    setName(cat.category_name);
    setCount(String(cat.questions_to_display));
    setOpen(true);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const num = Number(count);
    if (!Number.isInteger(num) || num < 1) {
      toast.error("Questions to display must be a whole number greater than 0");
      return;
    }
    setBusy(true);
    try {
      await save({
        data: {
          token,
          ...(editing ? { id: editing.id } : {}),
          category_name: name.trim(),
          questions_to_display: num,
        },
      });
      toast.success(editing ? "Category updated" : "Category added");
      setOpen(false);
      await reload();
    } catch {
      toast.error("Failed to save category");
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!toDelete) return;
    try {
      await remove({ data: { token, id: toDelete.id } });
      toast.success("Category deleted");
      await reload();
    } catch {
      toast.error("Failed to delete category. It may still have questions linked to it.");
    } finally {
      setToDelete(null);
    }
  }

  return (
    <div>
      <div className="mb-4 flex justify-end">
        <Button onClick={openNew}>
          <Plus className="mr-2 size-4" /> Add New Category
        </Button>
      </div>
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Category Name</TableHead>
              <TableHead>Questions Count</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {categories.length === 0 && (
              <TableRow>
                <TableCell colSpan={3} className="text-center text-muted-foreground">
                  No categories yet.
                </TableCell>
              </TableRow>
            )}
            {categories.map((cat) => (
              <TableRow key={cat.id}>
                <TableCell className="font-medium">{cat.category_name}</TableCell>
                <TableCell>{cat.questions_to_display}</TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="sm" onClick={() => openEdit(cat)}>
                    <Pencil className="size-4" />
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setToDelete(cat)}>
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <form onSubmit={submit}>
            <DialogHeader>
              <DialogTitle>{editing ? "Edit Category" : "Add Category"}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="cat-name">Category Name</Label>
                <Input
                  id="cat-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="cat-count">Questions to Display</Label>
                <Input
                  id="cat-count"
                  type="number"
                  min={1}
                  value={count}
                  onChange={(e) => setCount(e.target.value)}
                  required
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                {busy && <Loader2 className="mr-2 size-4 animate-spin" />}
                {editing ? "Update" : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this category?</AlertDialogTitle>
            <AlertDialogDescription>
              Deleting this category will not delete associated questions.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function QuestionsTab({
  token,
  categories,
  questions,
  reload,
}: {
  token: string;
  categories: Category[];
  questions: Question[];
  reload: () => Promise<void>;
}) {
  const save = useServerFn(saveQuestion);
  const remove = useServerFn(deleteQuestion);
  const [filter, setFilter] = useState("all");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Question | null>(null);
  const [questionText, setQuestionText] = useState("");
  const [answerText, setAnswerText] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [busy, setBusy] = useState(false);
  const [toDelete, setToDelete] = useState<Question | null>(null);

  const names = useMemo(
    () => new Map(categories.map((c) => [c.id, c.category_name])),
    [categories],
  );
  const rows = useMemo(
    () => (filter === "all" ? questions : questions.filter((q) => q.category_id === filter)),
    [questions, filter],
  );

  function openNew() {
    setEditing(null);
    setQuestionText("");
    setAnswerText("");
    setCategoryId(categories[0]?.id ?? "");
    setOpen(true);
  }

  function openEdit(q: Question) {
    setEditing(q);
    setQuestionText(q.question_text);
    setAnswerText(q.answer_text);
    setCategoryId(q.category_id);
    setOpen(true);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!categoryId) {
      toast.error("Please select a category");
      return;
    }
    setBusy(true);
    try {
      await save({
        data: {
          token,
          ...(editing ? { id: editing.id } : {}),
          question_text: questionText.trim(),
          answer_text: answerText.trim(),
          category_id: categoryId,
        },
      });
      toast.success(editing ? "Question updated" : "Question added");
      setOpen(false);
      await reload();
    } catch {
      toast.error("Failed to save question");
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!toDelete) return;
    try {
      await remove({ data: { token, id: toDelete.id } });
      toast.success("Question deleted");
      await reload();
    } catch {
      toast.error("Failed to delete question");
    } finally {
      setToDelete(null);
    }
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Select value={filter} onValueChange={setFilter}>
          <SelectTrigger className="w-56">
            <SelectValue placeholder="Filter by category" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {categories.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.category_name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="flex flex-wrap items-center gap-3">
          <ImportDialog
            token={token}
            existingCategories={categories.map((c) => c.category_name)}
            reload={reload}
          />
          <Button onClick={openNew} disabled={categories.length === 0}>
            <Plus className="mr-2 size-4" /> Add New Question
          </Button>
        </div>

      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Question</TableHead>
              <TableHead>Answer</TableHead>
              <TableHead>Category</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={4} className="text-center text-muted-foreground">
                  {categories.length === 0
                    ? "Add a category first."
                    : "No questions in this view."}
                </TableCell>
              </TableRow>
            )}
            {rows.map((q) => (
              <TableRow key={q.id}>
                <TableCell className="max-w-[18rem] align-top font-medium">
                  {q.question_text}
                </TableCell>
                <TableCell className="max-w-[18rem] align-top text-muted-foreground">
                  {q.answer_text}
                </TableCell>
                <TableCell className="align-top">{names.get(q.category_id) ?? "—"}</TableCell>
                <TableCell className="whitespace-nowrap text-right align-top">
                  <Button variant="ghost" size="sm" onClick={() => openEdit(q)}>
                    <Pencil className="size-4" />
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setToDelete(q)}>
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <form onSubmit={submit}>
            <DialogHeader>
              <DialogTitle>{editing ? "Edit Question" : "Add Question"}</DialogTitle>
              <DialogDescription>Question, answer and category are required.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="q-text">Question Text</Label>
                <Textarea
                  id="q-text"
                  value={questionText}
                  onChange={(e) => setQuestionText(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="a-text">Answer Text</Label>
                <Textarea
                  id="a-text"
                  value={answerText}
                  onChange={(e) => setAnswerText(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label>Category</Label>
                <Select value={categoryId} onValueChange={setCategoryId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a category" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.category_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                {busy && <Loader2 className="mr-2 size-4 animate-spin" />}
                {editing ? "Update" : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this question?</AlertDialogTitle>
            <AlertDialogDescription>This action cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
