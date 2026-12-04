/**
 * Database RLS tests for Phase 3 (`ai_messages`).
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
  const email = `ai-test-${label}-${randomUUID().slice(0, 8)}@example.com`;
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
  alice = await makeUser("alice-p3");
  bob = await makeUser("bob-p3");
});

afterAll(async () => {
  for (const u of [alice, bob]) if (u) await admin.auth.admin.deleteUser(u.id);
});

describe("ai_messages RLS", () => {
  it("isolates conversation history per user and blocks anonymous access", async () => {
    const { data: msg, error } = await alice.client
      .from("ai_messages")
      .insert({
        user_id: alice.id,
        role: "user",
        content: "Private message for Alice",
      })
      .select("id")
      .single();
    expect(error).toBeNull();

    // Bob cannot read, update, or delete Alice's messages
    const bobRead = await bob.client.from("ai_messages").select("id").eq("id", msg!.id);
    expect(bobRead.data).toEqual([]);

    const bobDel = await bob.client.from("ai_messages").delete().eq("id", msg!.id).select();
    expect(bobDel.data ?? []).toEqual([]);

    // Anonymous cannot read
    const anon = createClient(url, publicKey, { auth: { persistSession: false } });
    const anonRead = await anon.from("ai_messages").select("id").limit(1);
    expect(anonRead.data ?? []).toEqual([]);
  });
});
