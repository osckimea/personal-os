"use client";

import { useState, useTransition } from "react";
import { Check, Loader2, Send, Sparkles, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { proposedActionSchema, type ProposedAction } from "@/lib/ai/schemas";
import type { AIMessageRow } from "@/services/ai";
import {
  approveAssistantActionsAction,
  clearAssistantHistoryAction,
  rejectAssistantActionsAction,
  sendAssistantMessageAction,
} from "../actions";

function parseActions(raw: unknown): ProposedAction[] {
  if (!Array.isArray(raw)) return [];
  const out: ProposedAction[] = [];
  for (const item of raw) {
    const parsed = proposedActionSchema.safeParse(item);
    if (parsed.success) out.push(parsed.data);
  }
  return out;
}

type Props = {
  initialMessages: AIMessageRow[];
  configured: boolean;
};

export function AssistantDrawer({ initialMessages, configured }: Props) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;
    setPendingKey("send");
    startTransition(async () => {
      const res = await sendAssistantMessageAction(trimmed);
      setPendingKey(null);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setInput("");
    });
  }

  function handleApprove(messageId: string) {
    setPendingKey(`approve-${messageId}`);
    startTransition(async () => {
      const res = await approveAssistantActionsAction(messageId);
      setPendingKey(null);
      if (!res.ok) toast.error(res.error);
      else if (res.message) toast.success(res.message);
    });
  }

  function handleReject(messageId: string) {
    setPendingKey(`reject-${messageId}`);
    startTransition(async () => {
      const res = await rejectAssistantActionsAction(messageId);
      setPendingKey(null);
      if (!res.ok) toast.error(res.error);
    });
  }

  function handleClear() {
    setPendingKey("clear");
    startTransition(async () => {
      const res = await clearAssistantHistoryAction();
      setPendingKey(null);
      if (!res.ok) toast.error(res.error);
      else toast.success("Conversation cleared.");
    });
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button size="sm" variant="secondary" className="gap-1.5">
          <Sparkles className="size-3.5" aria-hidden />
          <span>Ask AI</span>
        </Button>
      </SheetTrigger>
      <SheetContent className="flex h-full flex-col gap-0 p-0 sm:max-w-md">
        <SheetHeader className="border-b px-4 py-3.5 pr-12">
          <div className="flex items-center justify-between gap-2">
            <div>
              <SheetTitle className="flex items-center gap-1.5 text-base">
                <Sparkles className="size-4 text-primary" aria-hidden />
                AI Assistant
              </SheetTitle>
              <SheetDescription className="text-xs">
                Ask to create, reschedule, defer, or prioritize tasks. Nothing changes until you approve.
              </SheetDescription>
            </div>
            {initialMessages.length > 0 ? (
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label="Clear conversation"
                disabled={pending}
                onClick={handleClear}
              >
                <Trash2 className="size-3.5 text-muted-foreground" aria-hidden />
              </Button>
            ) : null}
          </div>
        </SheetHeader>

        {!configured ? (
          <div className="m-4 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
            <strong>Gemini is not configured yet.</strong> Add <code>GEMINI_API_KEY</code> to{" "}
            <code>.env.local</code> and restart the server to enable AI responses.
          </div>
        ) : null}

        <div className="flex-1 overflow-y-auto px-4 py-4">
          {initialMessages.length === 0 ? (
            <div className="grid gap-3 py-8 text-center text-sm text-muted-foreground">
              <p>Try asking:</p>
              <div className="grid gap-1.5">
                {[
                  "Add a task to renew my passport next Tuesday",
                  "What should I focus on first today?",
                  "Defer my low-priority tasks",
                ].map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => setInput(prompt)}
                    className="rounded-md border px-3 py-2 text-left text-xs transition-colors hover:bg-accent hover:text-foreground"
                  >
                    &ldquo;{prompt}&rdquo;
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="grid gap-3">
              {initialMessages.map((msg) => {
                const isUser = msg.role === "user";
                const actions = isUser ? [] : parseActions(msg.proposed_actions);

                return (
                  <div
                    key={msg.id}
                    className={cn("flex flex-col gap-2", isUser ? "items-end" : "items-start")}
                  >
                    <div
                      className={cn(
                        "max-w-[90%] whitespace-pre-wrap rounded-xl px-3.5 py-2.5 text-sm leading-relaxed",
                        isUser
                          ? "bg-primary text-primary-foreground"
                          : "border bg-muted/40 text-foreground",
                      )}
                    >
                      {msg.content}
                    </div>

                    {actions.length > 0 ? (
                      <div className="w-[90%] rounded-lg border bg-card p-3 text-xs shadow-xs">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="font-medium">Proposed action{actions.length > 1 ? "s" : ""}</span>
                          {msg.action_status === "approved" ? (
                            <Badge variant="default" className="text-[10px]">
                              Approved
                            </Badge>
                          ) : msg.action_status === "rejected" ? (
                            <Badge variant="secondary" className="text-[10px]">
                              Dismissed
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-[10px]">
                              Needs approval
                            </Badge>
                          )}
                        </div>

                        <ul className="mb-3 grid gap-1 text-muted-foreground">
                          {actions.map((a, idx) => (
                            <li key={idx} className="text-foreground">
                              • {a.label}
                            </li>
                          ))}
                        </ul>

                        {msg.action_status === "pending" ? (
                          <div className="flex gap-2">
                            <Button
                              size="xs"
                              disabled={pending}
                              onClick={() => handleApprove(msg.id)}
                            >
                              {pendingKey === `approve-${msg.id}` ? (
                                <Loader2 className="size-3 animate-spin" aria-hidden />
                              ) : (
                                <Check className="size-3" aria-hidden />
                              )}
                              Approve
                            </Button>
                            <Button
                              size="xs"
                              variant="outline"
                              disabled={pending}
                              onClick={() => handleReject(msg.id)}
                            >
                              <X className="size-3" aria-hidden />
                              Dismiss
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <form onSubmit={handleSend} className="flex gap-2 border-t p-3">
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Personal OS…"
            aria-label="Message AI Assistant"
            disabled={pending || !configured}
          />
          <Button type="submit" size="icon" aria-label="Send message" disabled={pending || !configured || !input.trim()}>
            {pendingKey === "send" ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <Send className="size-4" aria-hidden />
            )}
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
