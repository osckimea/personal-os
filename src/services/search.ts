import "server-only";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/services/profile";

export type SearchResult = {
  id: string;
  kind: "task" | "project" | "note" | "goal" | "habit" | "event" | "inbox";
  title: string;
  subtitle?: string | null;
  href: string;
};

/** Escape Postgres ILIKE wildcards. */
function escapeLike(input: string): string {
  return input.replace(/[%_\\]/g, (m) => `\\${m}`);
}

/** Universal RLS-scoped search across all personal modules. */
export async function searchAll(rawQuery: string, limitPerType = 5): Promise<SearchResult[]> {
  const q = rawQuery.trim();
  if (q.length < 2) return [];

  const user = await requireUser();
  const supabase = await createClient();
  const pattern = `%${escapeLike(q)}%`;

  const [tasks, projects, notes, goals, habits, events, inbox] = await Promise.all([
    supabase
      .from("tasks")
      .select("id, title, status")
      .eq("user_id", user.id)
      .is("deleted_at", null)
      .or(`title.ilike.${pattern},description.ilike.${pattern}`)
      .limit(limitPerType),
    supabase
      .from("projects")
      .select("id, name, status")
      .eq("user_id", user.id)
      .is("deleted_at", null)
      .or(`name.ilike.${pattern},description.ilike.${pattern}`)
      .limit(limitPerType),
    supabase
      .from("notes")
      .select("id, title, content, note_type")
      .eq("user_id", user.id)
      .is("deleted_at", null)
      .or(`title.ilike.${pattern},content.ilike.${pattern}`)
      .limit(limitPerType),
    supabase
      .from("goals")
      .select("id, title, status")
      .eq("user_id", user.id)
      .is("deleted_at", null)
      .or(`title.ilike.${pattern},description.ilike.${pattern}`)
      .limit(limitPerType),
    supabase
      .from("habits")
      .select("id, title")
      .eq("user_id", user.id)
      .ilike("title", pattern)
      .limit(limitPerType),
    supabase
      .from("events")
      .select("id, title, start_at")
      .eq("user_id", user.id)
      .is("deleted_at", null)
      .or(`title.ilike.${pattern},description.ilike.${pattern}`)
      .limit(limitPerType),
    supabase
      .from("inbox_items")
      .select("id, content, status")
      .eq("user_id", user.id)
      .is("deleted_at", null)
      .ilike("content", pattern)
      .limit(limitPerType),
  ]);

  const results: SearchResult[] = [];
  for (const t of tasks.data ?? []) {
    results.push({ id: t.id, kind: "task", title: t.title, subtitle: t.status, href: "/tasks" });
  }
  for (const p of projects.data ?? []) {
    results.push({ id: p.id, kind: "project", title: p.name, subtitle: p.status, href: "/tasks" });
  }
  for (const n of notes.data ?? []) {
    results.push({
      id: n.id,
      kind: "note",
      title: n.title || n.content.slice(0, 80),
      subtitle: n.note_type,
      href: "/knowledge",
    });
  }
  for (const g of goals.data ?? []) {
    results.push({ id: g.id, kind: "goal", title: g.title, subtitle: g.status, href: "/goals" });
  }
  for (const h of habits.data ?? []) {
    results.push({ id: h.id, kind: "habit", title: h.title, subtitle: "habit", href: "/goals" });
  }
  for (const e of events.data ?? []) {
    results.push({ id: e.id, kind: "event", title: e.title, subtitle: e.start_at.slice(0, 10), href: "/calendar" });
  }
  for (const i of inbox.data ?? []) {
    results.push({ id: i.id, kind: "inbox", title: i.content.slice(0, 80), subtitle: i.status, href: "/inbox" });
  }

  return results;
}
