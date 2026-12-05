"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileSearch, Inbox, Loader2, Search, Settings } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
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
import type { SearchResult } from "@/services/search";
import { NAV_ITEMS } from "./nav-items";

const COMMANDS = [
  ...NAV_ITEMS.map((i) => ({ href: i.href, label: `Go to ${i.label}`, icon: i.icon })),
  { href: "/settings", label: "Open Settings", icon: Settings },
];

/**
 * Global command palette (Ctrl/⌘+K): quick capture to Inbox, live universal
 * search across all modules, and instant navigation.
 */
export function CommandMenu() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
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

  useEffect(() => {
    const q = query.trim();
    if (!open || q.length < 2) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        if (res.ok) {
          const data = (await res.json()) as { results?: SearchResult[] };
          setSearchResults((data.results ?? []).slice(0, 6));
        }
      } catch {
        // ignore abort
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [open, query]);

  const trimmed = query.trim();
  const navMatches = COMMANDS.filter((c) => c.label.toLowerCase().includes(trimmed.toLowerCase()));
  const options: Array<
    | { kind: "capture"; label: string }
    | { kind: "result"; result: SearchResult }
    | { kind: "nav"; href: string; label: string; icon: (typeof COMMANDS)[number]["icon"] }
  > = [
    ...(trimmed ? [{ kind: "capture" as const, label: `Capture to Inbox: "${trimmed}"` }] : []),
    ...searchResults.map((result) => ({ kind: "result" as const, result })),
    ...navMatches.map((c) => ({ kind: "nav" as const, ...c })),
  ];

  function selectOption(opt: (typeof options)[number]) {
    if (opt.kind === "nav") {
      setOpen(false);
      router.push(opt.href);
      return;
    }
    if (opt.kind === "result") {
      setOpen(false);
      router.push(opt.result.href);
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
      setSearchResults([]);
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
        <span className="flex-1 text-left">Search, capture, or jump…</span>
        <kbd className="hidden rounded border bg-muted px-1.5 font-mono text-[10px] sm:inline">Ctrl K</kbd>
      </Button>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="gap-0 p-0 sm:max-w-md">
          <DialogHeader className="sr-only">
            <DialogTitle>Command menu</DialogTitle>
            <DialogDescription>Search Personal OS, capture to Inbox, or jump to a section.</DialogDescription>
          </DialogHeader>
          <div className="border-b p-2">
            <Input
              autoFocus
              value={query}
              placeholder="Search everything, capture to Inbox, or jump…"
              aria-label="Command"
              aria-controls="command-results"
              aria-activedescendant={options[index] ? `cmd-${index}` : undefined}
              disabled={pending}
              onChange={(e) => {
                const val = e.target.value;
                setQuery(val);
                setIndex(0);
                if (val.trim().length < 2) setSearchResults([]);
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
                key={
                  opt.kind === "capture"
                    ? "capture"
                    : opt.kind === "result"
                      ? `res-${opt.result.kind}-${opt.result.id}`
                      : opt.href
                }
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
                ) : opt.kind === "result" ? (
                  <FileSearch className="size-4 text-muted-foreground" aria-hidden />
                ) : (
                  <opt.icon className="size-4 text-muted-foreground" aria-hidden />
                )}
                <span className="flex-1 truncate">
                  {opt.kind === "result" ? opt.result.title : opt.label}
                </span>
                {opt.kind === "result" ? (
                  <Badge variant="outline" className="text-[10px] capitalize">
                    {opt.result.kind}
                  </Badge>
                ) : null}
              </li>
            ))}
          </ul>
          <p className="border-t px-3 py-2 text-xs text-muted-foreground">
            Press Enter to capture, open a match, or navigate.
          </p>
        </DialogContent>
      </Dialog>
    </>
  );
}
