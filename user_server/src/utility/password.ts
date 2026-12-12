import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "crypto";
import { promisify } from "util";

// Email + password login: passwords are stored as "scrypt$<salt hex>$<hash hex>".
// Uses Node's built-in scrypt, so no extra dependency is needed.
const scrypt = promisify(scryptCb) as (
  password: string,
  salt: Buffer,
  keylen: number
) => Promise<Buffer>;

const KEY_LEN = 64;

export const hashPassword = async (password: string): Promise<string> => {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, KEY_LEN);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
};

export const verifyPassword = async (
  password: string,
  stored?: string
): Promise<boolean> => {
  if (!stored || typeof stored !== "string") return false;
  const [scheme, saltHex, hashHex] = stored.split("$");
  if (scheme !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = await scrypt(password, Buffer.from(saltHex, "hex"), expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
};

export const normalizeEmail = (email: string): string =>
  (email || "").trim().toLowerCase();

// Case-insensitive exact match, so existing Google/Apple users saved with mixed case are found.
export const emailQuery = (email: string) => ({
  email: {
    $regex: `^${normalizeEmail(email).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
    $options: "i",
  },
});
