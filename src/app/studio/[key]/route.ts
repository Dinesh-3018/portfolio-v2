import { readFile } from "node:fs/promises";
import path from "node:path";
import { keyMatches } from "@/server/pitchAuth";

/*
 * The pitch studio: create and edit pitch decks, and copy their emails.
 *
 * Lives at dineshg.xyz/studio/<PITCH_STUDIO_KEY>. The key is a secret kept in
 * Vercel's environment variables (never in this public repo), so the address
 * can't be guessed; any other key gets a 404. The page then asks for
 * PITCH_STUDIO_PASSWORD before its API will answer (see src/server/pitchAuth.ts).
 *
 * Served as a standalone page on purpose: no site header, no analytics, so the
 * secret address is never sent anywhere.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: RouteContext<"/studio/[key]">) {
  const { key } = await ctx.params;
  if (!keyMatches(key)) return new Response("Not found", { status: 404 });

  const html = await readFile(path.join(process.cwd(), "src/pitch/studio.html"), "utf8");
  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}
