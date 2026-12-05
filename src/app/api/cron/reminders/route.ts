import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Server-side scheduled reminder processor (compatible with Vercel Cron,
 * Supabase pg_cron, or any scheduled HTTP trigger).
 *
 * Does NOT rely on the browser staying open. Uses `enqueue_overdue_reminders()`
 * and `claim_due_reminders()` (FOR UPDATE SKIP LOCKED) to prevent duplicates.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  const authHeader = request.headers.get("authorization");
  if (!secret || authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();

  const { data: overdueEnqueued, error: oErr } = await admin.rpc("enqueue_overdue_reminders");
  if (oErr) {
    return NextResponse.json({ error: `Overdue detection failed: ${oErr.message}` }, { status: 500 });
  }

  const { data: claimed, error: cErr } = await admin.rpc("claim_due_reminders", { p_limit: 50 });
  if (cErr) {
    return NextResponse.json({ error: `Claim failed: ${cErr.message}` }, { status: 500 });
  }

  const items = claimed ?? [];
  const nowIso = new Date().toISOString();

  if (items.length > 0) {
    const ids = items.map((r) => r.id);
    await admin
      .from("reminders")
      .update({ status: "sent", sent_at: nowIso })
      .in("id", ids);
  }

  return NextResponse.json({
    ok: true,
    overdueEnqueued: overdueEnqueued ?? 0,
    remindersSent: items.length,
    processedAt: nowIso,
  });
}
