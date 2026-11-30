/**
 * Row Level Security & ownership tests against the real Supabase project.
 *
 * Creates two throwaway users (via the service role, server-side only),
 * signs in as each with the public key, and verifies that neither can read,
 * modify or link to the other's data. Users are deleted afterwards
 * (ON DELETE CASCADE removes all their rows).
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

async function makeUser(label: string, meta: Record<string, string> = {}): Promise<TestUser> {
  const email = `rls-test-${label}-${randomUUID().slice(0, 8)}@example.com`;
  const password = `Pw-${randomUUID()}`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: meta,
  });
  if (error || !data.user) throw error ?? new Error("createUser failed");

  const client = createClient(url, publicKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error: signInError } = await client.auth.signInWithPassword({ email, password });
  if (signInError) throw signInError;
  return { id: data.user.id, client };
}

let alice: TestUser;
let bob: TestUser;
let aliceProjectId: string;
let aliceTaskId: string;
let aliceCategoryId: string;

beforeAll(async () => {
  alice = await makeUser("alice", { display_name: "Alice", timezone: "Europe/London" });
  bob = await makeUser("bob", { display_name: "Bob", timezone: "Not/AZone" });

  const { data: cat } = await alice.client.from("categories").select("id").limit(1).single();
  aliceCategoryId = cat!.id;

  const { data: project, error: pErr } = await alice.client
    .from("projects")
    .insert({ user_id: alice.id, name: "Alice project", category_id: aliceCategoryId })
    .select("id")
    .single();
  if (pErr) throw pErr;
  aliceProjectId = project.id;

  const { data: task, error: tErr } = await alice.client
    .from("tasks")
    .insert({ user_id: alice.id, title: "Alice task", project_id: aliceProjectId })
    .select("id")
    .single();
  if (tErr) throw tErr;
  aliceTaskId = task.id;
});

afterAll(async () => {
  for (const u of [alice, bob]) if (u) await admin.auth.admin.deleteUser(u.id);
});

describe("signup trigger", () => {
  it("creates a profile with display name and timezone", async () => {
    const { data } = await alice.client.from("profiles").select("*").single();
    expect(data).toMatchObject({ id: alice.id, display_name: "Alice", timezone: "Europe/London" });
  });

  it("falls back to UTC for an invalid timezone", async () => {
    const { data } = await bob.client.from("profiles").select("timezone").single();
    expect(data?.timezone).toBe("UTC");
  });

  it("seeds six default categories", async () => {
    const { count } = await alice.client.from("categories").select("*", { count: "exact", head: true });
    expect(count).toBe(6);
  });
});

describe("cross-user isolation", () => {
  it("bob cannot see alice's profile, tasks, projects or categories", async () => {
    const profiles = await bob.client.from("profiles").select("id");
    expect(profiles.data?.map((p) => p.id)).toEqual([bob.id]);

    for (const table of ["tasks", "projects", "categories"] as const) {
      const { data, error } = await bob.client.from(table).select("id, user_id");
      expect(error).toBeNull();
      expect(data!.every((r) => r.user_id === bob.id)).toBe(true);
    }

    const direct = await bob.client.from("tasks").select("id").eq("id", aliceTaskId);
    expect(direct.data).toEqual([]);
  });

  it("bob cannot update or delete alice's task", async () => {
    const upd = await bob.client.from("tasks").update({ title: "hacked" }).eq("id", aliceTaskId).select();
    expect(upd.data ?? []).toEqual([]);

    const del = await bob.client.from("tasks").delete().eq("id", aliceTaskId).select();
    expect(del.data ?? []).toEqual([]);

    const { data } = await alice.client.from("tasks").select("title").eq("id", aliceTaskId).single();
    expect(data?.title).toBe("Alice task");
  });

  it("bob cannot insert rows owned by alice", async () => {
    const { error } = await bob.client.from("tasks").insert({ user_id: alice.id, title: "spoof" });
    expect(error).not.toBeNull();
  });

  it("bob cannot link his task to alice's project (ownership-safe FK)", async () => {
    const { error } = await bob.client
      .from("tasks")
      .insert({ user_id: bob.id, title: "sneaky", project_id: aliceProjectId });
    expect(error).not.toBeNull();
  });

  it("bob cannot create a subtask under alice's task", async () => {
    const { error } = await bob.client
      .from("tasks")
      .insert({ user_id: bob.id, title: "sneaky child", parent_task_id: aliceTaskId });
    expect(error).not.toBeNull();
  });

  it("bob cannot change his own row's owner to alice", async () => {
    const { data: t } = await bob.client
      .from("tasks")
      .insert({ user_id: bob.id, title: "mine" })
      .select("id")
      .single();
    const { error } = await bob.client.from("tasks").update({ user_id: alice.id }).eq("id", t!.id);
    expect(error).not.toBeNull();
  });
});

describe("anonymous access", () => {
  it("cannot read any personal table", async () => {
    const anon = createClient(url, publicKey, { auth: { persistSession: false } });
    for (const table of ["profiles", "tasks", "inbox_items", "categories"]) {
      const { data } = await anon.from(table).select("*").limit(1);
      expect(data ?? []).toEqual([]);
    }
  });
});

describe("integrity rules", () => {
  it("task_history is append-only", async () => {
    const { data: h, error } = await alice.client
      .from("task_history")
      .insert({ user_id: alice.id, task_id: aliceTaskId, action: "created" })
      .select("id")
      .single();
    expect(error).toBeNull();

    const upd = await alice.client.from("task_history").update({ action: "deleted" }).eq("id", h!.id);
    expect(upd.error).not.toBeNull();
  });

  it("integration credentials are not readable by the client", async () => {
    const { error } = await alice.client.from("integrations").select("credentials_ref");
    expect(error).not.toBeNull();
  });

  it("a plan item must reference exactly one of task or event", async () => {
    const { data: plan } = await alice.client
      .from("daily_plans")
      .insert({ user_id: alice.id, plan_date: "2026-12-01" })
      .select("id")
      .single();
    const { error } = await alice.client
      .from("daily_plan_items")
      .insert({ user_id: alice.id, plan_id: plan!.id, position: 0 });
    expect(error).not.toBeNull();
  });

  it("rejects an invalid timezone on profile update", async () => {
    const { error } = await alice.client.from("profiles").update({ timezone: "Mars/Base" }).eq("id", alice.id);
    expect(error).not.toBeNull();
  });
});
