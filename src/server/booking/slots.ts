import { localDate, localToUtc, weekdayOf } from "./time";

export interface WeeklyRange {
  weekday: number; // 0 = Sunday
  startMin: number;
  endMin: number;
}

export interface Interval {
  startsAt: Date;
  endsAt: Date;
}

export interface SlotQuery {
  date: string; // shop-local YYYY-MM-DD
  durationMin: number;
  intervalMin: number;
  timeZone: string;
  workingHours: WeeklyRange[];
  breaks: WeeklyRange[];
  /** Inclusive date ranges: the barber's days off plus shop holidays. */
  timeOff: { startDate: string; endDate: string }[];
  /** Live appointments and admin-blocked slots for this barber. */
  busy: Interval[];
  now: Date;
  minNoticeMin: number;
  maxAdvanceDays: number;
}

/** Start times (UTC) at which the whole service fits. */
export function availableSlots(q: SlotQuery): Date[] {
  if (q.durationMin <= 0 || q.intervalMin <= 0) return [];
  if (q.timeOff.some((o) => q.date >= o.startDate && q.date <= o.endDate)) return [];

  const today = localDate(q.now, q.timeZone);
  const daysAhead = (Date.parse(q.date) - Date.parse(today)) / 86_400_000;
  if (daysAhead < 0 || daysAhead > q.maxAdvanceDays) return [];

  const weekday = weekdayOf(q.date);
  const breaks = q.breaks.filter((b) => b.weekday === weekday);
  const earliest = q.now.getTime() + q.minNoticeMin * 60_000;
  const slots: Date[] = [];

  for (const shift of q.workingHours.filter((h) => h.weekday === weekday)) {
    for (let start = shift.startMin; start + q.durationMin <= shift.endMin; start += q.intervalMin) {
      const end = start + q.durationMin;
      if (breaks.some((b) => start < b.endMin && end > b.startMin)) continue;

      const startsAt = localToUtc(q.date, start, q.timeZone);
      if (!startsAt || startsAt.getTime() < earliest) continue;
      const endsAt = new Date(startsAt.getTime() + q.durationMin * 60_000);

      // Half-open ranges: one booking may start exactly when another ends.
      if (q.busy.some((b) => startsAt < b.endsAt && endsAt > b.startsAt)) continue;
      slots.push(startsAt);
    }
  }
  return slots.sort((a, b) => a.getTime() - b.getTime());
}

/** Customer self-service cancel and reschedule rule. Admins bypass it. */
export function canCustomerChange(startsAt: Date, now: Date, cancelNoticeMin: number): boolean {
  const remaining = startsAt.getTime() - now.getTime();
  return remaining > 0 && remaining >= cancelNoticeMin * 60_000;
}
