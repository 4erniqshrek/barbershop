// Needs a migrated, seeded database and a generated Prisma client (runs in CI).
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { PrismaClient } from "@prisma/client";
import { prismaAdminRepository } from "../src/server/admin/prismaRepository";
import { prismaRepository } from "../src/server/booking/prismaRepository";
import { SlotTakenError } from "../src/server/booking/repository";
import { createBooking, getAvailability } from "../src/server/booking/service";

const db = new PrismaClient();
const repo = prismaRepository(db);
after(() => db.$disconnect());

test("two simultaneous requests for one time give exactly one booking", async () => {
  const [service] = await repo.services();
  const [barber] = await repo.barbers();
  const now = new Date();
  const choice = { serviceId: service.id, barberId: barber.id };

  let startsAt: string | undefined;
  for (let ahead = 2; ahead < 14 && !startsAt; ahead++) {
    const date = new Date(now.getTime() + ahead * 86_400_000).toISOString().slice(0, 10);
    startsAt = (await getAvailability(repo, { ...choice, date }, now)).slots[0];
  }
  assert.ok(startsAt, "no free slot found");

  const attempt = (email: string) =>
    createBooking(
      repo,
      { ...choice, startsAt: startsAt!, firstName: "Test", lastName: "User", phone: "0888000000", email, notes: "" },
      now,
    );
  const results = await Promise.allSettled([attempt("a@example.com"), attempt("b@example.com")]);

  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  const refused = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
  assert.equal(refused.reason.status, 409);
});

test("admin queries run against the real database", async () => {
  const admin = prismaAdminRepository(db);
  const [barber] = await admin.barbers();
  const [service] = await admin.services();
  const startsAt = new Date("2035-01-01T10:00:00Z");
  const endsAt = new Date("2035-01-01T10:30:00Z");
  const walkin = (reference: string) =>
    admin.createAppointment({
      reference, barberId: barber.id, serviceId: service.id, startsAt, endsAt, priceCents: 1000, notes: "",
      customer: { firstName: "Walk", lastName: "", phone: "", email: null },
    });
  await walkin("BK-ADMINA");
  await assert.rejects(walkin("BK-ADMINB"), SlotTakenError);
  const [found] = await admin.appointments(startsAt, endsAt);
  assert.equal(found.customer.firstName, "Walk");
  await admin.move(found.id, new Date("2035-01-02T10:00:00Z"), new Date("2035-01-02T10:30:00Z"));
  await admin.setStatus(found.id, "CANCELLED");
  assert.equal((await admin.appointment(found.id))?.status, "CANCELLED");
  await admin.addBlock(barber.id, startsAt, endsAt);
  const [block] = await admin.blocks(startsAt, endsAt);
  await admin.removeClosure("block", block.id);
  await admin.addDayOff(barber.id, startsAt, startsAt);
  const [off] = await admin.daysOff(startsAt);
  await admin.removeClosure("dayoff", off.id);
});
