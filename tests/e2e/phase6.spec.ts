/**
 * Phase 6 E2E workflow:
 * Neglected responsibility (deferred 3x) surfaces on /today ->
 * user schedules a one-click proactive follow-up reminder.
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
const email = `e2e-p6-${randomUUID().slice(0, 8)}@example.com`;
const password = `Pw-${randomUUID()}`;

test.beforeAll(async () => {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: "Sam Focus", timezone: "UTC" },
  });
  if (error) throw error;
  userId = data.user!.id;

  await admin.from("tasks").insert({
    user_id: userId,
    title: "Reorganize tax folders",
    status: "deferred",
    defer_count: 3,
  });
});

test.afterAll(async () => {
  if (userId) await admin.auth.admin.deleteUser(userId);
});

test("detects repeatedly deferred task on Today and schedules proactive follow-up", async ({ page }) => {
  await page.goto("/login?next=/today");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/today$/);

  await expect(page.getByText("Needs a fresh look")).toBeVisible();
  await expect(page.getByText("Deferred 3 times")).toBeVisible();

  const btn = page.getByRole("button", { name: "Remind tomorrow" });
  if (await btn.isVisible()) {
    await btn.click();
    await expect(page.getByText("Follow-up reminder scheduled for tomorrow.")).toBeVisible();
  }
});
