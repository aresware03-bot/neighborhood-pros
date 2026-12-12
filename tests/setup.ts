import { config } from "dotenv";
config({ path: ".env.local" });

// Demo founder password for seed script (dev only)
process.env.DEMO_SEED_PASSWORD ??= "demo-only-" + "x".repeat(16);
