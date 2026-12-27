import { z } from "zod";

const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((d) => {
    const t = Date.parse(`${d}T00:00:00Z`);
    return !Number.isNaN(t) && new Date(t).toISOString().startsWith(d);
  }, "Not a real date");

const name = z.string().trim().min(1).max(60);

export const availabilitySchema = z.object({
  serviceId: z.string().uuid(),
  barberId: z.string().uuid(),
  date,
});

export const bookingSchema = z.object({
  serviceId: z.string().uuid(),
  barberId: z.string().uuid(),
  startsAt: z.string().datetime(),
  firstName: name,
  lastName: name,
  phone: z.string().trim().regex(/^\+?[0-9 ()-]{6,20}$/, "Invalid phone number"),
  email: z.string().trim().toLowerCase().email().max(120),
  notes: z.string().trim().max(500).default(""),
});

export type BookingInput = z.infer<typeof bookingSchema>;
