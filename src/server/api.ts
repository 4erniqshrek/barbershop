import { PrismaClient } from "@prisma/client";
import { bookingHandlers } from "./booking/handlers";
import { prismaRepository } from "./booking/prismaRepository";

// Reused across hot reloads so development does not exhaust connections.
const store = globalThis as { prisma?: PrismaClient };
export const db = (store.prisma ??= new PrismaClient());

export const repo = prismaRepository(db);
export const api = bookingHandlers(repo);
