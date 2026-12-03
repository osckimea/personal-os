"use client";

import { useState, useTransition } from "react";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { captureAction } from "../actions";
import type { InboxItemType } from "../schemas";

type Props = {
  placeholder?: string;
  showTypeSelector?: boolean;
  autoFocus?: boolean;
};

export function QuickCaptureBar({
  placeholder = "Capture a task, idea, reminder, or note…",
  showTypeSelector = false,
  autoFocus = false,
}: Props) {
  const [content, setContent] = useState("");
  const [itemType, setItemType] = useState<InboxItemType>("unclassified");
  const [pending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = content.trim();
    if (!trimmed) return;

    startTransition(async () => {
      const res = await captureAction(trimmed, itemType);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setContent("");
      setItemType("unclassified");
      toast.success(res.message ?? "Captured to Inbox.");
    });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2 sm:flex-row">
      <Input
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder={placeholder}
        aria-label="Quick capture"
        autoFocus={autoFocus}
        disabled={pending}
        className="flex-1"
      />
      <div className="flex gap-2">
        {showTypeSelector ? (
          <select
            aria-label="Capture type"
            value={itemType}
            onChange={(e) => setItemType(e.target.value as InboxItemType)}
            disabled={pending}
            className="h-9 rounded-md border border-input bg-transparent px-2.5 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30"
          >
            <option value="unclassified">Unclassified</option>
            <option value="task">Task</option>
            <option value="event">Event</option>
            <option value="note">Note</option>
            <option value="idea">Idea</option>
            <option value="goal">Goal</option>
          </select>
        ) : null}
        <Button type="submit" disabled={pending || !content.trim()} className="shrink-0">
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Plus className="size-4" aria-hidden />}
          Capture
        </Button>
      </div>
    </form>
  );
}
