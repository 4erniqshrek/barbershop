import { createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

export const SESSION_HOURS = 12;

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(password, salt, 64, (error, key) => (error ? reject(error) : resolve(key))),
  );
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${(await derive(password, salt)).toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = await derive(password, Buffer.from(salt, "hex"));
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

const sign = (data: string, secret: string) => createHmac("sha256", secret).update(data).digest("base64url");

/** The signature covers the password hash, so changing the password ends old sessions. */
export function createSession(userId: string, passwordHash: string, secret: string, now: Date): string {
  const expires = now.getTime() + SESSION_HOURS * 3_600_000;
  return `${userId}.${expires}.${sign(`${userId}.${expires}.${passwordHash}`, secret)}`;
}

export async function readSession(
  token: string,
  findHash: (userId: string) => Promise<string | null>,
  secret: string,
  now: Date,
): Promise<string | null> {
  const [userId, expires, signature] = token.split(".");
  if (!signature || !(Number(expires) > now.getTime())) return null;
  const hash = await findHash(userId);
  if (!hash) return null;
  const expected = Buffer.from(sign(`${userId}.${expires}.${hash}`, secret));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given) ? userId : null;
}
