// Creates an admin, or resets the password of an existing one.
// Usage: ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='long password' npm run admin:create
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/server/admin/auth";

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? "";
  if (!email || password.length < 12) {
    throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD (at least 12 characters).");
  }
  const db = new PrismaClient();
  const passwordHash = await hashPassword(password);
  await db.user.upsert({
    where: { email },
    create: { email, passwordHash, role: "ADMIN" },
    update: { passwordHash, role: "ADMIN" },
  });
  await db.$disconnect();
  console.log(`Admin ready: ${email}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
