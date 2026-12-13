
      import postgres from "postgres";
      import { config } from "dotenv";
      config({ path: ".env.local" });
      process.env.DEMO_MODE = "false";
      const { login } = await import(process.cwd() + "/src/lib/auth/login.ts");
      const sql = postgres(process.env.DATABASE_URL, { prepare: false });
      const r = await login("founder", "owner@neighborhoodpros.test", "x".repeat(20), "prod-sim");
      console.log(JSON.stringify(r));
      await sql.end();
    