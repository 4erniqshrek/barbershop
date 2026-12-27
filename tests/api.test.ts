import assert from "node:assert/strict";
import { test } from "node:test";
import { bookingHandlers } from "../src/server/booking/handlers";
import { SlotTakenError, type BookingRepository, type NewBooking } from "../src/server/booking/repository";

const serviceId = "11111111-1111-4111-8111-111111111111";
const barberId = "22222222-2222-4222-8222-222222222222";
const now = new Date("2027-01-01T08:00:00Z");
const startsAt = "2027-01-04T08:00:00.000Z"; // Monday 10:00 in Sofia

/** In-memory stand-in for the database. */
function setup() {
  const saved: NewBooking[] = [];
  const repo: BookingRepository = {
    settings: async () => ({
      timeZone: "Europe/Sofia", currency: "EUR", slotIntervalMin: 30, minNoticeMin: 120, maxAdvanceDays: 60,
    }),
    services: async () => [{ id: serviceId, name: "Haircut", nameBg: "", description: "", descriptionBg: "", durationMin: 30, priceCents: 1500 }],
    barbers: async () => [{ id: barberId, name: "Sample", nameBg: "", bio: "", photoUrl: null }],
    schedule: async () => ({
      workingHours: [{ weekday: 1, startMin: 600, endMin: 720 }],
      breaks: [],
      timeOff: [],
      busy: saved.map(({ startsAt, endsAt }) => ({ startsAt, endsAt })),
    }),
    countUpcoming: async (email) => saved.filter((b) => b.customer.email === email).length,
    create: async (booking) => {
      if (saved.some((b) => b.startsAt < booking.endsAt && b.endsAt > booking.startsAt)) {
        throw new SlotTakenError();
      }
      saved.push(booking);
    },
  };
  return { saved, repo, api: bookingHandlers(repo, () => now) };
}

const valid = {
  serviceId, barberId, startsAt,
  firstName: "Ivan", lastName: "Petrov", phone: "+359 88 123 4567", email: "Ivan@Example.com",
};

const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("https://shop.test/api/bookings", {
    method: "POST",
    headers: { "content-type": "application/json", host: "shop.test", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

const availability = (date: string) =>
  new Request(`https://shop.test/api/availability?serviceId=${serviceId}&barberId=${barberId}&date=${date}`);

test("a booking is saved with server-side duration and price", async () => {
  const { api, saved } = setup();
  const response = await api.createBooking(post({ ...valid, priceCents: 1, endsAt: startsAt }));
  assert.equal(response.status, 201);
  const body = await response.json();
  assert.match(body.reference, /^BK-[A-Z2-9]{8}$/);
  assert.equal(body.priceCents, 1500);
  assert.equal(saved[0].endsAt.toISOString(), "2027-01-04T08:30:00.000Z");
  assert.equal(saved[0].customer.email, "ivan@example.com");
});

test("a booked time disappears and cannot be booked again", async () => {
  const { api } = setup();
  const before = await (await api.availability(availability("2027-01-04"))).json();
  await api.createBooking(post(valid));
  const after = await (await api.availability(availability("2027-01-04"))).json();
  assert.equal(before.slots.length - after.slots.length, 1);
  assert.equal((await api.createBooking(post(valid))).status, 409);
});

test("a race lost at the database returns 409", async () => {
  const { repo } = setup();
  repo.create = async () => {
    throw new SlotTakenError();
  };
  const api = bookingHandlers(repo, () => now);
  assert.equal((await api.createBooking(post(valid))).status, 409);
});

test("times outside the schedule are refused", async () => {
  const { api, saved } = setup();
  const response = await api.createBooking(post({ ...valid, startsAt: "2027-01-04T08:07:00.000Z" }));
  assert.equal(response.status, 409);
  assert.equal(saved.length, 0);
});

test("bad input, wrong type and cross-site posts are refused", async () => {
  const { api, saved } = setup();
  assert.equal((await api.createBooking(post({ ...valid, email: "no" }))).status, 400);
  assert.equal((await api.createBooking(post("{"))).status, 400);
  assert.equal((await api.createBooking(post(valid, { "content-type": "text/plain" }))).status, 415);
  assert.equal((await api.createBooking(post(valid, { origin: "https://evil.test" }))).status, 403);
  assert.equal((await api.availability(availability("2027-02-30"))).status, 400);
  assert.equal(saved.length, 0);
});

test("one email is limited to three upcoming bookings", async () => {
  const { api } = setup();
  const statuses: number[] = [];
  for (const time of ["08:00", "08:30", "09:00", "09:30"]) {
    const response = await api.createBooking(post({ ...valid, startsAt: `2027-01-04T${time}:00.000Z` }));
    statuses.push(response.status);
  }
  assert.deepEqual(statuses, [201, 201, 201, 429]);
});

test("repeated posts from one address are rate limited", async () => {
  const { api } = setup();
  for (let i = 0; i < 5; i++) await api.createBooking(post({}));
  assert.equal((await api.createBooking(post(valid))).status, 429);
});

test("database errors are not leaked", async (t) => {
  t.mock.method(console, "error", () => {});
  const { repo } = setup();
  repo.services = async () => {
    throw new Error("password=secret");
  };
  const response = await bookingHandlers(repo).services(new Request("https://shop.test/api/services"));
  assert.equal(response.status, 500);
  assert.doesNotMatch(await response.text(), /secret/);
});
