import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";

/**
 * Access control for the pitch studio (create / edit pitch decks).
 *
 * Configured ONLY through environment variables (set them in Vercel → Project
 * → Settings → Environment Variables, and in .env.local for local dev). The
 * repo is public, so none of these values may ever be committed:
 *
 *   PITCH_STUDIO_KEY       the secret part of the studio's address:
 *                          dineshg.xyz/studio/<PITCH_STUDIO_KEY>   (16+ chars, letters/digits/-/_)
 *   PITCH_STUDIO_PASSWORD  asked for in the password box                (8+ chars)
 *   PITCH_STUDIO_SECRET    signs the login cookie                      (32+ chars)
 *
 * If any is missing or too short, the studio and its API answer 404.
 * Changing the password signs out every existing session.
 */

const KEY = process.env.PITCH_STUDIO_KEY ?? "";
const PASSWORD = process.env.PITCH_STUDIO_PASSWORD ?? "";
const SECRET = process.env.PITCH_STUDIO_SECRET ?? "";

export const STUDIO_COOKIE = "pitch_studio";
export const SESSION_SECONDS = 7 * 24 * 60 * 60;

export function studioEnabled(): boolean {
  return KEY.length >= 16 && PASSWORD.length >= 8 && SECRET.length >= 32;
}

/** Constant-time string comparison (hashing first equalises the lengths). */
function same(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export function keyMatches(key: string): boolean {
  return studioEnabled() && same(key, KEY);
}

export function passwordMatches(password: string): boolean {
  return studioEnabled() && same(password, PASSWORD);
}

function sign(body: string): string {
  const passwordTag = createHash("sha256").update(PASSWORD).digest("hex");
  return createHmac("sha256", SECRET).update(`pitch-studio:${body}:${passwordTag}`).digest("base64url");
}

/** Cookie value: "<expiry ms>.<signature>". */
export function makeSession(now = Date.now()): string {
  const body = String(now + SESSION_SECONDS * 1000);
  return `${body}.${sign(body)}`;
}

export function sessionValid(token: string | undefined): boolean {
  if (!studioEnabled() || !token) return false;
  const [body, sig] = token.split(".");
  if (!body || !sig || !same(sig, sign(body))) return false;
  const expires = Number(body);
  return Number.isFinite(expires) && expires > Date.now();
}

/** Cookie options. HTTPS-only everywhere except a local http://localhost test run. */
export function sessionCookie(request: NextRequest, maxAge = SESSION_SECONDS) {
  const host = request.nextUrl.hostname;
  return {
    httpOnly: true,
    secure: !(host === "localhost" || host === "127.0.0.1"),
    sameSite: "strict" as const,
    path: "/api/pitch-studio", // only the studio's API ever sees it
    maxAge,
  };
}

/** Rate-limit key from platform-set client-IP headers only (same rule as the guestbook). */
export function clientIp(request: NextRequest): string {
  return (
    request.headers.get("x-real-ip")?.trim() ||
    request.headers.get("cf-connecting-ip")?.trim() ||
    "unknown"
  );
}

export const notFound = () => new Response("Not found", { status: 404 });

/** A studio API failure the studio can show as a message (e.g. storage not connected). */
export function failure(error: unknown): Response {
  console.error("[pitch-studio]", error);
  const message = error instanceof Error ? error.message : "Something went wrong on the server.";
  return Response.json({ error: message }, { status: 500 });
}

/**
 * True when the request comes from a page on this same site. Browsers send
 * Sec-Fetch-Site, which pages can't fake (and which Firefox keeps even when it
 * sends "Origin: null"); other clients fall back to the Origin header.
 */
export function sameOrigin(request: NextRequest): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site) return site === "same-origin";
  try {
    return new URL(request.headers.get("origin") ?? "").host === request.nextUrl.host;
  } catch {
    return false; // missing or "null" origin
  }
}

/**
 * Guard for every studio API call. Returns a Response to send back when the
 * request must be refused, or null when it may proceed.
 *  - studio not configured → 404 (don't reveal that it exists)
 *  - writes from another site → 403 (Origin must match; the cookie is also SameSite=Strict)
 *  - no valid login cookie → 401
 */
export function refuse(request: NextRequest): Response | null {
  if (!studioEnabled()) return notFound();
  if (request.method !== "GET" && !sameOrigin(request)) {
    return new Response("Forbidden", { status: 403 });
  }
  if (!sessionValid(request.cookies.get(STUDIO_COOKIE)?.value)) {
    return Response.json({ error: "Locked. Enter the password again." }, { status: 401 });
  }
  return null;
}
