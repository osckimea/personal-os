/**
 * Phase 5 E2E workflow:
 * Goals & milestones -> Habits check-in -> Weekly reflection -> Knowledge & Universal Search.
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
const email = `e2e-p5-${randomUUID().slice(0, 8)}@example.com`;
const password = `Pw-${randomUUID()}`;

test.beforeAll(async () => {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: "Alex Dev", timezone: "UTC" },
  });
  if (error) throw error;
  userId = data.user!.id;
});

test.afterAll(async () => {
  if (userId) await admin.auth.admin.deleteUser(userId);
});

test("goals, milestones, habit check-in, weekly reflection, knowledge & universal search", async ({ page }, testInfo) => {
  const tag = testInfo.project.name;
  const goalTitle = `Learn Spanish (${tag})`;
  const habitTitle = `Morning stretch (${tag})`;
  const reflectionWin = `Shipped personal milestones (${tag})`;

  await page.goto("/login?next=/goals");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/goals$/);

  // 1. Create a goal + add & complete a milestone
  await page.getByRole("button", { name: "New goal" }).click();
  await page.getByLabel("Title", { exact: true }).fill(goalTitle);
  await page.getByRole("button", { name: "Create goal" }).click();
  await expect(page.getByText(goalTitle)).toBeVisible();

  await page.getByLabel(`New milestone for ${goalTitle}`).fill("Finish A1 grammar");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Finish A1 grammar")).toBeVisible();
  await page.getByRole("checkbox", { name: "Toggle milestone Finish A1 grammar" }).click();
  await expect(page.getByText("1/1 milestones (100%)")).toBeVisible();

  // 2. Create a habit & check in today
  await page.getByRole("tab", { name: /Habits/ }).click();
  await page.getByRole("button", { name: "New habit" }).click();
  await page.getByLabel("Habit", { exact: true }).fill(habitTitle);
  await page.getByRole("button", { name: "Create habit" }).click();
  await expect(page.getByText(habitTitle)).toBeVisible();

  await page.getByRole("button", { name: new RegExp(`${habitTitle.replace(/[()]/g, "\\$&")}.*\\(today\\)`) }).click();
  await expect(page.getByText("1d streak")).toBeVisible();

  // 3. Save a weekly reflection
  await page.getByRole("tab", { name: "Weekly review" }).click();
  await page.getByLabel("What went well this week?").fill(reflectionWin);
  await page.getByRole("button", { name: "Save weekly reflection" }).click();
  await expect(page.getByText("Weekly reflection saved to Knowledge.")).toBeVisible();

  // 4. Verify reflection appears in Knowledge & Universal Search finds the goal
  await page.goto("/knowledge");
  await expect(page.getByText(reflectionWin)).toBeVisible();

  await page.getByLabel("Universal search").fill("Learn Spanish");
  await expect(page.getByRole("link", { name: new RegExp(goalTitle.replace(/[()]/g, "\\$&")) })).toBeVisible();
});
