"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  Archive,
  ArrowRight,
  CheckCircle2,
  FileText,
  Inbox as InboxIcon,
  Lightbulb,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/components/page";
import { formatShortDue } from "@/lib/dates";
import type { InboxItemRow } from "@/services/inbox";
import type { CategoryRow } from "@/services/categories";
import type { ProjectWithStats } from "@/services/projects";
import { TaskFormDialog } from "@/features/tasks/components/task-form-dialog";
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

export function InboxView({ items, categories, projects, timezone }: Props) {
  const [convertingItem, setConvertingItem] = useState<InboxItemRow | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const unprocessed = items.filter((i) =>
    ["unprocessed", "processing", "needs_clarification"].includes(i.status),
  );
  const history = items.filter((i) => ["processed", "archived"].includes(i.status));

  function handleClassify(id: string, itemType: InboxItemType) {
    setPendingId(id);
    startTransition(async () => {
      const res = await classifyInboxAction(id, itemType);
      setPendingId(null);
      if (!res.ok) toast.error(res.error);
    });
  }

  function handleSaveNote(item: InboxItemRow, noteType: "note" | "idea") {
    setPendingId(item.id);
    startTransition(async () => {
      const res = await convertInboxToNoteAction({
        inboxItemId: item.id,
        content: item.content,
        noteType,
      });
      setPendingId(null);
      if (!res.ok) toast.error(res.error);
      else if (res.message) toast.success(res.message);
    });
  }

  function handleArchive(id: string) {
    setPendingId(id);
    startTransition(async () => {
      const res = await archiveInboxAction(id);
      setPendingId(null);
      if (!res.ok) toast.error(res.error);
      else if (res.message) toast.success(res.message);
    });
  }

  function handleDelete(id: string) {
    setPendingId(id);
    startTransition(async () => {
      const res = await deleteInboxAction(id);
      setPendingId(null);
      if (!res.ok) toast.error(res.error);
      else if (res.message) toast.success(res.message);
    });
  }

  return (
    <div className="grid gap-6">
      <QuickCaptureBar showTypeSelector autoFocus />

      <Tabs defaultValue="unprocessed">
        <TabsList>
          <TabsTrigger value="unprocessed">
            Unprocessed ({unprocessed.length})
          </TabsTrigger>
          <TabsTrigger value="history">
            Processed &amp; Archived ({history.length})
          </TabsTrigger>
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
                const busy = pendingId === item.id;
                return (
                  <Card key={item.id} className="py-4">
                    <CardContent className="grid gap-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className="whitespace-pre-wrap text-sm leading-relaxed">{item.content}</p>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {formatShortDue(item.created_at, timezone)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 border-t pt-3">
                        <select
                          aria-label={`Classify "${item.content.slice(0, 30)}"`}
                          value={item.item_type}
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
                          disabled={busy}
                          onClick={() => setConvertingItem(item)}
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

      {convertingItem ? (
        <TaskFormDialog
          key={convertingItem.id}
          open={Boolean(convertingItem)}
          onOpenChange={(open) => {
            if (!open) setConvertingItem(null);
          }}
          categories={categories}
          projects={projects}
          inboxItem={{ id: convertingItem.id, content: convertingItem.content }}
        />
      ) : null}
    </div>
  );
}
