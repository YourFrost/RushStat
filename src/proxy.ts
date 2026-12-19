import { NextRequest, NextResponse } from "next/server";
import { COOKIE, gateConfig, verifyToken } from "@/lib/access";

/**
 * Private-circle gate: every page needs a valid signed cookie, obtained by entering
 * the shared password on /access. Fails CLOSED in production if not configured.
 */
export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const { configured, secret } = gateConfig();

  if (!configured) {
    if (process.env.NODE_ENV === "production") {
      return new NextResponse("Accès non configuré (ACCESS_PASSWORD / ACCESS_SECRET).", { status: 503 });
    }
    return NextResponse.next(); // local dev without the gate
  }

  if (pathname === "/access" || pathname === "/api/access") return NextResponse.next();
  if (await verifyToken(secret!, req.cookies.get(COOKIE)?.value)) return NextResponse.next();

  const url = req.nextUrl.clone();
  url.pathname = "/access";
  url.search = `?next=${encodeURIComponent(pathname + req.nextUrl.search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|svg|ico|webp)$).*)"],
};
