import { describe, it, expect } from "vitest";
import { sql } from "@/lib/db";

describe("Phase 0 smoke: database connectivity", () => {
  it("connects to the dev database", async () => {
    const [row] = await sql`SELECT current_database() AS db, current_user AS usr`;
    expect(row.db).toBe("neighborhood_pros_dev");
  });

  it("has the RBAC seed roles", async () => {
    const roles = await sql`SELECT id FROM roles ORDER BY id`;
    expect(roles.map((r) => r.id)).toEqual([
      "ADMIN","CO_FOUNDER","CUSTOMER_SERVICE","FINANCE_MANAGER",
      "MEMBER","OPERATIONS_MANAGER","OWNER","TEAM_LEADER",
    ]);
  });

  it("rejects a bad query rather than pretending success", async () => {
    await expect(sql`SELECT * FROM nonexistent_table_xyz`).rejects.toThrow();
  });
});
