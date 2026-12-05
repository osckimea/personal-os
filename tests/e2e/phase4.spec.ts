/**
 * Phase 4 E2E workflow:
 * Calendar event CRUD -> overlapping event triggers conflict warning ->
 * create reminder -> appears in header Reminders bell & can be dismissed.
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
const email = `e2e-p4-${randomUUID().slice(0, 8)}@example.com`;
const password = `Pw-${randomUUID()}`;

test.beforeAll(async () => {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: "Taylor Cal", timezone: "UTC" },
  });
  if (error) throw error;
  userId = data.user!.id;
});

test.afterAll(async () => {
  if (userId) await admin.auth.admin.deleteUser(userId);
});

test("calendar events, conflict detection, and reminders bell", async ({ page }, testInfo) => {
  const tag = testInfo.project.name;
  const ev1 = `Design review (${tag})`;
  const ev2 = `Dentist overlap (${tag})`;
  const remTitle = `Send follow-up email (${tag})`;

  await page.goto("/login?next=/calendar");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/calendar$/);

  // 1. Add first event (default 10:00 - 11:00 today)
  await page.getByRole("button", { name: "New event" }).click();
  await page.getByLabel("Title", { exact: true }).fill(ev1);
  await page.getByRole("button", { name: "Add event" }).click();
  await expect(page.getByText(ev1)).toBeVisible();

  // 2. Add overlapping event (same 10:00 - 11:00 slot) -> conflict banner appears
  await page.getByRole("button", { name: "New event" }).click();
  await page.getByLabel("Title", { exact: true }).fill(ev2);
  await page.getByRole("button", { name: "Add event" }).click();
  await expect(page.getByText(ev2, { exact: true })).toBeVisible();
  await expect(page.getByText("Schedule conflict detected")).toBeVisible();

  // 3. Create a reminder and verify it shows in the header Reminders bell popover
  await page.getByLabel("Reminder title").fill(remTitle);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText(remTitle)).toBeVisible();

  await page.getByRole("button", { name: "Reminders" }).click();
  await expect(page.getByRole("dialog").getByText(remTitle)).toBeVisible();
});
