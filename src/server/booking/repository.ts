import type { Interval, WeeklyRange } from "./slots";

export interface ServiceInfo {
  id: string;
  name: string;
  nameBg: string;
  description: string;
  descriptionBg: string;
  durationMin: number;
  priceCents: number;
}

export interface BarberInfo {
  id: string;
  name: string;
  nameBg: string;
  bio: string;
  photoUrl: string | null;
}

export interface Settings {
  timeZone: string;
  currency: string;
  slotIntervalMin: number;
  minNoticeMin: number;
  maxAdvanceDays: number;
}

export interface Schedule {
  workingHours: WeeklyRange[];
  breaks: WeeklyRange[];
  timeOff: { startDate: string; endDate: string }[];
  busy: Interval[];
}

export interface NewBooking {
  reference: string;
  barberId: string;
  serviceId: string;
  startsAt: Date;
  endsAt: Date;
  priceCents: number;
  notes: string;
  customer: { firstName: string; lastName: string; phone: string; email: string };
}

/** The database refused the booking because the time is already taken. */
export class SlotTakenError extends Error {}

export interface BookingRepository {
  settings(): Promise<Settings>;
  services(): Promise<ServiceInfo[]>; // active only
  barbers(): Promise<BarberInfo[]>; // active only
  schedule(barberId: string, from: Date, to: Date): Promise<Schedule>;
  countUpcoming(email: string, now: Date): Promise<number>;
  create(booking: NewBooking): Promise<void>; // throws SlotTakenError
}
