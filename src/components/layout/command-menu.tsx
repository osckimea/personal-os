"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Inbox, Loader2, Search, Settings } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { captureAction } from "@/features/inbox/actions";
import { NAV_ITEMS } from "./nav-items";

const COMMANDS = [
  ...NAV_ITEMS.map((i) => ({ href: i.href, label: `Go to ${i.label}`, icon: i.icon })),
  { href: "/settings", label: "Open Settings", icon: Settings },
];

/**
 * Global command palette (Ctrl/⌘+K): jump to any section or capture directly
 * to Inbox from anywhere in the app. AI assistant commands plug in during Phase 3.
 */
export function CommandMenu() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const trimmed = query.trim();
  const navMatches = COMMANDS.filter((c) => c.label.toLowerCase().includes(trimmed.toLowerCase()));
  const options: Array<
    | { kind: "capture"; label: string }
    | { kind: "nav"; href: string; label: string; icon: (typeof COMMANDS)[number]["icon"] }
  > = [
    ...(trimmed ? [{ kind: "capture" as const, label: `Capture to Inbox: "${trimmed}"` }] : []),
    ...navMatches.map((c) => ({ kind: "nav" as const, ...c })),
  ];

  function selectOption(opt: (typeof options)[number]) {
    if (opt.kind === "nav") {
      setOpen(false);
      router.push(opt.href);
      return;
    }
    startTransition(async () => {
      const res = await captureAction(trimmed);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Captured to Inbox.");
      setOpen(false);
      setQuery("");
      setIndex(0);
    });
  }

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (!next) {
      setQuery("");
      setIndex(0);
    }
  }

  return (
    <>
      <Button
        variant="outline"
        className="w-full justify-start gap-2 text-muted-foreground md:w-64"
        onClick={() => setOpen(true)}
      >
        <Search className="size-4" aria-hidden />
        <span className="flex-1 text-left">Capture or jump to…</span>
        <kbd className="hidden rounded border bg-muted px-1.5 font-mono text-[10px] sm:inline">Ctrl K</kbd>
      </Button>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="gap-0 p-0 sm:max-w-md">
          <DialogHeader className="sr-only">
            <DialogTitle>Command menu</DialogTitle>
            <DialogDescription>Capture to Inbox or jump to a section of Personal OS.</DialogDescription>
          </DialogHeader>
          <div className="border-b p-2">
            <Input
              autoFocus
              value={query}
              placeholder="Type anything to capture, or jump to a section…"
              aria-label="Command"
              aria-controls="command-results"
              aria-activedescendant={options[index] ? `cmd-${index}` : undefined}
              disabled={pending}
              onChange={(e) => {
                setQuery(e.target.value);
                setIndex(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setIndex((i) => Math.min(i + 1, options.length - 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setIndex((i) => Math.max(i - 1, 0));
                } else if (e.key === "Enter" && options[index]) {
                  e.preventDefault();
                  selectOption(options[index]);
                }
              }}
              className="border-0 shadow-none focus-visible:ring-0"
            />
          </div>
          <ul id="command-results" role="listbox" className="max-h-72 overflow-y-auto p-1">
            {options.map((opt, i) => (
              <li
                key={opt.kind === "capture" ? "capture" : opt.href}
                id={`cmd-${i}`}
                role="option"
                aria-selected={i === index}
                onMouseEnter={() => setIndex(i)}
                onClick={() => selectOption(opt)}
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm",
                  i === index && "bg-accent text-accent-foreground",
                )}
              >
                {opt.kind === "capture" ? (
                  pending ? (
                    <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden />
                  ) : (
                    <Inbox className="size-4 text-primary" aria-hidden />
                  )
                ) : (
                  <opt.icon className="size-4 text-muted-foreground" aria-hidden />
                )}
                <span className="truncate">{opt.label}</span>
              </li>
            ))}
          </ul>
          <p className="border-t px-3 py-2 text-xs text-muted-foreground">
            Press Enter to capture to Inbox or navigate. AI assistant commands arrive in Phase 3.
          </p>
        </DialogContent>
      </Dialog>
    </>
  );
}
