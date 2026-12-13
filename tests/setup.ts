import { config } from "dotenv";
config({ path: ".env.local" });

// Demo founder password for seed script (dev only)
process.env.DEMO_SEED_PASSWORD ??= "demo-only-" + "x".repeat(16);

// Provide a request scope for next/headers in unit tests
import { vi } from "vitest";
let __testIp = `ip-default-${Math.random().toString(36).slice(2,8)}`;
export function setTestIp(ip: string) { __testIp = ip; }
export const __cookieStore: Record<string, string> = {};
vi.mock("next/headers", () => ({
  headers: async () => new Map([["x-forwarded-for", __testIp]]),
  cookies: async () => ({
    get: (name: string) => (name in __cookieStore ? { name, value: __cookieStore[name] } : undefined),
    set: (name: string, _v?: unknown) => { __cookieStore[name] = String(_v ?? ""); },
  }),
}));
vi.mock("next/cache", () => ({
  revalidatePath: () => {},
  revalidateTag: () => {},
}));
