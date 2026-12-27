import assert from "node:assert/strict";
import { test } from "node:test";
import { hashPassword, verifyPassword } from "../src/server/admin/auth";
import { adminHandlers } from "../src/server/admin/handlers";
import type { AdminAppointment, AdminRepository, Closure } from "../src/server/admin/repository";

const uid = "33333333-3333-4333-8333-333333333333";
const sid = "11111111-1111-4111-8111-111111111111";
const bid = "22222222-2222-4222-8222-222222222222";
const password = "a long test password";

async function setup() {
  let hash = await hashPassword(password);
  let now = new Date("2027-01-01T08:00:00Z");
  const saved: AdminAppointment[] = [];
  const blocks: Closure[] = [];
  const repo: AdminRepository = {
    userByEmail: async (email) => (email === "a@b.com" ? { id: uid, passwordHash: hash } : null),
    passwordHash: async (id) => (id === uid ? hash : null),
    timeZone: async () => "Europe/Sofia",
    appointments: async (from, to) => saved.filter((a) => a.startsAt < to && a.endsAt > from),
    appointment: async (id) => saved.find((a) => a.id === id) ?? null,
    services: async () => [{ id: sid, name: "Haircut", nameBg: "", durationMin: 30, priceCents: 1000, active: true }],
    barbers: async () => [{ id: bid, name: "Ivaylo", nameBg: "" }],
    blocks: async (from, to) => blocks.filter((b) => b.from < to && b.to > from),
    daysOff: async () => [],
    createAppointment: async (b) => {
      saved.push({ ...b, id: uid, status: "CONFIRMED", service: { name: "Haircut", nameBg: "" } });
    },
    setStatus: async (id, status) => {
      saved.find((a) => a.id === id)!.status = status;
    },
    move: async (id, startsAt, endsAt) => {
      Object.assign(saved.find((a) => a.id === id)!, { startsAt, endsAt });
    },
    addBlock: async (barberId, from, to) => {
      blocks.push({ id: uid, barberId, from, to });
    },
    addDayOff: async () => {},
    removeClosure: async () => {},
    saveService: async () => {},
  };
  const handle = adminHandlers(repo, () => "s".repeat(32), () => now);
  const post = (action: string, body: object, headers: Record<string, string> = {}) =>
    handle(
      action,
      new Request(`https://shop.test/api/admin/${action}`, {
        method: "POST",
        headers: { "content-type": "application/json", host: "shop.test", ...headers },
        body: JSON.stringify(body),
      }),
    );
  const login = async () => {
    const response = await post("login", { email: "a@b.com", password });
    return { response, cookie: response.headers.get("set-cookie")?.split(";")[0] ?? "" };
  };
  const overview = (cookie: string) =>
    handle("overview", new Request("https://shop.test/api/admin/overview?from=2027-01-01&to=2027-01-31", { headers: { cookie } }));
  return {
    saved, post, login, overview,
    changePassword: async () => (hash = await hashPassword("another long password")),
    later: (hours: number) => (now = new Date(now.getTime() + hours * 3_600_000)),
  };
}

test("passwords are salted and verified", async () => {
  const a = await hashPassword(password);
  assert.notEqual(a, await hashPassword(password));
  assert.equal(await verifyPassword(password, a), true);
  assert.equal(await verifyPassword("wrong", a), false);
});

test("login sets a protected cookie that opens the dashboard", async () => {
  const s = await setup();
  const { response, cookie } = await s.login();
  assert.match(response.headers.get("set-cookie")!, /HttpOnly; Secure; SameSite=Strict/);
  assert.equal((await s.overview(cookie)).status, 200);
});

test("no access without a valid, current session", async () => {
  const s = await setup();
  assert.equal((await s.overview("")).status, 401);
  assert.equal((await s.post("status", { id: uid, status: "CANCELLED" })).status, 401);
  const { cookie } = await s.login();
  assert.equal((await s.overview(cookie.slice(0, -2) + "xx")).status, 401);
  s.later(13);
  assert.equal((await s.overview(cookie)).status, 401);
});

test("changing the password ends old sessions", async () => {
  const s = await setup();
  const { cookie } = await s.login();
  await s.changePassword();
  assert.equal((await s.overview(cookie)).status, 401);
});

test("wrong passwords are refused and then rate limited", async () => {
  const s = await setup();
  const statuses: number[] = [];
  for (let i = 0; i < 6; i++) statuses.push((await s.post("login", { email: "a@b.com", password: "no" })).status);
  assert.deepEqual(statuses, [401, 401, 401, 401, 401, 429]);
});

test("walk-in, reschedule, block and cancel", async () => {
  const s = await setup();
  const { cookie } = await s.login();
  const run = async (action: string, body: object) => (await s.post(action, body, { cookie })).status;
  const walkin = { serviceId: sid, barberId: bid, date: "2027-01-04", time: "10:00", firstName: "Petar" };
  assert.equal(await run("walkin", walkin), 200);
  assert.equal(s.saved[0].startsAt.toISOString(), "2027-01-04T08:00:00.000Z");
  assert.equal(await run("block", { barberId: bid, date: "2027-01-04", from: "10:00", to: "11:00" }), 409);
  assert.equal(await run("block", { barberId: bid, date: "2027-01-04", from: "12:00", to: "13:00" }), 200);
  assert.equal(await run("reschedule", { id: uid, date: "2027-01-04", time: "12:30" }), 409);
  assert.equal(await run("reschedule", { id: uid, date: "2027-01-05", time: "09:00" }), 200);
  assert.equal(s.saved[0].endsAt.toISOString(), "2027-01-05T07:30:00.000Z");
  assert.equal(await run("status", { id: uid, status: "CANCELLED" }), 200);
  assert.equal(s.saved[0].status, "CANCELLED");
});

test("cross-site requests are refused even with a cookie", async () => {
  const s = await setup();
  const { cookie } = await s.login();
  const response = await s.post("status", { id: uid, status: "CANCELLED" }, { cookie, origin: "https://evil.test" });
  assert.equal(response.status, 403);
});
