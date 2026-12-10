import { NextResponse, type NextRequest } from "next/server";
import {
  clientIp,
  keyMatches,
  makeSession,
  notFound,
  passwordMatches,
  sameOrigin,
  sessionCookie,
  STUDIO_COOKIE,
  studioEnabled,
} from "@/server/pitchAuth";
import { countLogin, LOGIN_LIMIT, resetLogins } from "@/server/pitchStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Unlock the studio: { key, password } → a signed, HttpOnly session cookie. */
export async function POST(request: NextRequest) {
  if (!studioEnabled()) return notFound();
  if (!sameOrigin(request)) return new Response("Forbidden", { status: 403 });

  const body = (await request.json().catch(() => null)) as { key?: unknown; password?: unknown } | null;
  const key = typeof body?.key === "string" ? body.key : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!keyMatches(key)) return notFound();

  const ip = clientIp(request);
  const attempts = await countLogin(ip);
  if (attempts > LOGIN_LIMIT) {
    return NextResponse.json({ error: "Too many tries. Wait 15 minutes, then try again." }, { status: 429 });
  }
  if (!passwordMatches(password)) {
    await new Promise((resolve) => setTimeout(resolve, 400));
    const left = LOGIN_LIMIT - attempts;
    return NextResponse.json(
      { error: left > 0 ? `Wrong password. ${left} ${left === 1 ? "try" : "tries"} left.` : "Wrong password. Locked for 15 minutes." },
      { status: 401 },
    );
  }

  await resetLogins(ip);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(STUDIO_COOKIE, makeSession(), sessionCookie(request));
  return response;
}

/** Lock the studio again. */
export async function DELETE(request: NextRequest) {
  if (!studioEnabled()) return notFound();
  if (!sameOrigin(request)) return new Response("Forbidden", { status: 403 });
  const response = NextResponse.json({ ok: true });
  response.cookies.set(STUDIO_COOKIE, "", sessionCookie(request, 0));
  return response;
}
