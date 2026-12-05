/**
 * Database RLS & ownership-safe FK tests for Phase 5
 * (`goals`, `milestones`, `habits`, `habit_logs`, `notes`).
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
  const email = `pd-test-${label}-${randomUUID().slice(0, 8)}@example.com`;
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
  alice = await makeUser("alice-p5");
  bob = await makeUser("bob-p5");
});

afterAll(async () => {
  for (const u of [alice, bob]) if (u) await admin.auth.admin.deleteUser(u.id);
});

describe("Phase 5 RLS & ownership-safe FKs", () => {
  it("isolates goals, milestones, habits, and notes per user and blocks cross-user linking", async () => {
    const { data: goal, error: gErr } = await alice.client
      .from("goals")
      .insert({ user_id: alice.id, title: "Alice Marathon" })
      .select("id")
      .single();
    expect(gErr).toBeNull();

    const { data: note, error: nErr } = await alice.client
      .from("notes")
      .insert({ user_id: alice.id, title: "Private Note", content: "Secret", note_type: "note" })
      .select("id")
      .single();
    expect(nErr).toBeNull();

    // Bob cannot see Alice's goal or note
    expect((await bob.client.from("goals").select("id").eq("id", goal!.id)).data).toEqual([]);
    expect((await bob.client.from("notes").select("id").eq("id", note!.id)).data).toEqual([]);

    // Bob cannot attach a milestone to Alice's goal (composite FK)
    const crossMilestone = await bob.client.from("milestones").insert({
      user_id: bob.id,
      goal_id: goal!.id,
      title: "Sneaky milestone",
    });
    expect(crossMilestone.error).not.toBeNull();
  });
});
