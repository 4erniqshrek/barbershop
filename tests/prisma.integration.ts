// Needs a migrated, seeded database and a generated Prisma client (runs in CI).
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { PrismaClient } from "@prisma/client";
import { prismaRepository } from "../src/server/booking/prismaRepository";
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
