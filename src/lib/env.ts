import { z } from "zod";

/**
 * Server-side environment schema. Import only from server code.
 * Validates at first use; fail fast on misconfiguration.
 */
const schema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  SESSION_SECRET: z
    .string()
    .min(32, "SESSION_SECRET must be at least 32 chars (openssl rand -hex 32)"),
  DEMO_MODE: z
    .enum(["true", "false"])
    .default("false"),
  EMAIL_API_KEY: z.string().optional(),
  SMS_API_KEY: z.string().optional(),
  PAYMENT_PROVIDER_KEY: z.string().optional(),
});

const parsed = schema.safeParse({
  DATABASE_URL: process.env.DATABASE_URL,
  SESSION_SECRET: process.env.SESSION_SECRET,
  DEMO_MODE: process.env.DEMO_MODE,
  EMAIL_API_KEY: process.env.EMAIL_API_KEY,
  SMS_API_KEY: process.env.SMS_API_KEY,
  PAYMENT_PROVIDER_KEY: process.env.PAYMENT_PROVIDER_KEY,
});

if (!parsed.success) {
  const issues = parsed.error.issues.map((i) => i.message).join("; ");
  throw new Error(`Invalid environment configuration: ${issues}`);
}

export const env = parsed.data;

/** Provider capability flags — used to render safe disabled states. */
export const providers = {
  emailConfigured: Boolean(env.EMAIL_API_KEY),
  smsConfigured: Boolean(env.SMS_API_KEY),
  paymentsConfigured: Boolean(env.PAYMENT_PROVIDER_KEY),
  /** Demo data (incl. the labelled demo OWNER account) is only usable when true. */
  demoMode: env.DEMO_MODE === "true",
};
