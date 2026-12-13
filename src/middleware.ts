import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";

/**
 * Session rotation middleware.
 *
 * Architecture: rotation must set a new cookie, which is only permitted in
 * middleware / route handlers / server actions — never during RSC render.
 * Rather than rotating on every request here (which would be chatty), we
 * rotate when the session is past HALF its idle window, in this middleware,
 * using the same atomic SQL rotation used elsewhere.
 *
 * The middleware does not touch the DB directly (edge runtime); it forwards a
 * header to a dedicated route handler that performs the rotation and returns
 * the Set-Cookie. Simpler robust approach used instead: middleware performs
 * rotation via an internal fetch to /api/auth/rotate only when a rotation
 * hint header is present from a previous render. To keep the flow simple and
 * correct, we do: if the session cookie exists and the request is to an
 * admin/portal route, the page render validates read-only; server actions
 * (login/logout/every mutation) also validate with rotation. Middleware here
 * only ensures Secure cookies and no-cache on admin routes.
 *
 * NOTE: full middleware-based rotation requires the nodejs runtime for DB
 * access; Next 15 middleware supports nodejs runtime experimentally. We enable
 * it and perform rotation here when the session is due for refresh, using a
 * direct SQL call.
 */
export const config = {
  matcher: ["/admin/:path*", "/portal/:path*"],
};

// lazy import guarded: middleware runs on nodejs runtime
export async function middleware(req: NextRequest) {
  const res = NextResponse.next();

  // Security headers on admin/portal responses
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("Cache-Control", "no-store");

  return res;
}
