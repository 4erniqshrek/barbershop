import { z } from "zod";
import { SlotTakenError } from "../booking/repository";
import { newReference } from "../booking/service";
import { localDate, localToUtc } from "../booking/time";
import { clientKey, fail, isCrossOrigin, json, rateLimiter } from "../http";
import { createSession, readSession, SESSION_HOURS, verifyPassword } from "./auth";
import type { AdminRepository } from "./repository";

const COOKIE = "admin_session";
const DAY = 86_400_000;

const id = z.string().uuid();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((d) => {
  const t = Date.parse(`${d}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().startsWith(d);
});
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

const schemas = {
  login: z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(200) }),
  logout: z.object({}),
  walkin: z.object({
    serviceId: id, barberId: id, date, time,
    firstName: z.string().trim().min(1).max(60),
    phone: z.string().trim().max(20).default(""),
  }),
  status: z.object({ id, status: z.enum(["CONFIRMED", "COMPLETED", "CANCELLED", "NO_SHOW"]) }),
  reschedule: z.object({ id, date, time }),
  block: z.object({ barberId: id, date, from: time, to: time }),
  dayoff: z.object({ barberId: id, from: date, to: date }),
  unblock: z.object({ type: z.enum(["block", "dayoff"]), id }),
  service: z.object({
    id: id.optional(),
    name: z.string().trim().min(1).max(60),
    nameBg: z.string().trim().max(60),
    durationMin: z.number().int().min(5).max(480),
    priceCents: z.number().int().min(0).max(1_000_000),
    active: z.boolean(),
  }),
};

class Rejected extends Error {
  constructor(public status: number, public code: string) {
    super(code);
  }
}

export function adminHandlers(repo: AdminRepository, secret: () => string, clock: () => Date = () => new Date()) {
  const loginByAddress = rateLimiter(5, 15 * 60_000);
  const loginByEmail = rateLimiter(10, 15 * 60_000);

  const key = () => {
    const value = secret();
    if (value.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters");
    return value;
  };

  const cookie = (value: string, maxAge: number) =>
    `${COOKIE}=${value}; Path=/api/admin; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;

  async function signedIn(request: Request) {
    const token = request.headers.get("cookie")?.match(new RegExp(`(?:^|; )${COOKIE}=([^;]+)`))?.[1];
    return token ? readSession(token, (user) => repo.passwordHash(user), key(), clock()) : null;
  }

  async function toUtc(day: string, value: string): Promise<Date> {
    const [h, m] = value.split(":").map(Number);
    const instant = localToUtc(day, h * 60 + m, await repo.timeZone());
    if (!instant) throw new Rejected(400, "INVALID_INPUT");
    return instant;
  }

  const busyWith = async (barberId: string, from: Date, to: Date) =>
    (await repo.appointments(from, to)).filter(
      (a) => a.barberId === barberId && a.status !== "CANCELLED" && a.status !== "NO_SHOW",
    );

  async function ensureNotBlocked(barberId: string, from: Date, to: Date) {
    const blocked = (await repo.blocks(from, to)).some((b) => b.barberId === barberId);
    if (blocked) throw new Rejected(409, "SLOT_UNAVAILABLE");
  }

  const actions: { [K in keyof typeof schemas]?: (input: z.infer<(typeof schemas)[K]>) => Promise<object | void> } = {
    async walkin(input) {
      const service = (await repo.services()).find((s) => s.id === input.serviceId);
      if (!service) throw new Rejected(404, "NOT_FOUND");
      const startsAt = await toUtc(input.date, input.time);
      const endsAt = new Date(startsAt.getTime() + service.durationMin * 60_000);
      await ensureNotBlocked(input.barberId, startsAt, endsAt);
      await repo.createAppointment({
        reference: newReference(),
        barberId: input.barberId,
        serviceId: service.id,
        startsAt,
        endsAt,
        priceCents: service.priceCents,
        notes: "",
        customer: { firstName: input.firstName, lastName: "", phone: input.phone, email: null },
      });
    },
    status: (input) => repo.setStatus(input.id, input.status),
    async reschedule(input) {
      const found = await repo.appointment(input.id);
      if (!found) throw new Rejected(404, "NOT_FOUND");
      const startsAt = await toUtc(input.date, input.time);
      const endsAt = new Date(startsAt.getTime() + (found.endsAt.getTime() - found.startsAt.getTime()));
      await ensureNotBlocked(found.barberId, startsAt, endsAt);
      await repo.move(found.id, startsAt, endsAt);
    },
    async block(input) {
      const from = await toUtc(input.date, input.from);
      const to = await toUtc(input.date, input.to);
      if (to <= from) throw new Rejected(400, "INVALID_INPUT");
      if ((await busyWith(input.barberId, from, to)).length) throw new Rejected(409, "HAS_APPOINTMENTS");
      await repo.addBlock(input.barberId, from, to);
    },
    async dayoff(input) {
      if (input.to < input.from) throw new Rejected(400, "INVALID_INPUT");
      await repo.addDayOff(input.barberId, new Date(`${input.from}T00:00:00Z`), new Date(`${input.to}T00:00:00Z`));
      // Existing bookings stay; tell the admin how many customers to call.
      const zone = await repo.timeZone();
      const around = await busyWith(
        input.barberId,
        new Date(Date.parse(input.from) - DAY),
        new Date(Date.parse(input.to) + 2 * DAY),
      );
      const affected = around.filter((a) => {
        const day = localDate(a.startsAt, zone);
        return day >= input.from && day <= input.to;
      });
      return { affected: affected.length };
    },
    unblock: (input) => repo.removeClosure(input.type, input.id),
    service: (input) => repo.saveService(input),
  };

  async function overview(request: Request) {
    const params = new URL(request.url).searchParams;
    const range = z.object({ from: date, to: date }).safeParse(Object.fromEntries(params));
    if (!range.success) return fail(400, "INVALID_INPUT", "Bad date range.");
    const { from, to } = range.data;
    const span = (Date.parse(to) - Date.parse(from)) / DAY;
    if (span < 0 || span > 92) return fail(400, "INVALID_INPUT", "Choose up to 3 months.");

    const zone = await repo.timeZone();
    const start = localToUtc(from, 0, zone)!;
    const end = localToUtc(new Date(Date.parse(to) + DAY).toISOString().slice(0, 10), 0, zone)!;
    const [appointments, services, barbers, blocks, daysOff] = await Promise.all([
      repo.appointments(start, end),
      repo.services(),
      repo.barbers(),
      repo.blocks(start, end),
      repo.daysOff(new Date(`${from}T00:00:00Z`)),
    ]);
    return json({ timeZone: zone, appointments, services, barbers, blocks, daysOff });
  }

  return async function handle(action: string, request: Request): Promise<Response> {
    try {
      if (request.method === "GET") {
        if (!(await signedIn(request))) return fail(401, "UNAUTHORIZED", "Please sign in.");
        return action === "overview" ? await overview(request) : fail(404, "NOT_FOUND", "Not found.");
      }

      if (isCrossOrigin(request)) return fail(403, "FORBIDDEN", "Cross-site request refused.");
      if (!request.headers.get("content-type")?.startsWith("application/json")) {
        return fail(415, "UNSUPPORTED_TYPE", "Send JSON.");
      }
      if (action !== "login" && !(await signedIn(request))) return fail(401, "UNAUTHORIZED", "Please sign in.");
      if (!Object.hasOwn(schemas, action)) return fail(404, "NOT_FOUND", "Not found.");

      const name = action as keyof typeof schemas;
      const parsed = schemas[name].safeParse(await request.json().catch(() => null));
      if (!parsed.success) return fail(400, "INVALID_INPUT", "Check the form.");

      if (name === "logout") {
        const response = json({ ok: true });
        response.headers.set("Set-Cookie", cookie("", 0));
        return response;
      }
      if (name === "login") {
        const { email, password } = parsed.data as z.infer<typeof schemas.login>;
        if (!loginByAddress(clientKey(request)) || !loginByEmail(email)) {
          return fail(429, "RATE_LIMITED", "Too many attempts.");
        }
        const user = await repo.userByEmail(email);
        // Hash even for unknown emails so response time does not reveal accounts.
        const ok = await verifyPassword(password, user?.passwordHash ?? `${"00".repeat(16)}:${"00".repeat(64)}`);
        if (!user || !ok || !(await repo.passwordHash(user.id))) {
          return fail(401, "BAD_LOGIN", "Wrong email or password.");
        }
        const response = json({ ok: true });
        const token = createSession(user.id, user.passwordHash, key(), clock());
        response.headers.set("Set-Cookie", cookie(token, SESSION_HOURS * 3600));
        return response;
      }

      const result = await (actions[name] as (input: unknown) => Promise<object | void>)(parsed.data);
      return json({ ok: true, ...result });
    } catch (error) {
      if (error instanceof Rejected) return fail(error.status, error.code, error.code);
      if (error instanceof SlotTakenError) return fail(409, "SLOT_UNAVAILABLE", "That time is taken.");
      console.error(error);
      return fail(500, "SERVER_ERROR", "Something went wrong.");
    }
  };
}
