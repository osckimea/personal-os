"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  BookOpen,
  ExternalLink,
  FileText,
  Library,
  Lightbulb,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/page";
import { formatShortDue } from "@/lib/dates";
import type { CategoryRow } from "@/services/categories";
import type { NoteRow } from "@/services/notes";
import type { SearchResult } from "@/services/search";
import { createNoteAction, deleteNoteAction, updateNoteAction } from "../actions";
import type { NoteType } from "../schemas";

type Props = {
  notes: NoteRow[];
  categories: CategoryRow[];
  timezone: string;
};

const selectClass =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30";

export function KnowledgeWorkspace({ notes, categories, timezone }: Props) {
  const [typeFilter, setTypeFilter] = useState<"all" | NoteType>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [universalResults, setUniversalResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<NoteRow | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [noteType, setNoteType] = useState<NoteType>("note");
  const [url, setUrl] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  // Debounced universal search across all modules
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        if (res.ok) {
          const data = (await res.json()) as { results?: SearchResult[] };
          setUniversalResults(data.results ?? []);
        }
      } catch {
        // ignore abort
      } finally {
        setSearching(false);
      }
    }, 220);

    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [searchQuery]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notes.filter((n) => {
      if (typeFilter !== "all" && n.note_type !== typeFilter) return false;
      if (q && !(n.title ?? "").toLowerCase().includes(q) && !n.content.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [notes, typeFilter, searchQuery]);

  function openNew(defaultType: NoteType = "note") {
    setEditingNote(null);
    setTitle("");
    setContent("");
    setNoteType(defaultType);
    setUrl("");
    setCategoryId("");
    setError(null);
    setDialogOpen(true);
  }

  function openEdit(n: NoteRow) {
    setEditingNote(n);
    setTitle(n.title ?? "");
    setContent(n.content);
    setNoteType((n.note_type as NoteType) ?? "note");
    setUrl(n.url ?? "");
    setCategoryId(n.category_id ?? "");
    setError(null);
    setDialogOpen(true);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const payload = {
      title: title.trim() || null,
      content,
      noteType,
      url: url.trim() || null,
      categoryId: categoryId || null,
    };

    startTransition(async () => {
      const res = editingNote
        ? await updateNoteAction(editingNote.id, payload)
        : await createNoteAction(payload);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      if (res.message) toast.success(res.message);
      setDialogOpen(false);
    });
  }

  function handleDelete(id: string) {
    startTransition(async () => {
      const res = await deleteNoteAction(id);
      if (!res.ok) toast.error(res.error);
      else toast.success("Removed from Knowledge.");
    });
  }

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" aria-hidden />
          <Input
            value={searchQuery}
            onChange={(e) => {
              const val = e.target.value;
              setSearchQuery(val);
              if (val.trim().length < 2) setUniversalResults([]);
            }}
            placeholder="Universal search across notes, tasks, goals, habits, events…"
            aria-label="Universal search"
            className="pl-9"
          />
        </div>
        <Button size="sm" onClick={() => openNew("note")}>
          <Plus className="size-4" aria-hidden />
          New entry
        </Button>
      </div>

      {searchQuery.trim().length >= 2 ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              Universal search results
              {searching ? <Loader2 className="size-3.5 animate-spin text-muted-foreground" aria-hidden /> : null}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {universalResults.length === 0 && !searching ? (
              <p className="text-xs text-muted-foreground">No matches across Personal OS.</p>
            ) : (
              <ul className="grid gap-1.5">
                {universalResults.map((r) => (
                  <li key={`${r.kind}-${r.id}`}>
                    <Link
                      href={r.href}
                      className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm transition-colors hover:bg-accent"
                    >
                      <span className="truncate font-medium">{r.title}</span>
                      <Badge variant="secondary" className="shrink-0 text-[10px] capitalize">
                        {r.kind}
                      </Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      ) : null}

      <Tabs value={typeFilter} onValueChange={(v) => setTypeFilter(v as "all" | NoteType)}>
        <TabsList>
          <TabsTrigger value="all">All ({notes.length})</TabsTrigger>
          <TabsTrigger value="note">
            Notes ({notes.filter((n) => n.note_type === "note").length})
          </TabsTrigger>
          <TabsTrigger value="idea">
            Ideas ({notes.filter((n) => n.note_type === "idea").length})
          </TabsTrigger>
          <TabsTrigger value="reference">
            References ({notes.filter((n) => n.note_type === "reference").length})
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {filteredNotes.length === 0 ? (
        <EmptyState
          icon={Library}
          title={notes.length === 0 ? "Your Knowledge library is empty" : "No matching entries"}
          description="Save notes, ideas, reflections, and reference links so you can find them anytime."
        >
          {notes.length === 0 ? (
            <Button size="sm" onClick={() => openNew("note")}>
              <Plus className="size-4" aria-hidden />
              Add your first note
            </Button>
          ) : null}
        </EmptyState>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {filteredNotes.map((n) => {
            const cat = n.category_id ? categoryById.get(n.category_id) : null;
            const Icon =
              n.note_type === "idea"
                ? Lightbulb
                : n.note_type === "reference"
                  ? BookOpen
                  : FileText;

            return (
              <Card key={n.id} className="flex flex-col">
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                        <CardTitle className="truncate text-base">
                          {n.title || "Untitled"}
                        </CardTitle>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <Badge variant="outline" className="text-[10px] capitalize">
                          {n.note_type}
                        </Badge>
                        {cat ? <span>{cat.name}</span> : null}
                        <span>{formatShortDue(n.updated_at, timezone)}</span>
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        aria-label={`Edit ${n.title || "note"}`}
                        onClick={() => openEdit(n)}
                      >
                        <Pencil className="size-3.5 text-muted-foreground" aria-hidden />
                      </Button>
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        aria-label={`Delete ${n.title || "note"}`}
                        disabled={pending}
                        onClick={() => handleDelete(n.id)}
                      >
                        <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" aria-hidden />
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="grid gap-2">
                  <p className="line-clamp-4 whitespace-pre-wrap text-sm text-muted-foreground">
                    {n.content}
                  </p>
                  {n.url ? (
                    <a
                      href={n.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                    >
                      <ExternalLink className="size-3" aria-hidden />
                      {n.url}
                    </a>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingNote ? "Edit entry" : "New Knowledge entry"}</DialogTitle>
            <DialogDescription>Store a note, idea, or saved reference link.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="grid gap-4">
            {error ? (
              <p className="rounded-md border border-destructive/30 bg-destructive/10 p-2.5 text-sm text-destructive" role="alert">
                {error}
              </p>
            ) : null}

            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="note-type">Type</Label>
                <select
                  id="note-type"
                  value={noteType}
                  onChange={(e) => setNoteType(e.target.value as NoteType)}
                  className={selectClass}
                >
                  <option value="note">Note</option>
                  <option value="idea">Idea</option>
                  <option value="reference">Reference</option>
                </select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="note-cat">Category</Label>
                <select
                  id="note-cat"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className={selectClass}
                >
                  <option value="">None</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="note-title">Title</Label>
              <Input
                id="note-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Optional heading"
                autoFocus
              />
            </div>

            {noteType === "reference" ? (
              <div className="grid gap-1.5">
                <Label htmlFor="note-url">Reference URL</Label>
                <Input
                  id="note-url"
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://…"
                />
              </div>
            ) : null}

            <div className="grid gap-1.5">
              <Label htmlFor="note-content">Content</Label>
              <Textarea
                id="note-content"
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={5}
                required
                placeholder="Write your note, idea, or summary…"
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
                {editingNote ? "Save changes" : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
