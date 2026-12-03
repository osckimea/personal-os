"use client";

import { useState, useTransition } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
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
import type { CategoryRow } from "@/services/categories";
import { createCategoryAction, deleteCategoryAction } from "../actions";

const PRESET_COLORS = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#64748b"];

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: CategoryRow[];
};

export function CategoriesDialog({ open, onOpenChange, categories }: Props) {
  const [name, setName] = useState("");
  const [color, setColor] = useState(PRESET_COLORS[0]);
  const [pending, startTransition] = useTransition();

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    startTransition(async () => {
      const res = await createCategoryAction({ name: trimmed, color });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setName("");
      toast.success(res.message ?? "Category added.");
    });
  }

  function handleDelete(id: string) {
    startTransition(async () => {
      const res = await deleteCategoryAction(id);
      if (!res.ok) toast.error(res.error);
      else toast.success("Category removed.");
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Life categories</DialogTitle>
          <DialogDescription>Organize tasks and projects by area of life.</DialogDescription>
        </DialogHeader>

        <ul className="grid max-h-60 gap-1.5 overflow-y-auto">
          {categories.map((c) => (
            <li key={c.id} className="flex items-center gap-2.5 rounded-md border px-3 py-2 text-sm">
              <span
                className="size-3 shrink-0 rounded-full"
                style={{ backgroundColor: c.color ?? "#6366f1" }}
                aria-hidden
              />
              <span className="flex-1">{c.name}</span>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={`Delete ${c.name}`}
                disabled={pending}
                onClick={() => handleDelete(c.id)}
              >
                <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" aria-hidden />
              </Button>
            </li>
          ))}
        </ul>

        <form onSubmit={handleCreate} className="grid gap-3 border-t pt-3">
          <div className="flex gap-2">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="New category name…"
              aria-label="New category name"
              disabled={pending}
            />
            <Button type="submit" size="sm" disabled={pending || !name.trim()}>
              {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Plus className="size-4" aria-hidden />}
              Add
            </Button>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">Color:</span>
            {PRESET_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={`Choose color ${hex}`}
                onClick={() => setColor(hex)}
                className="size-5 rounded-full transition-transform"
                style={{
                  backgroundColor: hex,
                  outline: color === hex ? "2px solid currentColor" : "none",
                  outlineOffset: "2px",
                }}
              />
            ))}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
