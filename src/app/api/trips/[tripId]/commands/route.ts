import { hasIdentity, resolveActor } from "@/server/actor";
import { execute, Rejected } from "@/server/execute";
import { isSameOrigin, readJson, rejection, signedOut } from "@/server/http";
import { allow } from "@/server/rate-limit";
import { envelopeSchema } from "@/trip/commands";

export async function POST(
  request: Request,
  { params }: RouteContext<"/api/trips/[tripId]/commands">,
) {
  if (!isSameOrigin(request)) return rejection("forbidden");

  const { tripId } = await params;
  const actor = await resolveActor(tripId);
  if (!actor) return (await hasIdentity(tripId)) ? rejection("forbidden") : signedOut();
  if (!allow("command", actor.memberId)) return rejection("rate_limited");

  const envelope = envelopeSchema.safeParse(await readJson(request));
  if (!envelope.success) return rejection("invalid");

  try {
    return Response.json(await execute(tripId, actor, envelope.data));
  } catch (error) {
    if (error instanceof Rejected) return rejection(error.reason);
    throw error;
  }
}
