import type { PrismaClient } from "@prisma/client";
import { asSlotError } from "../booking/prismaRepository";
import type { AdminRepository } from "./repository";

const details = {
  customer: { select: { firstName: true, lastName: true, phone: true, email: true } },
  service: { select: { name: true, nameBg: true } },
};

export function prismaAdminRepository(db: PrismaClient): AdminRepository {
  return {
    userByEmail: (email) => db.user.findUnique({ where: { email }, select: { id: true, passwordHash: true } }),
    async passwordHash(id) {
      const user = await db.user.findFirst({ where: { id, role: "ADMIN" } });
      return user?.passwordHash ?? null;
    },
    timeZone: async () => (await db.businessSettings.findUniqueOrThrow({ where: { id: 1 } })).timeZone,
    appointments: (from, to) =>
      db.appointment.findMany({
        where: { startsAt: { lt: to }, endsAt: { gt: from } },
        orderBy: { startsAt: "asc" },
        include: details,
      }),
    appointment: (id) => db.appointment.findUnique({ where: { id }, include: details }),
    services: () => db.service.findMany({ orderBy: { sortOrder: "asc" } }),
    barbers: () => db.barber.findMany({ where: { active: true }, select: { id: true, name: true, nameBg: true } }),
    async blocks(from, to) {
      const rows = await db.blockedSlot.findMany({
        where: { startsAt: { lt: to }, endsAt: { gt: from } },
        orderBy: { startsAt: "asc" },
      });
      return rows.map((r) => ({ id: r.id, barberId: r.barberId, from: r.startsAt, to: r.endsAt }));
    },
    async daysOff(from) {
      const rows = await db.timeOff.findMany({ where: { endDate: { gte: from } }, orderBy: { startDate: "asc" } });
      return rows.map((r) => ({ id: r.id, barberId: r.barberId, from: r.startDate, to: r.endDate }));
    },
    async createAppointment({ customer, ...booking }) {
      try {
        const { barberId, serviceId, ...rest } = booking;
        await db.appointment.create({
          data: {
            ...rest,
            barber: { connect: { id: barberId } },
            service: { connect: { id: serviceId } },
            customer: { create: customer },
          },
        });
      } catch (error) {
        throw asSlotError(error);
      }
    },
    async setStatus(id, status) {
      try {
        await db.appointment.update({ where: { id }, data: { status } });
      } catch (error) {
        throw asSlotError(error);
      }
    },
    async move(id, startsAt, endsAt) {
      try {
        await db.appointment.update({ where: { id }, data: { startsAt, endsAt } });
      } catch (error) {
        throw asSlotError(error);
      }
    },
    async addBlock(barberId, startsAt, endsAt) {
      await db.blockedSlot.create({ data: { barberId, startsAt, endsAt } });
    },
    async addDayOff(barberId, startDate, endDate) {
      await db.timeOff.create({ data: { barberId, startDate, endDate } });
    },
    async removeClosure(type, id) {
      if (type === "block") await db.blockedSlot.deleteMany({ where: { id } });
      else await db.timeOff.deleteMany({ where: { id } });
    },
    async saveService({ id, ...data }) {
      if (id) await db.service.update({ where: { id }, data });
      else await db.service.create({ data });
    },
  };
}
