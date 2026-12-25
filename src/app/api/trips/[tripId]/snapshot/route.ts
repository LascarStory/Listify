import { hasIdentity, resolveActor } from "@/server/actor";
import { rejection, signedOut } from "@/server/http";
import { loadSnapshot, tripExists } from "@/server/snapshot";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/trips/[tripId]/snapshot">,
) {
  const { tripId } = await params;
  const actor = await resolveActor(tripId);
  // "Deleted", "signed out" and "you were removed" look different to the member, so tell
  // them apart. Trip ids are random, so this reveals nothing a visitor could guess.
  if (!actor) {
    if (!(await tripExists(tripId))) return rejection("not_found");
    return (await hasIdentity(tripId)) ? rejection("forbidden") : signedOut();
  }

  const snapshot = await loadSnapshot(tripId, actor);
  if (!snapshot) return rejection("not_found");
  return Response.json(snapshot, { headers: { "Cache-Control": "no-store" } });
}
