import { adminHandlers } from "./admin/handlers";
import { prismaAdminRepository } from "./admin/prismaRepository";
import { db } from "./api";

export const admin = adminHandlers(prismaAdminRepository(db), () => process.env.SESSION_SECRET ?? "");
