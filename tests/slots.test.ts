import assert from "node:assert/strict";
import { test } from "node:test";
import { availableSlots, canCustomerChange, type SlotQuery } from "../src/server/booking/slots";
import { localToUtc } from "../src/server/booking/time";

const zone = "Europe/Sofia";
const day = "2027-01-04"; // a Monday
const at = (h: number, m = 0) => localToUtc(day, h * 60 + m, zone)!;

const base: SlotQuery = {
  date: day,
  durationMin: 60,
  intervalMin: 30,
  timeZone: zone,
  workingHours: [{ weekday: 1, startMin: 600, endMin: 900 }], // 10:00-15:00
  breaks: [{ weekday: 1, startMin: 780, endMin: 840 }], // 13:00-14:00
  timeOff: [],
  busy: [],
  now: new Date("2027-01-01T08:00:00Z"),
  minNoticeMin: 120,
  maxAdvanceDays: 60,
};

const times = (q: Partial<SlotQuery>) =>
  availableSlots({ ...base, ...q }).map((d) =>
    d.toLocaleTimeString("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit" }),
  );

test("service must fit inside working hours and around breaks", () => {
  assert.deepEqual(times({}), ["10:00", "10:30", "11:00", "11:30", "12:00", "14:00"]);
});

test("overlaps are removed, back-to-back bookings are allowed", () => {
  const busy = [{ startsAt: at(11), endsAt: at(12) }];
  assert.deepEqual(times({ busy }), ["10:00", "12:00", "14:00"]);
});

test("days off and holidays close the day", () => {
  assert.deepEqual(times({ timeOff: [{ startDate: day, endDate: day }] }), []);
});

test("past dates, far dates and short notice are rejected", () => {
  assert.deepEqual(times({ date: "2026-12-31" }), []);
  assert.deepEqual(times({ maxAdvanceDays: 2 }), []);
  assert.deepEqual(times({ now: at(9, 30) }), ["11:30", "12:00", "14:00"]);
});

test("Sofia winter and summer offsets", () => {
  assert.equal(at(10).toISOString(), "2027-01-04T08:00:00.000Z");
  assert.equal(localToUtc("2027-07-05", 600, zone)!.toISOString(), "2027-07-05T07:00:00.000Z");
});

test("skipped and repeated DST times", () => {
  assert.equal(localToUtc("2027-03-28", 3 * 60 + 30, zone), null);
  assert.equal(localToUtc("2027-10-31", 3 * 60 + 30, zone)!.toISOString(), "2027-10-31T00:30:00.000Z");
});

test("cancellation notice rule", () => {
  const starts = at(10);
  assert.equal(canCustomerChange(starts, new Date(starts.getTime() - 25 * 3_600_000), 1440), true);
  assert.equal(canCustomerChange(starts, new Date(starts.getTime() - 23 * 3_600_000), 1440), false);
  assert.equal(canCustomerChange(starts, starts, 0), false);
});
