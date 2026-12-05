export type HabitLogLike = {
  log_date: string; // YYYY-MM-DD
  status: string; // 'done' | 'skipped' | 'missed'
};

export type HabitStats = {
  currentStreak: number;
  doneLast30Days: number;
  completionRate30d: number;
  /** Map of YYYY-MM-DD -> status for quick lookup */
  statusByDate: Record<string, string>;
};

export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

/** Returns the 7 dates ending on `todayKey`, oldest to newest. */
export function last7DateKeys(todayKey: string): string[] {
  return Array.from({ length: 7 }, (_, i) => shiftIsoDate(todayKey, i - 6));
}

/**
 * Pure habit streak & 30-day rate calculator.
 * - Counts consecutive `done` days walking backwards from `todayKey` (or
 *   yesterday if today isn't logged yet).
 * - `skipped` days do not break a streak, nor do they increment it.
 */
export function computeHabitStats(logs: HabitLogLike[], todayKey: string): HabitStats {
  const statusByDate: Record<string, string> = {};
  for (const log of logs) {
    statusByDate[log.log_date] = log.status;
  }

  // Current streak
  let currentStreak = 0;
  let cursor = todayKey;
  if (!statusByDate[cursor]) {
    cursor = shiftIsoDate(todayKey, -1);
  }
  for (let i = 0; i < 365; i++) {
    const st = statusByDate[cursor];
    if (st === "done") {
      currentStreak += 1;
      cursor = shiftIsoDate(cursor, -1);
    } else if (st === "skipped") {
      cursor = shiftIsoDate(cursor, -1);
    } else {
      break;
    }
  }

  // 30-day completion count
  let doneLast30Days = 0;
  for (let i = 0; i < 30; i++) {
    const key = shiftIsoDate(todayKey, -i);
    if (statusByDate[key] === "done") doneLast30Days += 1;
  }

  return {
    currentStreak,
    doneLast30Days,
    completionRate30d: Math.round((doneLast30Days / 30) * 100),
    statusByDate,
  };
}
