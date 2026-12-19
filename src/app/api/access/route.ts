import { NextRequest, NextResponse } from "next/server";
import { COOKIE, MAX_AGE, gateConfig, issueToken, passwordMatches } from "@/lib/access";

// Best-effort brute-force brake (per server instance; not shared across serverless instances).
const fails = new Map<string, { n: number; until: number }>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_FAILS = 5;

export async function POST(req: NextRequest) {
  const { configured, password, secret } = gateConfig();
  if (!configured) return new NextResponse("Accès non configuré", { status: 503 });

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  const rec = fails.get(ip);
  if (rec && rec.until > Date.now() && rec.n >= MAX_FAILS) {
    return new NextResponse("Trop d'essais, réessayez dans quelques minutes.", { status: 429 });
  }

  const form = await req.formData();
  const given = String(form.get("password") ?? "");
  const nextRaw = String(form.get("next") ?? "/");
  // only same-site relative paths (no open redirect)
  const next = nextRaw.startsWith("/") && !nextRaw.startsWith("//") ? nextRaw : "/";

  if (!(await passwordMatches(secret!, given, password!))) {
    const n = (rec && rec.until > Date.now() ? rec.n : 0) + 1;
    fails.set(ip, { n, until: Date.now() + WINDOW_MS });
    return NextResponse.redirect(new URL(`/access?e=1&next=${encodeURIComponent(next)}`, req.url), 303);
  }

  fails.delete(ip);
  const res = NextResponse.redirect(new URL(next, req.url), 303);
  res.cookies.set(COOKIE, await issueToken(secret!), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
  return res;
}
