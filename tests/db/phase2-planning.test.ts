/**
 * Database tests for Phase 2 planning RPC (`save_generated_daily_plan`) and RLS.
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
  const email = `plan-test-${label}-${randomUUID().slice(0, 8)}@example.com`;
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
  alice = await makeUser("alice-p2");
  bob = await makeUser("bob-p2");
});

afterAll(async () => {
  for (const u of [alice, bob]) if (u) await admin.auth.admin.deleteUser(u.id);
});

describe("save_generated_daily_plan RPC", () => {
  it("versions plans atomically, protects edited/confirmed plans unless forced, and enforces RLS", async () => {
    const { data: task, error: tErr } = await alice.client
      .from("tasks")
      .insert({ user_id: alice.id, title: "Deep work" })
      .select("id")
      .single();
    expect(tErr).toBeNull();

    const planDate = "2026-12-10";
    const items = [
      {
        task_id: task!.id,
        position: 0,
        scheduled_start: "2026-12-10T09:00:00.000Z",
        scheduled_end: "2026-12-10T10:00:00.000Z",
        is_priority: true,
        scheduling_reason: "High priority",
        origin: "rule",
      },
    ];

    // v1 draft
    const { data: v1Id, error: e1 } = await alice.client.rpc("save_generated_daily_plan", {
      p_plan_date: planDate,
      p_summary: "v1 summary",
      p_items: items,
      p_force: false,
    });
    expect(e1).toBeNull();
    expect(v1Id).toBeTruthy();

    // Bob cannot read Alice's plan
    const bobRead = await bob.client.from("daily_plans").select("id").eq("id", v1Id);
    expect(bobRead.data).toEqual([]);

    // Regenerating an unedited draft succeeds and supersedes v1
    const { data: v2Id, error: e2 } = await alice.client.rpc("save_generated_daily_plan", {
      p_plan_date: planDate,
      p_summary: "v2 summary",
      p_items: items,
      p_force: false,
    });
    expect(e2).toBeNull();
    expect(v2Id).not.toBe(v1Id);

    const { data: v1After } = await alice.client.from("daily_plans").select("status").eq("id", v1Id).single();
    expect(v1After?.status).toBe("superseded");

    // Mark v2 as user-edited -> non-forced regeneration must be refused
    await alice.client.from("daily_plans").update({ is_user_edited: true }).eq("id", v2Id);
    const refused = await alice.client.rpc("save_generated_daily_plan", {
      p_plan_date: planDate,
      p_summary: "v3 blocked",
      p_items: items,
      p_force: false,
    });
    expect(refused.error?.message).toContain("PLAN_REQUIRES_CONFIRMATION");

    // Forced regeneration supersedes v2 and creates v3
    const { data: v3Id, error: e3 } = await alice.client.rpc("save_generated_daily_plan", {
      p_plan_date: planDate,
      p_summary: "v3 forced",
      p_items: items,
      p_force: true,
    });
    expect(e3).toBeNull();

    const { data: v3 } = await alice.client
      .from("daily_plans")
      .select("generation_version, status")
      .eq("id", v3Id)
      .single();
    expect(v3).toEqual({ generation_version: 3, status: "draft" });
  });
});
