/**
 * Auth smoke test: signup → Today → sign out → protected route redirects →
 * sign in → data persists.
 *
 * Uses the service role (test-only) to create a pre-confirmed user so the
 * test doesn't depend on email delivery, then deletes it afterwards.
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
const email = `e2e-${randomUUID().slice(0, 8)}@example.com`;
const password = `Pw-${randomUUID()}`;

test.beforeAll(async () => {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: "Robin Tester", timezone: "Europe/London" },
  });
  if (error) throw error;
  userId = data.user!.id;
});

test.afterAll(async () => {
  if (userId) await admin.auth.admin.deleteUser(userId);
});

test("signed-out users are redirected to login", async ({ page }) => {
  await page.goto("/tasks");
  await expect(page).toHaveURL(/\/login\?next=%2Ftasks/);
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
});

test("wrong password shows a generic error", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("definitely-wrong");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("form").getByRole("alert")).toContainText("Incorrect email or password");
});

test("sign in, navigate, sign out", async ({ page }) => {
  await page.goto("/login?next=/inbox");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page).toHaveURL(/\/inbox$/);
  await expect(page.getByRole("heading", { name: "Inbox", level: 1 })).toBeVisible();

  const nav = page.getByRole("navigation", { name: "Main" }).filter({ visible: true });
  await nav.getByRole("link", { name: /Today/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Robin");

  // Signed-in users skip the login page.
  await page.goto("/login");
  await expect(page).toHaveURL(/\/today$/);

  await page.getByRole("button", { name: "Account menu" }).filter({ visible: true }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login/);

  await page.goto("/today");
  await expect(page).toHaveURL(/\/login/);
});

test("settings persist across sessions", async ({ page }) => {
  await page.goto("/login?next=/settings");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/settings$/);

  await page.getByLabel("Timezone").selectOption("Africa/Accra");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Settings saved.")).toBeVisible();

  await page.context().clearCookies();
  await page.goto("/login?next=/settings");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByLabel("Timezone")).toHaveValue("Africa/Accra");
});
