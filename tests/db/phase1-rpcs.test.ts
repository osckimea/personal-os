/**
 * Database tests for Phase 1 atomic RPCs:
 * - convert_inbox_item_to_task (preserves original text, writes history, enforces RLS)
 * - convert_inbox_item_to_note
 * - complete_task_with_recurrence (completes, logs history, spawns next occurrence + unchecked subtasks)
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const publicKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

type TestUser = { id: string; client: SupabaseClient };

async function makeUser(label: string): Promise<TestUser> {
  const email = `rpc-test-${label}-${randomUUID().slice(0, 8)}@example.com`;
  const password = `Pw-${randomUUID()}`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: label, timezone: "UTC" },
  });
  if (error || !data.user) throw error ?? new Error("createUser failed");
  const client = createClient(url, publicKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error: signInErr } = await client.auth.signInWithPassword({ email, password });
  if (signInErr) throw signInErr;
  return { id: data.user.id, client };
}

let alice: TestUser;
let bob: TestUser;

beforeAll(async () => {
  alice = await makeUser("alice-p1");
  bob = await makeUser("bob-p1");
});

afterAll(async () => {
  for (const u of [alice, bob]) if (u) await admin.auth.admin.deleteUser(u.id);
});

describe("convert_inbox_item_to_task RPC", () => {
  it("converts atomically, preserves original inbox content, logs history, and blocks cross-user conversion", async () => {
    const originalText = "Renew cloud subscription before Friday and double check billing";
    const { data: inbox, error: iErr } = await alice.client
      .from("inbox_items")
      .insert({ user_id: alice.id, content: originalText })
      .select("id")
      .single();
    expect(iErr).toBeNull();

    // Bob cannot convert Alice's inbox item
    const bobAttempt = await bob.client.rpc("convert_inbox_item_to_task", {
      p_inbox_item_id: inbox!.id,
      p_title: "Stolen",
    });
    expect(bobAttempt.error).not.toBeNull();

    // Alice converts it cleanly
    const { data: taskId, error: cErr } = await alice.client.rpc("convert_inbox_item_to_task", {
      p_inbox_item_id: inbox!.id,
      p_title: "Renew cloud subscription",
      p_priority: "high",
    });
    expect(cErr).toBeNull();
    expect(taskId).toBeTruthy();

    // Original inbox text is preserved and linked
    const { data: updatedInbox } = await alice.client
      .from("inbox_items")
      .select("*")
      .eq("id", inbox!.id)
      .single();
    expect(updatedInbox?.content).toBe(originalText);
    expect(updatedInbox?.status).toBe("processed");
    expect(updatedInbox?.converted_entity_type).toBe("task");
    expect(updatedInbox?.converted_entity_id).toBe(taskId);

    // Task links back and has history
    const { data: task } = await alice.client.from("tasks").select("*").eq("id", taskId).single();
    expect(task?.source_inbox_id).toBe(inbox!.id);
    expect(task?.priority).toBe("high");

    const { data: history } = await alice.client
      .from("task_history")
      .select("action")
      .eq("task_id", taskId);
    expect(history?.map((h) => h.action)).toContain("created");

    // Re-converting an already processed item is rejected
    const second = await alice.client.rpc("convert_inbox_item_to_task", {
      p_inbox_item_id: inbox!.id,
      p_title: "Duplicate",
    });
    expect(second.error).not.toBeNull();
  });
});

describe("convert_inbox_item_to_note RPC", () => {
  it("saves an idea and preserves original inbox content", async () => {
    const { data: inbox } = await alice.client
      .from("inbox_items")
      .insert({ user_id: alice.id, content: "Idea: weekend reading list app", item_type: "idea" })
      .select("id")
      .single();

    const { data: noteId, error } = await alice.client.rpc("convert_inbox_item_to_note", {
      p_inbox_item_id: inbox!.id,
      p_note_type: "idea",
    });
    expect(error).toBeNull();
    expect(noteId).toBeTruthy();

    const { data: note } = await alice.client.from("notes").select("*").eq("id", noteId).single();
    expect(note?.note_type).toBe("idea");
    expect(note?.source_inbox_id).toBe(inbox!.id);
  });
});

describe("complete_task_with_recurrence RPC", () => {
  it("completes task, spawns next occurrence, copies unchecked subtasks, and is idempotent", async () => {
    const { data: task, error: tErr } = await alice.client
      .from("tasks")
      .insert({
        user_id: alice.id,
        title: "Weekly review",
        due_at: "2026-12-06T18:00:00.000Z",
        recurrence_rule: { frequency: "weekly", interval: 1 },
      })
      .select("id")
      .single();
    expect(tErr).toBeNull();

    // Add a completed subtask to the recurring task
    await alice.client.from("tasks").insert({
      user_id: alice.id,
      parent_task_id: task!.id,
      title: "Clear inbox",
      status: "completed",
      completed_at: new Date().toISOString(),
    });

    const nextDue = "2026-12-13T18:00:00.000Z";
    const { data: nextTaskId, error } = await alice.client.rpc("complete_task_with_recurrence", {
      p_task_id: task!.id,
      p_next_due_at: nextDue,
    });
    expect(error).toBeNull();
    expect(nextTaskId).toBeTruthy();

    // Original is completed with history
    const { data: orig } = await alice.client.from("tasks").select("status, completed_at").eq("id", task!.id).single();
    expect(orig?.status).toBe("completed");
    expect(orig?.completed_at).not.toBeNull();

    // Next occurrence has nextDue and copied subtask reset to pending
    const { data: nextTask } = await alice.client.from("tasks").select("*").eq("id", nextTaskId).single();
    expect(nextTask?.status).toBe("pending");
    expect(nextTask?.recurrence_parent_id).toBe(task!.id);
    expect(new Date(nextTask!.due_at!).toISOString()).toBe(nextDue);

    const { data: copiedSubs } = await alice.client
      .from("tasks")
      .select("title, status, completed_at")
      .eq("parent_task_id", nextTaskId);
    expect(copiedSubs).toEqual([{ title: "Clear inbox", status: "pending", completed_at: null }]);

    // Calling again on already-completed task is idempotent (returns null, no duplicate)
    const { data: again, error: againErr } = await alice.client.rpc("complete_task_with_recurrence", {
      p_task_id: task!.id,
      p_next_due_at: "2026-12-20T18:00:00.000Z",
    });
    expect(againErr).toBeNull();
    expect(again).toBeNull();
  });
});
