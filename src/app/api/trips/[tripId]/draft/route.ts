import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

import { hasIdentity, resolveActor } from "@/server/actor";
import { draftChecklist } from "@/server/ai-draft";
import { isSameOrigin, readJson, rejection, signedOut } from "@/server/http";
import { allow } from "@/server/rate-limit";
import { loadSnapshot } from "@/server/snapshot";
import { LIMITS } from "@/trip/commands";

const bodySchema = z.object({ prompt: z.string().trim().min(1).max(LIMITS.draftPrompt) });

/** Suggests checklist items for a description. Saves nothing. */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/trips/[tripId]/draft">,
) {
  if (!isSameOrigin(request)) return rejection("forbidden");

  const { tripId } = await params;
  const actor = await resolveActor(tripId);
  if (!actor) return (await hasIdentity(tripId)) ? rejection("forbidden") : signedOut();

  const body = bodySchema.safeParse(await readJson(request));
  if (!body.success) return rejection("invalid");

  const snapshot = await loadSnapshot(tripId, actor);
  if (!snapshot?.features.aiDraft) return rejection("not_found");
  // Each call costs money, so the allowance is per trip as well as per member.
  if (!allow("draft", actor.memberId) || !allow("draft", `trip:${tripId}`)) {
    return rejection("rate_limited");
  }

  try {
    const memberCount = snapshot.members.filter((member) => !member.removed).length;
    const items = await draftChecklist(body.data.prompt, snapshot.trip, memberCount);
    return items ? Response.json({ items }) : Response.json({ error: "no_draft" }, { status: 502 });
  } catch (error) {
    if (error instanceof Anthropic.APIError) {
      console.error("AI draft failed", error.status, error.name);
      return Response.json({ error: "no_draft" }, { status: 502 });
    }
    throw error;
  }
}
