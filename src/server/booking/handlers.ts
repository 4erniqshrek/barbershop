/** REST handlers built on standard Request/Response, as Next.js route handlers use. */
import { clientKey, fail, isCrossOrigin, json, rateLimiter } from "../http";
import type { BookingRepository } from "./repository";
import { BookingError, createBooking, getAvailability } from "./service";
import { availabilitySchema, bookingSchema } from "./validation";

export function bookingHandlers(repo: BookingRepository, clock: () => Date = () => new Date()) {
  const readLimit = rateLimiter(120, 60_000);
  const writeLimit = rateLimiter(5, 10 * 60_000);

  async function guard(run: () => Promise<Response>): Promise<Response> {
    try {
      return await run();
    } catch (error) {
      if (error instanceof BookingError) return fail(error.status, error.code, error.message);
      console.error(error); // details stay in the server log
      return fail(500, "SERVER_ERROR", "Something went wrong. Please try again.");
    }
  }

  const tooMany = () => fail(429, "RATE_LIMITED", "Too many requests. Please wait and try again.");

  return {
    services: (request: Request) =>
      guard(async () => {
        if (!readLimit(clientKey(request))) return tooMany();
        const [services, settings] = await Promise.all([repo.services(), repo.settings()]);
        return json({ currency: settings.currency, services });
      }),

    barbers: (request: Request) =>
      guard(async () => {
        if (!readLimit(clientKey(request))) return tooMany();
        return json({ barbers: await repo.barbers() });
      }),

    availability: (request: Request) =>
      guard(async () => {
        if (!readLimit(clientKey(request))) return tooMany();
        const query = availabilitySchema.safeParse(
          Object.fromEntries(new URL(request.url).searchParams),
        );
        if (!query.success) return fail(400, "INVALID_INPUT", "Choose a service, barber and date.");
        return json(await getAvailability(repo, query.data, clock()));
      }),

    createBooking: (request: Request) =>
      guard(async () => {
        if (isCrossOrigin(request)) return fail(403, "FORBIDDEN", "Cross-site request refused.");
        if (!request.headers.get("content-type")?.startsWith("application/json")) {
          return fail(415, "UNSUPPORTED_TYPE", "Send JSON.");
        }
        if (!writeLimit(clientKey(request))) return tooMany();

        const text = await request.text();
        if (text.length > 5_000) return fail(413, "TOO_LARGE", "Request is too large.");
        let body: unknown;
        try {
          body = JSON.parse(text);
        } catch {
          return fail(400, "INVALID_INPUT", "Invalid JSON.");
        }
        const input = bookingSchema.safeParse(body);
        if (!input.success) {
          const fields = [...new Set(input.error.issues.map((i) => i.path.join(".")))];
          return fail(400, "INVALID_INPUT", `Please check: ${fields.join(", ")}`);
        }
        return json(await createBooking(repo, input.data, clock()), 201);
      }),
  };
}
