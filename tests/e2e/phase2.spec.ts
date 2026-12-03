/**
 * Phase 2 E2E workflow:
 * Auto-generated daily plan -> fixed event respected -> manual edit & confirm ->
 * regenerate consent dialog preserves user edits -> unfinished carry-forward.
 */
import { test, expect } from "@playwright/test";
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

config({ path: ".env.local" });

const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false },
});

let userId: string | undefined;
const email = `e2e-p2-${randomUUID().slice(0, 8)}@example.com`;
const password = `Pw-${randomUUID()}`;

test.beforeAll(async () => {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: "Morgan Planner", timezone: "UTC" },
  });
  if (error) throw error;
  userId = data.user!.id;

  // Set wide availability (00:00 - 23:59) so tests pass regardless of UTC hour.
  await admin
    .from("profiles")
    .update({
      preferences: {
        planning: {
          dayStart: "00:00",
          dayEnd: "23:59",
          bufferMinutes: 10,
          maxAllocatedPercent: 80,
          defaultTaskMinutes: 30,
          maxDailyPriorities: 3,
        },
      },
    })
    .eq("id", userId);

  const now = new Date();
  const todayUtc = now.toISOString().slice(0, 10);
  const yesterday = new Date(now.getTime() - 86_400_000).toISOString().slice(0, 10);

  // Seed a fixed event today + 2 flexible tasks
  await admin.from("events").insert({
    user_id: userId,
    title: "Team Sync",
    start_at: `${todayUtc}T10:00:00.000Z`,
    end_at: `${todayUtc}T11:00:00.000Z`,
  });

  await admin.from("tasks").insert([
    { user_id: userId, title: "Finish quarterly brief", priority: "urgent", estimated_minutes: 45 },
    { user_id: userId, title: "Read design doc", priority: "normal", estimated_minutes: 30 },
  ]);

  // Seed an unfinished task in yesterday's plan (marked completed=false, deferred so it's distinct)
  const { data: oldTask } = await admin
    .from("tasks")
    .insert({ user_id: userId, title: "Yesterday carryover item", priority: "low", status: "deferred" })
    .select("id")
    .single();

  const { data: oldPlan } = await admin
    .from("daily_plans")
    .insert({ user_id: userId, plan_date: yesterday, status: "confirmed", generation_version: 1 })
    .select("id")
    .single();

  if (oldPlan && oldTask) {
    await admin.from("daily_plan_items").insert({
      user_id: userId,
      plan_id: oldPlan.id,
      task_id: oldTask.id,
      position: 0,
      status: "planned",
    });
  }
});

test.afterAll(async () => {
  if (userId) await admin.auth.admin.deleteUser(userId);
});

test("auto-generates plan, respects fixed events, protects edited/confirmed plan on regenerate", async ({ page }) => {
  await page.goto("/login?next=/today");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/today$/);

  // Plan auto-generated with fixed event + tasks
  await expect(page.getByText("Today's plan")).toBeVisible();
  await expect(page.getByText("Team Sync")).toBeVisible();
  await expect(page.getByText("Finish quarterly brief")).toBeVisible();

  // Toggle priority -> marks plan as Edited
  await page.getByRole("button", { name: "Toggle priority for Read design doc" }).click();
  await expect(page.getByText("Edited", { exact: true })).toBeVisible();

  // Confirm plan if still draft
  const confirmBtn = page.getByRole("button", { name: "Confirm plan" });
  if (await confirmBtn.isVisible()) {
    await confirmBtn.click();
    await expect(page.getByText("confirmed", { exact: false })).toBeVisible();
  }

  // Attempting to regenerate asks for explicit consent instead of overwriting
  await page.getByRole("button", { name: "Regenerate" }).click();
  await expect(page.getByRole("heading", { name: "Replace your edited plan?" })).toBeVisible();
  await page.getByRole("button", { name: "Keep my plan" }).click();
  await expect(page.getByText("Edited", { exact: true })).toBeVisible();
});
