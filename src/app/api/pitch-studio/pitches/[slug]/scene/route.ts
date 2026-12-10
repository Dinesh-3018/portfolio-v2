import { revalidatePath } from "next/cache";
import type { NextRequest } from "next/server";
import { failure, refuse } from "@/server/pitchAuth";
import { parseSceneGif } from "@/server/pitchInput";
import { getPitch, savePitch, saveScene } from "@/server/pitchStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Store the email's header animation for a pitch (made in the browser by
 * /pitch/tools/scene.html). Served at /pitch/<slug>/scene.gif.
 */
export async function PUT(request: NextRequest, ctx: RouteContext<"/api/pitch-studio/pitches/[slug]/scene">) {
  const refused = refuse(request);
  if (refused) return refused;

  try {
    const { slug } = await ctx.params;
    const pitch = await getPitch(slug);
    if (!pitch) return Response.json({ error: "That pitch no longer exists." }, { status: 404 });

    const gif = parseSceneGif(await request.json().catch(() => null));
    if (!gif) return Response.json({ error: "That doesn't look like a GIF under 650 KB." }, { status: 400 });

    await saveScene(slug, gif);
    const updated = { ...pitch, hasScene: true, updatedAt: new Date().toISOString() };
    await savePitch(updated);
    revalidatePath(`/pitch/${slug}/scene.gif`);
    return Response.json(updated);
  } catch (error) {
    return failure(error);
  }
}
