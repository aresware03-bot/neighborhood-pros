import { config } from "dotenv";
config({ path: ".env.local" });

// Demo founder password for seed script (dev only)
process.env.DEMO_SEED_PASSWORD ??= "demo-only-" + "x".repeat(16);

// Provide a request scope for next/headers in unit tests
import { vi } from "vitest";
let __testIp = `ip-default-${Math.random().toString(36).slice(2,8)}`;
export function setTestIp(ip: string) { __testIp = ip; }
vi.mock("next/headers", () => ({
  headers: async () => new Map([["x-forwarded-for", __testIp]]),
  cookies: async () => ({ get: () => undefined, set: () => {} }),
}));
