"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  Archive,
  ArrowRight,
  CheckCircle2,
  FileText,
  HelpCircle,
  Inbox as InboxIcon,
  Lightbulb,
  Loader2,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/components/page";
import { formatShortDue } from "@/lib/dates";
import { inboxAnalysisSchema, type InboxAnalysis, type InboxSuggestion } from "@/lib/ai/schemas";
import type { InboxItemRow } from "@/services/inbox";
import type { CategoryRow } from "@/services/categories";
import type { ProjectWithStats } from "@/services/projects";
import { TaskFormDialog } from "@/features/tasks/components/task-form-dialog";
import { analyzeInboxItemAction } from "@/features/assistant/actions";
import {
  archiveInboxAction,
  classifyInboxAction,
  convertInboxToNoteAction,
  deleteInboxAction,
} from "../actions";
import { INBOX_ITEM_TYPES, type InboxItemType } from "../schemas";
import { QuickCaptureBar } from "./quick-capture-bar";

type Props = {
  items: InboxItemRow[];
  categories: CategoryRow[];
  projects: ProjectWithStats[];
  timezone: string;
};

const TYPE_LABELS: Record<string, string> = {
  unclassified: "Unclassified",
  task: "Task",
  event: "Event",
  note: "Note",
  idea: "Idea",
  goal: "Goal",
  multiple: "Multiple",
};

