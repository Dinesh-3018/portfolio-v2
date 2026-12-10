import { revalidatePath } from "next/cache";
import type { NextRequest } from "next/server";
import { failure, refuse } from "@/server/pitchAuth";
import { parsePitchFields } from "@/server/pitchInput";
import { deletePitch, getPitch, savePitch } from "@/server/pitchStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Edit a pitch. The link stays the same; the deck page refreshes on its next visit. */
export async function PUT(request: NextRequest, ctx: RouteContext<"/api/pitch-studio/pitches/[slug]">) {
  const refused = refuse(request);
  if (refused) return refused;

  try {
    const { slug } = await ctx.params;
    const existing = await getPitch(slug);
    if (!existing) return Response.json({ error: "That pitch no longer exists." }, { status: 404 });

    const fields = parsePitchFields(await request.json().catch(() => null));
    if (typeof fields === "string") return Response.json({ error: fields }, { status: 400 });

    // The email animation shows the company name or logo: a change makes it stale
    // (the email falls back to the generic one until the studio makes a new one).
    const sceneStillValid = existing.company === fields.company && existing.logo === fields.logo;
    const pitch = {
      ...existing,
      ...fields,
      hasScene: existing.hasScene && sceneStillValid,
      updatedAt: new Date().toISOString(),
    };
    await savePitch(pitch);
    revalidatePath(`/pitch/${slug}`);
    return Response.json(pitch);
  } catch (error) {
    return failure(error);
  }
}

/** Delete a pitch: its link starts answering "page not found". */
export async function DELETE(request: NextRequest, ctx: RouteContext<"/api/pitch-studio/pitches/[slug]">) {
  const refused = refuse(request);
  if (refused) return refused;

  try {
    const { slug } = await ctx.params;
    await deletePitch(slug);
    revalidatePath(`/pitch/${slug}`);
    revalidatePath(`/pitch/${slug}/scene.gif`);
    return Response.json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}
