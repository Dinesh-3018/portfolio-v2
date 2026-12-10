import { getScene } from "@/server/pitchStore";

/*
 * The email's animated header for one pitch (the temple with their logo),
 * made in the studio and stored in KV. Cached like a static file after the
 * first request; the studio revalidates it when a new one is saved.
 */
export const dynamic = "force-static";
export const dynamicParams = true;

export function generateStaticParams() {
  return [];
}

export async function GET(_req: Request, ctx: RouteContext<"/pitch/[slug]/scene.gif">) {
  const { slug } = await ctx.params;
  const gif = /^[a-z0-9-]{3,48}$/.test(slug) ? await getScene(slug) : null;
  if (!gif) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(gif, "base64"), {
    headers: { "content-type": "image/gif", "x-robots-tag": "noindex" },
  });
}