function parseSavedAnalysis(raw: unknown): InboxAnalysis | null {
  if (!raw || typeof raw !== "object") return null;
  const parsed = inboxAnalysisSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

type ConvertingState = {
  id: string;
  content: string;
  suggestion?: InboxSuggestion;
};

export function InboxView({ items, categories, projects, timezone }: Props) {
  const [converting, setConverting] = useState<ConvertingState | null>(null);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const unprocessed = items.filter((i) =>
    ["unprocessed", "processing", "needs_clarification"].includes(i.status),
  );
  const history = items.filter((i) => ["processed", "archived"].includes(i.status));

  function handleClassify(id: string, itemType: InboxItemType) {
    setPendingKey(id);
    startTransition(async () => {
      const res = await classifyInboxAction(id, itemType);
      setPendingKey(null);
      if (!res.ok) toast.error(res.error);
    });
  }

  function handleAnalyze(id: string) {
    setPendingKey(`ai-${id}`);
    startTransition(async () => {
      const res = await analyzeInboxItemAction(id);
      setPendingKey(null);
      if (!res.ok) toast.error(res.error);
      else if (res.message) toast.success(res.message);
    });
  }

  function handleSaveNote(item: InboxItemRow, noteType: "note" | "idea", title?: string) {
    setPendingKey(item.id);
    startTransition(async () => {
      const res = await convertInboxToNoteAction({
        inboxItemId: item.id,
        title: title ?? null,
        content: item.content,
        noteType,
      });
      setPendingKey(null);
      if (!res.ok) toast.error(res.error);
      else if (res.message) toast.success(res.message);
    });
  }

  function handleArchive(id: string) {
    setPendingKey(id);
    startTransition(async () => {
      const res = await archiveInboxAction(id);
      setPendingKey(null);
      if (!res.ok) toast.error(res.error);
      else if (res.message) toast.success(res.message);
    });
  }

  function handleDelete(id: string) {
    setPendingKey(id);
    startTransition(async () => {
      const res = await deleteInboxAction(id);
      setPendingKey(null);
      if (!res.ok) toast.error(res.error);
      else if (res.message) toast.success(res.message);
    });
  }

  const matchedCategoryId = converting?.suggestion?.categoryHint
    ? categories.find(
        (c) => c.name.toLowerCase() === converting.suggestion!.categoryHint!.toLowerCase(),
      )?.id ?? null
    : null;

  return (
    <div className="grid gap-6">
      <QuickCaptureBar showTypeSelector autoFocus />

      <Tabs defaultValue="unprocessed">
        <TabsList>
          <TabsTrigger value="unprocessed">Unprocessed ({unprocessed.length})</TabsTrigger>
          <TabsTrigger value="history">Processed &amp; Archived ({history.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="unprocessed" className="mt-4">
          {unprocessed.length === 0 ? (
            <EmptyState
              icon={InboxIcon}
              title="Inbox zero"
              description="Capture anything on your mind above — tasks, ideas, notes, or commitments. Your original words are always preserved."
            />
          ) : (
            <div className="grid gap-3">
              {unprocessed.map((item) => {
                const busy = pendingKey === item.id || pendingKey === `ai-${item.id}`;
                const analyzing = pendingKey === `ai-${item.id}`;
                const analysis = parseSavedAnalysis(item.ai_metadata);

                return (
                  <Card key={item.id} className="py-4">
                    <CardContent className="grid gap-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className="whitespace-pre-wrap text-sm leading-relaxed">{item.content}</p>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {formatShortDue(item.created_at, timezone)}
                        </span>
                      </div>

                      {analysis ? (
                        <div className="grid gap-2.5 rounded-lg border bg-muted/30 p-3 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="secondary" className="gap-1 text-[10px]">
                              <Sparkles className="size-3" aria-hidden />
                              AI suggestion · {Math.round(analysis.confidence * 100)}%
                            </Badge>
                            <span className="text-muted-foreground">{analysis.summary}</span>
                          </div>

                          {analysis.clarifyingQuestions.length > 0 ? (
                            <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-amber-800 dark:text-amber-300">
                              <HelpCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                              <div className="grid gap-0.5">
                                {analysis.clarifyingQuestions.map((q, idx) => (
                                  <p key={idx}>{q}</p>
                                ))}
                              </div>
                            </div>
                          ) : null}

                          <ul className="grid gap-1.5">
                            {analysis.suggestions.map((s, idx) => (
                              <li
                                key={idx}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-background px-2.5 py-2"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <Badge variant="outline" className="text-[10px] capitalize">
                                      {s.itemType}
                                    </Badge>
                                    <span className="font-medium text-foreground">{s.title}</span>
                                  </div>
                                  {s.missingDetails ? (
                                    <p className="mt-0.5 text-[11px] text-amber-700 dark:text-amber-400">
                                      Needs detail: {s.missingDetails}
                                    </p>
                                  ) : null}
                                </div>
                                {s.itemType === "idea" || s.itemType === "note" ? (
                                  <Button
                                    size="xs"
                                    variant="outline"
                                    disabled={busy}
                                    onClick={() => handleSaveNote(item, s.itemType === "idea" ? "idea" : "note", s.title)}
                                  >
                                    Save {s.itemType}
                                  </Button>
                                ) : (
                                  <Button
                                    size="xs"
                                    disabled={busy}
                                    onClick={() =>
                                      setConverting({ id: item.id, content: item.content, suggestion: s })
                                    }
                                  >
                                    Review &amp; save
                                  </Button>
                                )}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : null}

                      <div className="flex flex-wrap items-center gap-2 border-t pt-3">
                        <select
                          aria-label={`Classify "${item.content.slice(0, 30)}"`}
                          value={INBOX_ITEM_TYPES.includes(item.item_type as InboxItemType) ? item.item_type : "unclassified"}
                          disabled={busy}
                          onChange={(e) => handleClassify(item.id, e.target.value as InboxItemType)}
                          className="h-8 rounded-md border border-input bg-transparent px-2 text-xs shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-ring dark:bg-input/30"
                        >
                          {INBOX_ITEM_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {TYPE_LABELS[t]}
                            </option>
                          ))}
                        </select>

                        <Button
                          size="xs"
                          variant="secondary"
                          disabled={busy}
                          onClick={() => handleAnalyze(item.id)}
                        >
                          {analyzing ? (
                            <Loader2 className="size-3.5 animate-spin" aria-hidden />
                          ) : (
                            <Sparkles className="size-3.5" aria-hidden />
                          )}
                          Analyze with AI
                        </Button>

                        <Button
                          size="xs"
                          disabled={busy}
                          onClick={() => setConverting({ id: item.id, content: item.content })}
                        >
                          <ArrowRight className="size-3.5" aria-hidden />
                          Convert to task
                        </Button>

                        <Button
                          size="xs"
                          variant="outline"
                          disabled={busy}
                          onClick={() =>
                            handleSaveNote(item, item.item_type === "idea" ? "idea" : "note")
                          }
                        >
                          {item.item_type === "idea" ? (
                            <Lightbulb className="size-3.5" aria-hidden />
                          ) : (
                            <FileText className="size-3.5" aria-hidden />
                          )}
                          {item.item_type === "idea" ? "Save as idea" : "Save as note"}
                        </Button>

                        <div className="ml-auto flex items-center gap-1">
                          <Button
                            size="icon-xs"
                            variant="ghost"
                            aria-label="Archive"
                            disabled={busy}
                            onClick={() => handleArchive(item.id)}
                          >
                            <Archive className="size-3.5" aria-hidden />
                          </Button>
                          <Button
                            size="icon-xs"
                            variant="ghost"
                            aria-label="Delete"
                            disabled={busy}
                            onClick={() => handleDelete(item.id)}
                          >
                            <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" aria-hidden />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="history" className="mt-4">
          {history.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="No processed items yet"
              description="Converted and archived inbox entries stay here so you never lose your original capture."
            />
          ) : (
            <div className="grid gap-2.5">
              {history.map((item) => (
                <Card key={item.id} className="py-3">
                  <CardContent className="flex flex-wrap items-start justify-between gap-2">
                    <div className="grid gap-1">
                      <p className="whitespace-pre-wrap text-sm text-muted-foreground">{item.content}</p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <Badge variant="secondary">
                          {item.status === "processed"
                            ? `Converted to ${item.converted_entity_type ?? item.item_type}`
                            : "Archived"}
                        </Badge>
                        {item.converted_entity_type === "task" ? (
                          <Link href="/tasks" className="underline underline-offset-4 hover:text-foreground">
                            View in Tasks
                          </Link>
                        ) : null}
                      </div>
                    </div>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {formatShortDue(item.created_at, timezone)}
                    </span>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {converting ? (
        <TaskFormDialog
          key={`${converting.id}-${converting.suggestion?.title ?? "raw"}`}
          open={Boolean(converting)}
          onOpenChange={(open) => {
            if (!open) setConverting(null);
          }}
          categories={categories}
          projects={projects}
          inboxItem={{
            id: converting.id,
            content: converting.content,
            suggestedTitle: converting.suggestion?.title,
            suggestedDescription: converting.suggestion?.description,
            suggestedPriority: converting.suggestion?.priority,
            suggestedDueAt: converting.suggestion?.dueAt,
            suggestedMinutes: converting.suggestion?.estimatedMinutes,
            suggestedCategoryId: matchedCategoryId,
          }}
        />
      ) : null}
    </div>
  );
}
