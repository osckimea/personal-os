// Supabase Edge Function: process-reminders
// Deploy with: npx supabase functions deploy process-reminders
// Schedule via Supabase Dashboard (Cron / pg_cron) every 5 minutes.
// Runs server-side independently of whether the user has the app open.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

Deno.serve(async (req) => {
  const cronSecret = Deno.env.get("CRON_SECRET");
  if (cronSecret && req.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: overdueEnqueued, error: oErr } = await admin.rpc("enqueue_overdue_reminders");
  if (oErr) {
    return new Response(JSON.stringify({ error: oErr.message }), { status: 500 });
  }

  const { data: claimed, error: cErr } = await admin.rpc("claim_due_reminders", { p_limit: 50 });
  if (cErr) {
    return new Response(JSON.stringify({ error: cErr.message }), { status: 500 });
  }

  const items = (claimed ?? []) as Array<{ id: string }>;
  const nowIso = new Date().toISOString();

  if (items.length > 0) {
    await admin
      .from("reminders")
      .update({ status: "sent", sent_at: nowIso })
      .in("id", items.map((r) => r.id));
  }

  return new Response(
    JSON.stringify({
      ok: true,
      overdueEnqueued: overdueEnqueued ?? 0,
      remindersSent: items.length,
      processedAt: nowIso,
    }),
    { headers: { "Content-Type": "application/json" } },
  );
});
