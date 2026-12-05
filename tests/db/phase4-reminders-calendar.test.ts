/**
 * Database RLS & server-side reminder RPC tests for Phase 4.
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
  const email = `cal-test-${label}-${randomUUID().slice(0, 8)}@example.com`;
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
  alice = await makeUser("alice-p4");
  bob = await makeUser("bob-p4");
});

afterAll(async () => {
  for (const u of [alice, bob]) if (u) await admin.auth.admin.deleteUser(u.id);
});

describe("events, reminders & integration_secrets RLS", () => {
  it("isolates events and reminders per user and blocks all client access to integration_secrets", async () => {
    const { data: ev, error: eErr } = await alice.client
      .from("events")
      .insert({
        user_id: alice.id,
        title: "Alice dentist",
        start_at: "2026-12-08T10:00:00.000Z",
        end_at: "2026-12-08T11:00:00.000Z",
      })
      .select("id")
      .single();
    expect(eErr).toBeNull();

    const bobEv = await bob.client.from("events").select("id").eq("id", ev!.id);
    expect(bobEv.data).toEqual([]);

    // Clients must NEVER be able to read integration_secrets
    const aliceSecrets = await alice.client.from("integration_secrets").select("*");
    expect(aliceSecrets.error).not.toBeNull();
  });
});

describe("server-side reminder RPCs (duplicate prevention)", () => {
  it("enqueues overdue reminders once and atomically claims due reminders without duplicates", async () => {
    // Create an overdue task for Alice
    const pastIso = new Date(Date.now() - 2 * 3600_000).toISOString();
    const { data: task, error: tErr } = await alice.client
      .from("tasks")
      .insert({
        user_id: alice.id,
        title: "Overdue invoice",
        due_at: pastIso,
        status: "pending",
      })
      .select("id")
      .single();
    expect(tErr).toBeNull();

    // First enqueue should add at least 1 overdue reminder (for Alice's task)
    const { data: count1, error: e1 } = await admin.rpc("enqueue_overdue_reminders");
    expect(e1).toBeNull();
    expect(count1).toBeGreaterThanOrEqual(1);

    // Second enqueue immediately after must NOT duplicate Alice's reminder
    await admin.rpc("enqueue_overdue_reminders");
    const { data: aliceRems } = await admin
      .from("reminders")
      .select("id, status")
      .eq("user_id", alice.id)
      .eq("task_id", task!.id);
    expect(aliceRems).toHaveLength(1);

    // Atomic claim transitions scheduled -> sending; a second claim cannot re-claim the same reminder
    const { data: claimed1, error: c1 } = await admin.rpc("claim_due_reminders", { p_limit: 100 });
    expect(c1).toBeNull();
    const claimedIds1 = (claimed1 ?? []).map((r: { id: string }) => r.id);
    expect(claimedIds1).toContain(aliceRems![0].id);

    const { data: claimed2, error: c2 } = await admin.rpc("claim_due_reminders", { p_limit: 100 });
    expect(c2).toBeNull();
    const claimedIds2 = (claimed2 ?? []).map((r: { id: string }) => r.id);
    expect(claimedIds2).not.toContain(aliceRems![0].id);
  });
});
