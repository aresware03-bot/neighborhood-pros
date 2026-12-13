import postgres from "postgres";

/**
 * Opens a connection AS THE APPLICATION ROLE (np_app) with the request context
 * set via session-scoped GUCs. The client NEVER supplies these values; server
 * code sets them after verifying the session. All queries run under RLS.
 */
export function appSql(
  accountType: "founder" | "member" | "anonymous",
  accountId?: string,
  roleId?: string,
): postgres.Sql {
  const url = process.env.DATABASE_URL_APP;
  if (!url) throw new Error("DATABASE_URL_APP is required (application role)");
  return postgres(url, {
    prepare: false,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- postgres.js v4 runtime accepts an array of type defs; the bundled .d.ts lags
    types: [{ to: 1082, from: 1082, serialize: (x: string) => x, parse: (x: string) => x }] as any,
    connection: {
      "app.account_type": accountType,
      "app.account_id": accountId ?? "",
      "app.role_id": roleId ?? "",
    },
  } as postgres.Options);
}
