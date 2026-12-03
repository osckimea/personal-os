/**
 * Phase 1 E2E workflow:
 * Capture to Inbox -> Convert to Task -> Add Subtask -> Complete Task ->
 * Defer Task -> Recurring Task completion spawns next occurrence.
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
const email = `e2e-p1-${randomUUID().slice(0, 8)}@example.com`;
const password = `Pw-${randomUUID()}`;

test.beforeAll(async () => {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: "Casey Planner", timezone: "UTC" },
  });
  if (error) throw error;
  userId = data.user!.id;
});

test.afterAll(async () => {
  if (userId) await admin.auth.admin.deleteUser(userId);
});

test("inbox capture -> convert to task -> subtask -> defer -> recurring completion", async ({ page }, testInfo) => {
  const tag = testInfo.project.name;
  const inboxText = `Renew gym membership (${tag})`;
  const recurringTitle = `Daily journal (${tag})`;

  // Sign in
  await page.goto("/login?next=/inbox");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/inbox$/);

  // 1. Capture into Inbox
  await page.getByLabel("Quick capture").fill(inboxText);
  await page.getByRole("button", { name: "Capture", exact: true }).click();
  await expect(page.getByText(inboxText)).toBeVisible();

  // 2. Convert to Task (original text preserved in history tab)
  const itemCard = page.locator("[data-slot='card']", { hasText: inboxText });
  await itemCard.getByRole("button", { name: "Convert to task" }).click();
  await page.getByRole("button", { name: "Create task" }).click();
  await expect(page.getByText("Converted to task.")).toBeVisible();

  // Verify original text preserved under Processed & Archived
  await page.getByRole("tab", { name: /Processed/ }).click();
  await expect(page.getByText(inboxText)).toBeVisible();

  // 3. Go to Tasks, open task detail, add subtask, then defer
  await page.goto("/tasks");
  await expect(page.getByRole("button", { name: new RegExp(inboxText.replace(/[()]/g, "\\$&")) }).first()).toBeVisible();
  await page.getByText(inboxText).first().click();

  await page.getByLabel("New subtask").fill("Check renewal price");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Check renewal price")).toBeVisible();

  await page.getByRole("button", { name: "Defer" }).click();
  await expect(page.getByText("Task deferred to the planning pool.")).toBeVisible();
  await page.keyboard.press("Escape");

  // Verify it appears in Deferred filter
  await page.getByRole("button", { name: /Deferred \(/ }).click();
  await expect(page.getByText(inboxText)).toBeVisible();

  // 4. Create a recurring task & complete it -> next occurrence stays in Active
  await page.getByRole("button", { name: /Active \(/ }).click();
  await page.getByRole("button", { name: "New task" }).click();
  await page.getByLabel("Title").fill(recurringTitle);
  await page.getByLabel("Frequency").selectOption("daily");
  await page.getByRole("button", { name: "Add task" }).click();
  await expect(page.getByText(recurringTitle)).toBeVisible();

  await page.getByRole("checkbox", { name: `Complete ${recurringTitle}` }).click();
  await expect(page.getByText("Completed — next occurrence scheduled.")).toBeVisible();
  // Still visible in Active because the next occurrence was generated!
  await expect(page.getByText(recurringTitle)).toBeVisible();
});
