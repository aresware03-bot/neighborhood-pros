import { hash, verify } from "@node-rs/argon2";

/**
 * Argon2id password hashing. OWASP-recommended parameters:
 * 19 MiB memory, 2 iterations, 1 parallelism.
 * Hashes are self-describing (stored with their parameters).
 */
const ARGON2_OPTS = {
  algorithm: 2, // Algorithm.Argon2id (ambient enum not usable with isolatedModules)
  memorySize: 19456, // KiB
  iterations: 2,
  parallelism: 1,
} as const;

export async function hashPassword(plain: string): Promise<string> {
  if (plain.length < 8) {
    throw new Error("Password too short");
  }
  return hash(plain, ARGON2_OPTS);
}

export async function verifyPassword(
  storedHash: string,
  plain: string,
): Promise<boolean> {
  try {
    return await verify(storedHash, plain, ARGON2_OPTS);
  } catch {
    return false; // malformed hash / verification failure — never throw to caller
  }
}

export function isArgon2idHash(h: string): boolean {
  return h.startsWith("$argon2id$");
}
