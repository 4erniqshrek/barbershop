import type { PrismaClient } from "@prisma/client";
import { SlotTakenError, type BookingRepository } from "./repository";

const LIVE = ["PENDING", "CONFIRMED", "COMPLETED"] as const;
const day = (d: Date) => d.toISOString().slice(0, 10);

/** Turns a database overlap or deadlock refusal into SlotTakenError. */
export function asSlotError(error: unknown): unknown {
  const message = error instanceof Error ? error.message : "";
  const taken =
    ["appointments_no_overlap", "23P01", "40P01"].some((s) => message.includes(s)) ||
    (error as { code?: string }).code === "P2034";
  return taken ? new SlotTakenError() : error;
}

export function prismaRepository(db: PrismaClient): BookingRepository {
  return {
    settings: () => db.businessSettings.findUniqueOrThrow({ where: { id: 1 } }),

    services: () =>
      db.service.findMany({
        where: { active: true },
        orderBy: { sortOrder: "asc" },
        select: { id: true, name: true, nameBg: true, description: true, descriptionBg: true, durationMin: true, priceCents: true },
      }),

    barbers: () =>
      db.barber.findMany({
        where: { active: true },
        orderBy: { name: "asc" },
        select: { id: true, name: true, nameBg: true, bio: true, photoUrl: true },
      }),

    async schedule(barberId, from, to) {
      const overlapping = { barberId, startsAt: { lt: to }, endsAt: { gt: from } };
      const [workingHours, breaks, timeOff, appointments, blocked] = await Promise.all([
        db.workingHours.findMany({ where: { barberId } }),
        db.barberBreak.findMany({ where: { barberId } }),
        db.timeOff.findMany({
          where: {
            OR: [{ barberId }, { barberId: null }],
            startDate: { lte: to },
            endDate: { gte: from },
          },
        }),
        db.appointment.findMany({
          where: { ...overlapping, status: { in: [...LIVE] } },
          select: { startsAt: true, endsAt: true },
        }),
        db.blockedSlot.findMany({ where: overlapping, select: { startsAt: true, endsAt: true } }),
      ]);
      return {
        workingHours,
        breaks,
        timeOff: timeOff.map((t) => ({ startDate: day(t.startDate), endDate: day(t.endDate) })),
        busy: [...appointments, ...blocked],
      };
    },

    countUpcoming: (email, now) =>
      db.appointment.count({
        where: { customer: { email }, startsAt: { gt: now }, status: { in: ["PENDING", "CONFIRMED"] } },
      }),

    async create({ customer, ...booking }) {
      try {
        await db.$transaction(async (tx) => {
          // Reuse only an exact match. An anonymous visitor must not be able to
          // overwrite someone else's details by typing their email address.
          const existing = await tx.customer.findFirst({ where: customer });
          const { id } = existing ?? (await tx.customer.create({ data: customer }));
          await tx.appointment.create({ data: { ...booking, customerId: id } });
        });
      } catch (error) {
        throw asSlotError(error);
      }
    },
  };
}
