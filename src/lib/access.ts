/** Shared-password gate helpers. Runs in proxy + route handlers (Web Crypto only). */
export const COOKIE = "rush_access";
export const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

const enc = new TextEncoder();

async function hmac(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export function gateConfig() {
  const password = process.env.ACCESS_PASSWORD;
  const secret = process.env.ACCESS_SECRET;
  return { password, secret, configured: Boolean(password && secret && secret.length >= 16) };
}

export async function issueToken(secret: string): Promise<string> {
  const exp = String(Math.floor(Date.now() / 1000) + MAX_AGE);
  return `${exp}.${await hmac(secret, exp)}`;
}

export async function verifyToken(secret: string, token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const [exp, sig] = token.split(".");
  if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
  return safeEqual(sig, await hmac(secret, exp));
}

/** Constant-time password check (compares HMACs so lengths never leak). */
export async function passwordMatches(secret: string, given: string, expected: string): Promise<boolean> {
  return safeEqual(await hmac(secret, "pw:" + given), await hmac(secret, "pw:" + expected));
}
