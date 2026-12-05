import { localDateKey } from "@/lib/dates";
import { localWallTimeToDate } from "@/lib/planning/slots";

export type SnoozePreset = "1h" | "3h" | "tomorrow_morning";

/** Compute the next reminder timestamp in UTC, respecting the user's timezone. */
export function computeSnoozeIso(preset: SnoozePreset, timeZone: string, now = new Date()): string {
  if (preset === "1h") {
    return new Date(now.getTime() + 60 * 60_000).toISOString();
  }
  if (preset === "3h") {
    return new Date(now.getTime() + 3 * 60 * 60_000).toISOString();
  }
  // tomorrow_morning -> 09:00 local time tomorrow
  const tomorrow = new Date(now.getTime() + 86_400_000);
  const tomorrowKey = localDateKey(tomorrow, timeZone);
  return localWallTimeToDate(tomorrowKey, "09:00", timeZone).toISOString();
}
