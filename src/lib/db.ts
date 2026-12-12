import postgres from "postgres";

declare global {
  // eslint-disable-next-line no-var
  var __npSql: postgres.Sql | undefined;
}

/**
 * Central database connection. Uses DATABASE_URL.
 * In dev, a single pooled connection is cached across hot reloads.
 */
export const sql: postgres.Sql =
  globalThis.__npSql ??
  postgres(process.env.DATABASE_URL ?? "", {
    max: 10,
    idle_timeout: 20,
    connect_timeout: 10,
    // Always parameterized by default (postgres.js escapes values),
    // guarding against SQL injection.
    prepare: true,
  });

if (process.env.NODE_ENV !== "production") globalThis.__npSql = sql;
