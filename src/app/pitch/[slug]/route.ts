import { readFile } from "node:fs/promises";
import path from "node:path";
import { getPitch } from "@/server/pitchStore";

/*
 * The one-minute pitch deck, personalised per company: dineshg.xyz/pitch/<slug>.
 *
 * Pitches are created in the password-protected studio and stored in KV (not in
 * this public repo). Each page is rendered once and then served from the cache
 * like a static file, so readers never wait on a cold start; the studio calls
 * revalidatePath() after an edit so the next visit picks up the change.
 * Slugs carry a random suffix, so links can't be guessed. Unknown slugs → 404.
 */
export const dynamic = "force-static";
export const dynamicParams = true;

/** "hello" is the generic deck (no company). Everything else renders on first visit. */
export function generateStaticParams() {
  return [{ slug: "hello" }];
}

// Built by the pitch kit: `node build-standalone.js --hosted --out <this repo>/src/pitch/deck.html`
// (shipped with this route via outputFileTracingIncludes in next.config.ts).
const CONFIG_BLOCK = /(<script id="pitch-config" type="application\/json">)[\s\S]*?(<\/script>)/;

function notFound() {
  return new Response("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
}

export async function GET(_req: Request, ctx: RouteContext<"/pitch/[slug]">) {
  const { slug } = await ctx.params;

  let config: Record<string, string | boolean>;
  if (slug === "hello") {
    config = { company: "", person: "", role: "", jobUrl: "", logo: "", years: "", hosted: true };
  } else {
    if (!/^[a-z0-9-]{3,48}$/.test(slug)) return notFound();
    const pitch = await getPitch(slug);
    if (!pitch) return notFound();
    config = {
      company: pitch.company,
      person: pitch.hello || pitch.company,
      role: pitch.role,
      jobUrl: pitch.jobUrl ?? "",
      logo: pitch.logo,
      years: pitch.years ? String(pitch.years) : "",
      hosted: true,
    };
  }

  const template = await readFile(path.join(process.cwd(), "src/pitch/deck.html"), "utf8");
  // Escape "<" so a value can never close the script tag early.
  const json = JSON.stringify(config).replace(/</g, "\\u003c");
  const html = template.replace(CONFIG_BLOCK, (_m, open: string, close: string) => open + json + close);

  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}
