import { hasIdentity, resolveActor } from "@/server/actor";
import { rejection, signedOut } from "@/server/http";
import { subscribe } from "@/server/pubsub";
import { allow } from "@/server/rate-limit";

/** Proxies and tunnels close connections that stay silent for too long. */
const HEARTBEAT_MS = 25_000;

/**
 * A server-sent event stream that says "the trip is now at version N".
 * The browser then fetches the snapshot; no trip data travels on this stream.
 */
export async function GET(
  request: Request,
  { params }: RouteContext<"/api/trips/[tripId]/events">,
) {
  const { tripId } = await params;
  const actor = await resolveActor(tripId);
  if (!actor) return (await hasIdentity(tripId)) ? rejection("forbidden") : signedOut();
  if (!allow("eventStream", actor.memberId)) return rejection("rate_limited");

  const encoder = new TextEncoder();
  let stop = () => {};

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (chunk: string) => {
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          stop();
        }
      };
      const unsubscribe = subscribe(tripId, (version) => send(`data: ${version}\n\n`));
      const heartbeat = setInterval(() => send(": keep-alive\n\n"), HEARTBEAT_MS);
      stop = () => {
        clearInterval(heartbeat);
        unsubscribe();
      };
      request.signal.addEventListener("abort", () => {
        stop();
        try {
          controller.close();
        } catch {
          // Already closed by the client.
        }
      });
      send("retry: 3000\n\n");
    },
    cancel() {
      stop();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      // Tells nginx-style proxies (including Synology's) not to buffer the stream.
      "X-Accel-Buffering": "no",
    },
  });
}
