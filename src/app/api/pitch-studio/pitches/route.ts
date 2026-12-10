import { revalidatePath } from "next/cache";
import type { NextRequest } from "next/server";
import { failure, refuse } from "@/server/pitchAuth";
import { parsePitchFields } from "@/server/pitchInput";
import { listPitches, newSlug, savePitch, type Pitch } from "@/server/pitchStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const refused = refuse(request);
  if (refused) return refused;

  try {
    return Response.json(await listPitches(), { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return failure(error);
  }
}

/** Create a pitch. Its slug (and so its link) is random. */
export async function POST(request: NextRequest) {
  const refused = refuse(request);
  if (refused) return refused;

  try {
    const fields = parsePitchFields(await request.json().catch(() => null));
    if (typeof fields === "string") return Response.json({ error: fields }, { status: 400 });

    const now = new Date().toISOString();
    const pitch: Pitch = {
      slug: await newSlug(fields.company),
      ...fields,
      hasScene: false,
      createdAt: now,
      updatedAt: now,
    };
    await savePitch(pitch);
    revalidatePath(`/pitch/${pitch.slug}`);
    return Response.json(pitch, { status: 201 });
  } catch (error) {
    return failure(error);
  }
}
