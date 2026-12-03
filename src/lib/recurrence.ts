import { z } from "zod";

export const recurrenceRuleSchema = z.object({
  frequency: z.enum(["daily", "weekly", "monthly"]),
  interval: z.number().int().min(1).max(365).default(1),
  /** 0 = Sunday .. 6 = Saturday */
  daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  dayOfMonth: z.number().int().min(1).max(31).optional(),
  /** Inclusive local YYYY-MM-DD end date */
  endDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
    .nullable()
    .optional(),
});

export type RecurrenceRule = z.infer<typeof recurrenceRuleSchema>;

type LocalParts = {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  hour: number;
  minute: number;
  second: number;
};

function getLocalParts(date: Date, timeZone: string): LocalParts {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const map: Record<string, number> = {};
  for (const part of fmt.formatToParts(date)) {
    if (part.type !== "literal") map[part.type] = Number(part.value);
  }
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour === 24 ? 0 : map.hour,
    minute: map.minute,
    second: map.second,
  };
}

/** Convert local wall-clock parts in `timeZone` to a UTC Date (handles DST). */
function localPartsToUtc(parts: LocalParts, timeZone: string): Date {
  const guessMs = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  let date = new Date(guessMs);
  for (let i = 0; i < 2; i++) {
    const actual = getLocalParts(date, timeZone);
    const actualAsUtc = Date.UTC(
      actual.year,
      actual.month - 1,
      actual.day,
      actual.hour,
      actual.minute,
      actual.second,
    );
    const diff = guessMs - actualAsUtc;
    if (diff === 0) break;
    date = new Date(date.getTime() + diff);
  }
  return date;
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function addCalendarDays(year: number, month: number, day: number, delta: number) {
  const d = new Date(Date.UTC(year, month - 1, day + delta));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function toIsoDate(year: number, month: number, day: number) {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/**
 * Compute the next occurrence after `from` in the user's timezone.
 * Returns `null` if the next occurrence would fall after `rule.endDate`.
 */
export function computeNextOccurrence(
  from: Date,
  rule: RecurrenceRule,
  timeZone = "UTC",
): Date | null {
  const local = getLocalParts(from, timeZone);
  const interval = Math.max(1, rule.interval || 1);
  let nextDate: { year: number; month: number; day: number };

  if (rule.frequency === "daily") {
    nextDate = addCalendarDays(local.year, local.month, local.day, interval);
  } else if (rule.frequency === "weekly") {
    const days = [...new Set(rule.daysOfWeek ?? [])].sort((a, b) => a - b);
    if (days.length === 0) {
      nextDate = addCalendarDays(local.year, local.month, local.day, 7 * interval);
    } else {
      const currentDow = new Date(Date.UTC(local.year, local.month - 1, local.day)).getUTCDay();
      const laterThisWeek = days.find((d) => d > currentDow);
      if (laterThisWeek !== undefined) {
        nextDate = addCalendarDays(local.year, local.month, local.day, laterThisWeek - currentDow);
      } else {
        const delta = 7 * interval - (currentDow - days[0]);
        nextDate = addCalendarDays(local.year, local.month, local.day, delta);
      }
    }
  } else {
    // monthly
    const totalMonths = local.year * 12 + (local.month - 1) + interval;
    const targetYear = Math.floor(totalMonths / 12);
    const targetMonth = (totalMonths % 12) + 1;
    const desiredDay = rule.dayOfMonth ?? local.day;
    const clampedDay = Math.min(desiredDay, daysInMonth(targetYear, targetMonth));
    nextDate = { year: targetYear, month: targetMonth, day: clampedDay };
  }

  if (rule.endDate && toIsoDate(nextDate.year, nextDate.month, nextDate.day) > rule.endDate) {
    return null;
  }

  return localPartsToUtc(
    {
      ...nextDate,
      hour: local.hour,
      minute: local.minute,
      second: local.second,
    },
    timeZone,
  );
}

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function formatRecurrence(rule: RecurrenceRule | null | undefined): string {
  if (!rule) return "";
  const interval = rule.interval || 1;
  if (rule.frequency === "daily") {
    return interval === 1 ? "Daily" : `Every ${interval} days`;
  }
  if (rule.frequency === "weekly") {
    const base = interval === 1 ? "Weekly" : `Every ${interval} weeks`;
    if (rule.daysOfWeek?.length) {
      const labels = [...new Set(rule.daysOfWeek)]
        .sort((a, b) => a - b)
        .map((d) => DAY_NAMES[d])
        .join(", ");
      return `${base} (${labels})`;
    }
    return base;
  }
  const base = interval === 1 ? "Monthly" : `Every ${interval} months`;
  return rule.dayOfMonth ? `${base} (day ${rule.dayOfMonth})` : base;
}

/** Safely parse a JSONB recurrence_rule column from Supabase. */
export function parseRecurrenceRule(raw: unknown): RecurrenceRule | null {
  if (!raw || typeof raw !== "object") return null;
  const parsed = recurrenceRuleSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}
