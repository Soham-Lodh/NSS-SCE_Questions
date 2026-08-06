import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { bulkImport } from "@/lib/admin.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type ParsedRow = { question: string; answer: string; category: string };

function normalise(v: unknown) {
  return String(v ?? "").trim();
}

async function parseFile(file: File): Promise<ParsedRow[]> {
  const XLSX = await import("xlsx");
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: "array" });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) return [];
  const sheet = wb.Sheets[sheetName];
  if (!sheet) return [];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, blankrows: false });
  if (!matrix.length) return [];

  const header = (matrix[0] ?? []).map((c) => normalise(c).toLowerCase());
  const looksLikeHeader = header.some((h) => h.startsWith("question"));
  let qi = 0;
  let ci = 1;
  let ai = 2;
  if (looksLikeHeader) {
    const find = (needle: string, fallback: number) => {
      const idx = header.findIndex((h) => h.startsWith(needle));
      return idx === -1 ? fallback : idx;
    };
    qi = find("question", 0);
    ci = find("categor", 1);
    ai = find("answer", 2);
  }

  return matrix
    .slice(looksLikeHeader ? 1 : 0)
    .map((row) => ({
      question: normalise(row[qi]),
      answer: normalise(row[ai]),
      category: normalise(row[ci]),
    }))
    .filter((r) => r.question && r.answer && r.category);
}

export function ImportDialog({
  token,
  existingCategories,
  reload,
}: {
  token: string;
  existingCategories: string[];
  reload: () => Promise<void>;
}) {
  const runImport = useServerFn(bulkImport);
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [fileName, setFileName] = useState("");
  const [newCats, setNewCats] = useState<Record<string, string>>({});

  function reset() {
    setRows([]);
    setNewCats({});
    setFileName("");
    if (inputRef.current) inputRef.current.value = "";
  }

  async function handleFile(file: File) {
    setParsing(true);
    try {
      const parsed = await parseFile(file);
      if (!parsed.length) {
        toast.error("No valid rows found. Expected columns: question, category, answer.");
        reset();
        return;
      }
      const known = new Set(existingCategories.map((c) => c.trim().toLowerCase()));
      const missing = new Map<string, string>();
      parsed.forEach((r) => {
        const key = r.category.trim().toLowerCase();
        if (!known.has(key) && !missing.has(key)) missing.set(key, r.category.trim());
      });
      setRows(parsed);
      setFileName(file.name);
      setNewCats(Object.fromEntries([...missing.values()].map((name) => [name, "1"])));
      setOpen(true);
    } catch {
      toast.error("Could not read that file. Use a .csv or .xlsx file.");
      reset();
    } finally {
      setParsing(false);
    }
  }

  async function confirm() {
    const newCategories = Object.entries(newCats).map(([name, value]) => ({
      name,
      questions_to_display: Number(value),
    }));
    if (newCategories.some((c) => !Number.isInteger(c.questions_to_display) || c.questions_to_display < 1)) {
      toast.error("Questions to display must be a whole number greater than 0");
      return;
    }
    setBusy(true);
    try {
      const res = await runImport({ data: { token, rows, newCategories } });
      toast.success(
        `Imported ${res.inserted} question${res.inserted === 1 ? "" : "s"}` +
          (res.created ? ` and added ${res.created} new categor${res.created === 1 ? "y" : "ies"}` : ""),
      );
      setOpen(false);
      reset();
      await reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Import failed");
    } finally {
      setBusy(false);
    }
  }

  const newNames = Object.keys(newCats);

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept=".csv,.xlsx,.xls"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleFile(file);
        }}
      />
      <Button variant="outline" onClick={() => inputRef.current?.click()} disabled={parsing}>
        {parsing ? (
          <Loader2 className="mr-2 size-4 animate-spin" />
        ) : (
          <Upload className="mr-2 size-4" />
        )}
        Import CSV / XLSX
      </Button>

      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) reset();
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Confirm import</DialogTitle>
            <DialogDescription>
              {fileName} — {rows.length} valid row{rows.length === 1 ? "" : "s"} found. Expected
              column order: question, category, answer.
            </DialogDescription>
          </DialogHeader>

          {newNames.length > 0 ? (
            <div className="space-y-4 py-2">
              <p className="text-sm text-muted-foreground">
                {newNames.length} new categor{newNames.length === 1 ? "y" : "ies"} will be created.
                Set how many questions each should display.
              </p>
              {newNames.map((name) => (
                <div key={name} className="flex items-center justify-between gap-4">
                  <Label className="flex-1 truncate" htmlFor={`imp-${name}`}>
                    {name}
                  </Label>
                  <Input
                    id={`imp-${name}`}
                    type="number"
                    min={1}
                    className="w-24"
                    value={newCats[name] ?? "1"}
                    onChange={(e) => setNewCats((s) => ({ ...s, [name]: e.target.value }))}
                  />
                </div>
              ))}
            </div>
          ) : (
            <p className="py-2 text-sm text-muted-foreground">
              All categories in this file already exist.
            </p>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={confirm} disabled={busy}>
              {busy && <Loader2 className="mr-2 size-4 animate-spin" />}
              Import {rows.length} question{rows.length === 1 ? "" : "s"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
