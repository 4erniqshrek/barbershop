/** Converts between shop wall-clock time and UTC. Dates are "YYYY-MM-DD". */

function wallClock(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
}

/**
 * Returns null for a wall-clock time that does not exist (spring DST gap).
 * For a repeated time (autumn), returns the first occurrence.
 */
export function localToUtc(date: string, minutes: number, timeZone: string): Date | null {
  const wanted = Date.parse(`${date}T00:00:00Z`) + minutes * 60_000;
  const matches: number[] = [];
  // Try the offsets in force a day before and a day after.
  for (const probe of [wanted - 86_400_000, wanted + 86_400_000]) {
    const offset = wallClock(new Date(probe), timeZone) - probe;
    const candidate = wanted - offset;
    if (wallClock(new Date(candidate), timeZone) === wanted) matches.push(candidate);
  }
  return matches.length ? new Date(Math.min(...matches)) : null;
}

export function localDate(instant: Date, timeZone: string): string {
  return new Date(wallClock(instant, timeZone)).toISOString().slice(0, 10);
}

export function weekdayOf(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}
