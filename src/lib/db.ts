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
    // Return DATE columns (OID 1082) as 'YYYY-MM-DD' strings, not Date
    // objects — raw Dates crash React SSR when rendered as children.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- postgres.js v4 runtime accepts an array of type defs; the bundled .d.ts lags
    types: [{ to: 1082, from: 1082, serialize: (x: string) => x, parse: (x: string) => x }] as any,
  });

if (process.env.NODE_ENV !== "production") globalThis.__npSql = sql;
