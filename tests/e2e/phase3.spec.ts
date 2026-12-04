/**
 * Phase 3 E2E workflow (runs with AI_PROVIDER=mock):
 * 1. Inbox AI analysis splits multi-item capture & surfaces clarifying question
 * 2. Task AI breakdown previews and saves selected subtasks
 * 3. Global AI Assistant proposes a controlled action -> requires explicit Approve -> persists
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
const email = `e2e-p3-${randomUUID().slice(0, 8)}@example.com`;
const password = `Pw-${randomUUID()}`;

test.beforeAll(async () => {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: "Jordan AI", timezone: "UTC" },
  });
  if (error) throw error;
  userId = data.user!.id;
});

test.afterAll(async () => {
  if (userId) await admin.auth.admin.deleteUser(userId);
});

test("AI inbox analysis, task breakdown, and approval-gated assistant actions", async ({ page }, testInfo) => {
  const tag = testInfo.project.name;
  const captureText = `Renew subscription (${tag}) and contact someone about the project`;
  const assistantTask = `Buy coffee beans (${tag})`;

  // Sign in
  await page.goto("/login?next=/inbox");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/inbox$/);

  // 1. Capture ambiguous multi-item note and analyze with AI
  await page.getByLabel("Quick capture").fill(captureText);
  await page.getByRole("button", { name: "Capture", exact: true }).click();
  await expect(page.getByText(captureText)).toBeVisible();

  const card = page.locator("[data-slot='card']", { hasText: captureText });
  await card.getByRole("button", { name: "Analyze with AI" }).click();
  await expect(card.getByText("Who should you contact about this?")).toBeVisible();

  // Review & save first suggestion
  await card.getByRole("button", { name: "Review & save" }).first().click();
  await page.getByRole("button", { name: "Create task" }).click();
  await expect(page.getByText("Converted to task.")).toBeVisible();

  // 2. Open task in /tasks and run AI Breakdown
  await page.goto("/tasks");
  await page.getByText(`Renew subscription (${tag})`).first().click();
  await page.getByRole("button", { name: "Break down with AI" }).click();
  await expect(page.getByText("Gather required info and links")).toBeVisible();
  await page.getByRole("button", { name: "Add selected subtasks" }).click();
  await expect(page.getByText("Added 3 subtasks.")).toBeVisible();
  await page.keyboard.press("Escape");

  // 3. Open global AI Assistant drawer, request a task, approve the controlled action
  await page.getByRole("button", { name: "Ask AI" }).click();
  await page.getByLabel("Message AI Assistant").fill(`Add a task to ${assistantTask}`);
  await page.getByRole("button", { name: "Send message" }).click();

  await expect(page.getByText("Needs approval")).toBeVisible();
  await expect(page.getByText(`Create task: ${assistantTask}`)).toBeVisible();

  await page.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText("Approved", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");

  // Verify the approved task now appears in /tasks
  await page.reload();
  await expect(page.getByText(assistantTask)).toBeVisible();
});
