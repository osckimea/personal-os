/** Time-of-day greeting in the user's timezone. */
export function greetingFor(date: Date, timeZone: string): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone }).format(date),
  );
  if (hour < 5) return "Good evening";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

/** e.g. "Monday, 30 November" in the user's timezone. */
export function formatLongDate(date: Date, timeZone: string, locale = "en-GB"): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone,
  }).format(date);
}

/** True if `tz` is an IANA timezone the runtime recognises. */
export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Local YYYY-MM-DD key in the given timezone. */
export function localDateKey(date: Date, timeZone: string): string {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return fmt.format(date);
}

/** Short human-readable due date in the user's timezone (e.g. "Today, 14:00" or "3 Dec"). */
export function formatShortDue(iso: string, timeZone: string, now = new Date()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const targetKey = localDateKey(d, timeZone);
  const todayKey = localDateKey(now, timeZone);
  const tomorrow = new Date(now.getTime() + 86_400_000);
  const tomorrowKey = localDateKey(tomorrow, timeZone);

  const timeStr = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone,
  }).format(d);

  if (targetKey === todayKey) return `Today, ${timeStr}`;
  if (targetKey === tomorrowKey) return `Tomorrow, ${timeStr}`;

  const dateStr = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone,
  }).format(d);
  return timeStr === "00:00" ? dateStr : `${dateStr}, ${timeStr}`;
}

/** Convert an ISO UTC string into a `YYYY-MM-DDTHH:mm` value for `<input type="datetime-local">`. */
export function toDatetimeLocalValue(iso: string | null | undefined, timeZone?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: timeZone || undefined,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const m: Record<string, string> = {};
  for (const p of fmt.formatToParts(d)) {
    if (p.type !== "literal") m[p.type] = p.value;
  }
  const hh = m.hour === "24" ? "00" : m.hour;
  return `${m.year}-${m.month}-${m.day}T${hh}:${m.minute}`;
}

