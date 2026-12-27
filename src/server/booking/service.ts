import { randomInt } from "node:crypto";
import { SlotTakenError, type BookingRepository, type ServiceInfo, type Settings } from "./repository";
import { availableSlots } from "./slots";
import { localDate } from "./time";
import type { BookingInput } from "./validation";

export const MAX_UPCOMING_PER_EMAIL = 3;

export class BookingError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

const slotTaken = () =>
  new BookingError(409, "SLOT_UNAVAILABLE", "That time is no longer available. Please pick another.");

async function findChoice(repo: BookingRepository, serviceId: string, barberId: string) {
  const [services, barbers] = await Promise.all([repo.services(), repo.barbers()]);
  const service = services.find((s) => s.id === serviceId);
  if (!service) throw new BookingError(404, "SERVICE_NOT_FOUND", "Service not found.");
  if (!barbers.some((b) => b.id === barberId)) {
    throw new BookingError(404, "BARBER_NOT_FOUND", "Barber not found.");
  }
  return service;
}

async function slotsFor(
  repo: BookingRepository,
  settings: Settings,
  service: ServiceInfo,
  barberId: string,
  date: string,
  now: Date,
) {
  const midnight = Date.parse(`${date}T00:00:00Z`);
  const schedule = await repo.schedule(
    barberId,
    new Date(midnight - 86_400_000),
    new Date(midnight + 2 * 86_400_000),
  );
  return availableSlots({
    ...settings,
    ...schedule,
    intervalMin: settings.slotIntervalMin,
    durationMin: service.durationMin,
    date,
    now,
  });
}

export async function getAvailability(
  repo: BookingRepository,
  query: { serviceId: string; barberId: string; date: string },
  now: Date,
) {
  const service = await findChoice(repo, query.serviceId, query.barberId);
  const settings = await repo.settings();
  const slots = await slotsFor(repo, settings, service, query.barberId, query.date, now);
  return { timeZone: settings.timeZone, slots: slots.map((s) => s.toISOString()) };
}

export function newReference(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O or 1/I
  return "BK-" + Array.from({ length: 8 }, () => alphabet[randomInt(alphabet.length)]).join("");
}

export async function createBooking(repo: BookingRepository, input: BookingInput, now: Date) {
  const service = await findChoice(repo, input.serviceId, input.barberId);
  const settings = await repo.settings();
  const startsAt = new Date(input.startsAt);

  // The client's choice is never trusted: recompute what is open.
  const date = localDate(startsAt, settings.timeZone);
  const slots = await slotsFor(repo, settings, service, input.barberId, date, now);
  if (!slots.some((s) => s.getTime() === startsAt.getTime())) throw slotTaken();

  if ((await repo.countUpcoming(input.email, now)) >= MAX_UPCOMING_PER_EMAIL) {
    throw new BookingError(429, "TOO_MANY_BOOKINGS", "You already have several upcoming bookings. Please call us.");
  }

  const booking = {
    reference: newReference(),
    barberId: input.barberId,
    serviceId: service.id,
    startsAt,
    endsAt: new Date(startsAt.getTime() + service.durationMin * 60_000),
    priceCents: service.priceCents,
    notes: input.notes,
    customer: {
      firstName: input.firstName,
      lastName: input.lastName,
      phone: input.phone,
      email: input.email,
    },
  };
  try {
    await repo.create(booking);
  } catch (error) {
    if (error instanceof SlotTakenError) throw slotTaken();
    throw error;
  }
  return {
    reference: booking.reference,
    service: service.name,
    startsAt: booking.startsAt.toISOString(),
    endsAt: booking.endsAt.toISOString(),
    priceCents: booking.priceCents,
    currency: settings.currency,
    timeZone: settings.timeZone,
  };
}
