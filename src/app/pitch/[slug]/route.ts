import { readFile } from "node:fs/promises";
import path from "node:path";
import { PITCH } from "@/data/pitch";

// One static page per company in src/data/pitch.ts, built at deploy time:
// served from the CDN like any file, so there's no function to cold-start.
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(PITCH).map((slug) => ({ slug }));
}

// The deck is a self-contained HTML file built by the pitch kit
// (`node build-standalone.js --hosted --out <this repo>/src/pitch/deck.html`).
// Each company's details go into its <script id="pitch-config"> block.
const CONFIG_BLOCK = /(<script id="pitch-config" type="application\/json">)[\s\S]*?(<\/script>)/;

export async function GET(_req: Request, ctx: RouteContext<"/pitch/[slug]">) {
  const { slug } = await ctx.params;
  const entry = PITCH[slug];
  if (!entry) return new Response("Not found", { status: 404 });

  const template = await readFile(path.join(process.cwd(), "src/pitch/deck.html"), "utf8");
  const config = {
    company: entry.company,
    person: entry.hello ?? entry.company,
    role: entry.role ?? "",
    logo: entry.logo ?? "",
    years: entry.years ? String(entry.years) : "",
    hosted: true,
  };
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
