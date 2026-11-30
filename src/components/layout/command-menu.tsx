"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Settings } from "lucide-react";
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
import { NAV_ITEMS } from "./nav-items";

const COMMANDS = [
  ...NAV_ITEMS.map((i) => ({ href: i.href, label: `Go to ${i.label}`, icon: i.icon })),
  { href: "/settings", label: "Open Settings", icon: Settings },
];

/**
 * Global command palette (Ctrl/⌘+K). Phase 0: navigation only.
 * Quick capture (Phase 1) and the AI assistant (Phase 3) will plug in here.
 */
export function CommandMenu() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);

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

  const results = COMMANDS.filter((c) => c.label.toLowerCase().includes(query.trim().toLowerCase()));

  function run(href: string) {
    setOpen(false);
    router.push(href);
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
        <span className="flex-1 text-left">Search or jump to…</span>
        <kbd className="hidden rounded border bg-muted px-1.5 font-mono text-[10px] sm:inline">Ctrl K</kbd>
      </Button>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="gap-0 p-0 sm:max-w-md">
          <DialogHeader className="sr-only">
            <DialogTitle>Command menu</DialogTitle>
            <DialogDescription>Jump to a section of Personal OS.</DialogDescription>
          </DialogHeader>
          <div className="border-b p-2">
            <Input
              autoFocus
              value={query}
              placeholder="Type a command…"
              aria-label="Command"
              aria-controls="command-results"
              aria-activedescendant={results[index] ? `cmd-${index}` : undefined}
              onChange={(e) => {
                setQuery(e.target.value);
                setIndex(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setIndex((i) => Math.min(i + 1, results.length - 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setIndex((i) => Math.max(i - 1, 0));
                } else if (e.key === "Enter" && results[index]) {
                  e.preventDefault();
                  run(results[index].href);
                }
              }}
              className="border-0 shadow-none focus-visible:ring-0"
            />
          </div>
          <ul id="command-results" role="listbox" className="max-h-72 overflow-y-auto p-1">
            {results.length === 0 ? (
              <li className="px-3 py-6 text-center text-sm text-muted-foreground">No matching commands.</li>
            ) : (
              results.map((c, i) => (
                <li
                  key={c.href}
                  id={`cmd-${i}`}
                  role="option"
                  aria-selected={i === index}
                  onMouseEnter={() => setIndex(i)}
                  onClick={() => run(c.href)}
                  className={cn(
                    "flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm",
                    i === index && "bg-accent text-accent-foreground",
                  )}
                >
                  <c.icon className="size-4 text-muted-foreground" aria-hidden />
                  {c.label}
                </li>
              ))
            )}
          </ul>
          <p className="border-t px-3 py-2 text-xs text-muted-foreground">
            Quick capture and the AI assistant will live here in upcoming phases.
          </p>
        </DialogContent>
      </Dialog>
    </>
  );
}
