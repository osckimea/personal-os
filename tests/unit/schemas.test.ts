import { describe, expect, it } from "vitest";
import { loginSchema, signupSchema } from "@/features/auth/schemas";
import { profileSchema } from "@/features/settings/schemas";
import { formatLongDate, greetingFor, isValidTimeZone } from "@/lib/dates";

describe("auth schemas", () => {
  it("normalises email", () => {
    const r = loginSchema.parse({ email: "  Me@Example.COM ", password: "x" });
    expect(r.email).toBe("me@example.com");
  });

  it("rejects short passwords on signup", () => {
    const r = signupSchema.safeParse({ displayName: "A", email: "a@b.co", password: "short" });
    expect(r.success).toBe(false);
  });

  it("requires a display name", () => {
    const r = signupSchema.safeParse({ displayName: "   ", email: "a@b.co", password: "longenough" });
    expect(r.success).toBe(false);
  });

  it("defaults timezone to UTC", () => {
    const r = signupSchema.parse({ displayName: "Ana", email: "a@b.co", password: "longenough" });
    expect(r.timezone).toBe("UTC");
  });
});

describe("profile schema", () => {
  it("accepts IANA timezones", () => {
    expect(profileSchema.safeParse({ displayName: "Ana", timezone: "Africa/Accra" }).success).toBe(true);
  });
  it("rejects invalid timezones", () => {
    expect(profileSchema.safeParse({ displayName: "Ana", timezone: "Mars/Olympus" }).success).toBe(false);
  });
});

describe("dates", () => {
  // 2026-11-30T07:30Z
  const d = new Date(Date.UTC(2026, 10, 30, 7, 30));

  it("greets according to the user's timezone, not the server's", () => {
    expect(greetingFor(d, "UTC")).toBe("Good morning");
    expect(greetingFor(d, "America/Los_Angeles")).toBe("Good evening"); // 23:30 previous day
    expect(greetingFor(d, "Asia/Tokyo")).toBe("Good afternoon"); // 16:30
  });

  it("formats the date in the user's timezone", () => {
    expect(formatLongDate(d, "UTC")).toBe("Monday 30 November");
    expect(formatLongDate(d, "America/Los_Angeles")).toBe("Sunday 29 November");
  });

  it("validates timezones", () => {
    expect(isValidTimeZone("Europe/London")).toBe(true);
    expect(isValidTimeZone("Nope/Nowhere")).toBe(false);
  });
});
