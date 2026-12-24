import { resolveActor } from "@/server/actor";
import { rejection } from "@/server/http";
import { loadSnapshot, tripExists } from "@/server/snapshot";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/trips/[tripId]/snapshot">,
) {
  const { tripId } = await params;
  const actor = await resolveActor(tripId);
  // "Deleted" and "you were removed" look different to the member, so tell them apart.
  // Trip ids are random, so this reveals nothing a visitor could guess.
  if (!actor) return rejection((await tripExists(tripId)) ? "forbidden" : "not_found");

  const snapshot = await loadSnapshot(tripId, actor);
  if (!snapshot) return rejection("not_found");
  return Response.json(snapshot, { headers: { "Cache-Control": "no-store" } });
}
