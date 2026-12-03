import type { FixedBlock, ScheduleConflict, TimeInterval } from "./types";
import type { PlanningPreferences } from "./preferences";
import { localDateKey } from "@/lib/dates";

type LocalParts = {
  year: number;
  month: number;
  day: number;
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
  const m: Record<string, number> = {};
  for (const p of fmt.formatToParts(date)) {
    if (p.type !== "literal") m[p.type] = Number(p.value);
  }
  return {
    year: m.year,
    month: m.month,
    day: m.day,
    hour: m.hour === 24 ? 0 : m.hour,
    minute: m.minute,
    second: m.second,
  };
}

/** Convert a local date (`YYYY-MM-DD`) + wall-clock time (`HH:MM`) in `timeZone` to a UTC Date. */
export function localWallTimeToDate(planDate: string, hhmm: string, timeZone: string): Date {
  const [year, month, day] = planDate.split("-").map(Number);
  const [hour, minute] = hhmm.split(":").map(Number);
  const guessMs = Date.UTC(year, month - 1, day, hour, minute, 0);
  let d = new Date(guessMs);
  for (let i = 0; i < 2; i++) {
    const actual = getLocalParts(d, timeZone);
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
    d = new Date(d.getTime() + diff);
  }
  return d;
}

/** Round `ms` up to the next 15-minute boundary. */
function ceilTo15Min(ms: number): number {
  const step = 15 * 60_000;
  return Math.ceil(ms / step) * step;
}

/**
 * Compute the scheduling window for flexible tasks on `planDate`.
 * If `planDate` is today and `now` is already inside the workday, starts at
 * the next 15-minute boundary so tasks aren't placed in the past.
 */
export function computeWorkWindow(
  planDate: string,
  preferences: PlanningPreferences,
  timeZone: string,
  now: Date,
): TimeInterval {
  const dayStartMs = localWallTimeToDate(planDate, preferences.dayStart, timeZone).getTime();
  const dayEndMs = localWallTimeToDate(planDate, preferences.dayEnd, timeZone).getTime();

  const todayKey = localDateKey(now, timeZone);
  if (planDate === todayKey) {
    const nowRounded = ceilTo15Min(now.getTime());
    if (nowRounded > dayStartMs) {
      return { startMs: Math.min(nowRounded, dayEndMs), endMs: dayEndMs };
    }
  }
  return { startMs: dayStartMs, endMs: dayEndMs };
}

/** Detect all overlapping pairs of fixed activities (events + fixed tasks). */
export function detectFixedConflicts(blocks: FixedBlock[]): ScheduleConflict[] {
  const sorted = [...blocks].sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs);
  const conflicts: ScheduleConflict[] = [];

  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      const a = sorted[i];
      const b = sorted[j];
      if (b.startMs >= a.endMs) break;
      conflicts.push({
        first: {
          kind: a.kind,
          id: a.id,
          title: a.title,
          startAt: new Date(a.startMs).toISOString(),
          endAt: new Date(a.endMs).toISOString(),
        },
        second: {
          kind: b.kind,
          id: b.id,
          title: b.title,
          startAt: new Date(b.startMs).toISOString(),
          endAt: new Date(b.endMs).toISOString(),
        },
      });
    }
  }
  return conflicts;
}

/**
 * Subtract fixed blocks from the work window, returning sorted non-overlapping
 * free intervals for flexible task placement.
 */
export function computeFreeSlots(
  window: TimeInterval,
  fixedBlocks: FixedBlock[],
  bufferMinutes: number,
): { freeSlots: TimeInterval[]; fixedOverlapMinutes: number } {
  if (window.endMs <= window.startMs) {
    return { freeSlots: [], fixedOverlapMinutes: 0 };
  }

  const bufferMs = bufferMinutes * 60_000;

  // Clip raw fixed blocks to the window for accurate fixed-time reporting.
  const rawClipped = fixedBlocks
    .map((b) => ({
      startMs: Math.max(window.startMs, b.startMs),
      endMs: Math.min(window.endMs, b.endMs),
    }))
    .filter((b) => b.endMs > b.startMs);

  const mergedRaw = mergeIntervals(rawClipped);
  const fixedOverlapMinutes = Math.round(
    mergedRaw.reduce((sum, b) => sum + (b.endMs - b.startMs), 0) / 60_000,
  );

  // Pad fixed blocks by buffer on both sides when carving free slots for flexible tasks.
  const padded = fixedBlocks
    .map((b) => ({
      startMs: Math.max(window.startMs, b.startMs - bufferMs),
      endMs: Math.min(window.endMs, b.endMs + bufferMs),
    }))
    .filter((b) => b.endMs > b.startMs);

  const mergedPadded = mergeIntervals(padded);
  const freeSlots: TimeInterval[] = [];
  let cursor = window.startMs;

  for (const block of mergedPadded) {
    if (block.startMs > cursor) {
      freeSlots.push({ startMs: cursor, endMs: block.startMs });
    }
    cursor = Math.max(cursor, block.endMs);
  }
  if (cursor < window.endMs) {
    freeSlots.push({ startMs: cursor, endMs: window.endMs });
  }

  return { freeSlots, fixedOverlapMinutes };
}

function mergeIntervals(intervals: TimeInterval[]): TimeInterval[] {
  if (intervals.length === 0) return [];
  const sorted = [...intervals].sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs);
  const merged: TimeInterval[] = [{ ...sorted[0] }];
  for (let i = 1; i < sorted.length; i++) {
    const last = merged[merged.length - 1];
    if (sorted[i].startMs <= last.endMs) {
      last.endMs = Math.max(last.endMs, sorted[i].endMs);
    } else {
      merged.push({ ...sorted[i] });
    }
  }
  return merged;
}
