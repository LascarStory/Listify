import { describe, expect, it, vi } from "vitest";

import type { Command } from "./commands";
import { IDS, tripSnapshot } from "./fixtures";
import type { Snapshot } from "./snapshot";
import { TripStore, type StoreDeps } from "./store";

const check: Command = { type: "item.check", itemId: IDS.item, checked: true };

const QUEUE_KEY = `listify:queue:${IDS.trip}:${IDS.ben}`;

/** A pretend server: it applies checks from "ben" and counts versions. */
function harness(options: { saved?: string } = {}) {
  let server: Snapshot = tripSnapshot("ben");
  const seen: string[] = [];
  const timers: (() => void)[] = [];
  const saved = new Map<string, string>();
  if (options.saved) saved.set(QUEUE_KEY, options.saved);
  let nextId = 0;

  const respond = {
    command: (async (body: { id: string; command: Command }) => {
      if (!seen.includes(body.id)) {
        seen.push(body.id);
        server = {
          ...server,
          trip: { ...server.trip, version: server.trip.version + 1 },
          items:
            body.command.type === "item.check"
              ? server.items.map((item) => ({ ...item, checkedBy: [...item.checkedBy, IDS.ben] }))
              : server.items,
        };
      }
      return Response.json({ version: server.trip.version, deleted: false });
    }) as (body: { id: string; command: Command }) => Promise<Response>,
    snapshot: (async () => Response.json(server)) as () => Promise<Response>,
  };

  const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) =>
    String(url).endsWith("/commands")
      ? respond.command(JSON.parse(String(init?.body)))
      : respond.snapshot(),
  );

  const deps: StoreDeps = {
    fetch: fetchMock as unknown as typeof fetch,
    storage: {
      getItem: (key) => saved.get(key) ?? null,
      setItem: (key, value) => void saved.set(key, value),
      removeItem: (key) => void saved.delete(key),
    },
    newId: () => `00000000-0000-4000-8000-${String(++nextId).padStart(12, "0")}`,
    now: () => new Date("2027-01-02T00:00:00Z"),
    setTimeout: (run) => timers.push(run),
  };

  const store = new TripStore(tripSnapshot("ben"), deps);
  return {
    store,
    respond,
    seen,
    timers,
    saved,
    fetchMock,
    setServer: (next: Snapshot) => (server = next),
    settle: () => vi.waitFor(() => expect(store.getState().unsent).toBe(0)),
    myCheck: () => store.getState().view.items[0]!.checkedBy.includes(IDS.ben),
  };
}

describe("TripStore", () => {
  it("shows a change at once and sends it", async () => {
    const h = harness();
    const listener = vi.fn();
    const unsubscribe = h.store.subscribe(listener);

    h.store.dispatch(check);
    expect(h.myCheck()).toBe(true);
    expect(h.store.getState().unsent).toBe(1);
    expect(listener).toHaveBeenCalled();

    await h.settle();
    expect(h.seen).toHaveLength(1);
    expect(h.store.getState().view.trip.version).toBe(2);
    expect(h.myCheck()).toBe(true);
    expect(h.saved.size).toBe(0);

    unsubscribe();
    listener.mockClear();
    h.store.dismissRejection();
    expect(listener).not.toHaveBeenCalled();
  });

  it("keeps a change while offline, saves it, and sends it once on retry", async () => {
    const h = harness();
    const working = h.respond.command;
    h.respond.command = () => Promise.reject(new TypeError("offline"));

    h.store.dispatch(check);
    await vi.waitFor(() => expect(h.timers).toHaveLength(1));
    expect(h.store.getState()).toMatchObject({ unsent: 1, connected: false });
    expect(h.myCheck()).toBe(true);
    expect(h.saved.get(QUEUE_KEY)).toContain("item.check");

    h.respond.command = working;
    h.timers[0]!();
    await h.settle();
    expect(h.seen).toHaveLength(1);
    expect(h.store.getState().connected).toBe(true);
  });

  it("retries after a server error and waits longer each time", async () => {
    const h = harness();
    h.respond.command = async () => new Response("bad gateway", { status: 502 });
    const delays: number[] = [];
    (h.store as unknown as { deps: StoreDeps }).deps.setTimeout = (run, ms) => {
      delays.push(ms);
      h.timers.push(run);
    };

    h.store.dispatch(check);
    for (let i = 0; i < 6; i++) {
      await vi.waitFor(() => expect(h.timers).toHaveLength(i + 1));
      h.timers[i]!();
    }
    expect(delays.slice(0, 6)).toEqual([1000, 2000, 5000, 10000, 30000, 30000]);
    expect(h.store.getState().unsent).toBe(1);
  });

  it("resumes a queue saved by an earlier visit", async () => {
    const saved = JSON.stringify([
      { id: "00000000-0000-4000-8000-0000000000aa", command: check, at: "2027-01-01T00:00:00Z" },
    ]);
    const h = harness({ saved });
    expect(h.myCheck()).toBe(false);

    h.store.resume();
    expect(h.myCheck()).toBe(true);
    await h.settle();
    expect(h.seen).toEqual(["00000000-0000-4000-8000-0000000000aa"]);
  });

  it("ignores a saved queue it cannot read", () => {
    const h = harness({ saved: "{not json" });
    h.store.resume();
    expect(h.store.getState().unsent).toBe(0);

    const other = harness({ saved: '{"not":"a list"}' });
    other.store.resume();
    expect(other.store.getState().unsent).toBe(0);
  });

  it("undoes a refused change and reports why", async () => {
    const h = harness();
    h.respond.command = async () => Response.json({ error: "forbidden" }, { status: 403 });

    h.store.dispatch(check);
    await vi.waitFor(() => expect(h.store.getState().rejected).not.toBeNull());
    expect(h.store.getState().rejected).toEqual({ reason: "forbidden", command: check });
    expect(h.store.getState().unsent).toBe(0);
    expect(h.myCheck()).toBe(false);

    h.store.dismissRejection();
    expect(h.store.getState().rejected).toBeNull();
  });

  it("treats an unreadable refusal as invalid", async () => {
    const h = harness();
    h.respond.command = async () => new Response("nope", { status: 400 });
    h.store.dispatch(check);
    await vi.waitFor(() => expect(h.store.getState().rejected?.reason).toBe("invalid"));
  });

  it("waits and retries when rate limited", async () => {
    const h = harness();
    h.respond.command = async () => Response.json({ error: "rate_limited" }, { status: 429 });
    h.store.dispatch(check);
    await vi.waitFor(() => expect(h.timers).toHaveLength(1));
    expect(h.store.getState()).toMatchObject({ unsent: 1, rejected: null });
  });

  it("sends changes in the order they were made", async () => {
    const h = harness();
    h.store.dispatch(check);
    h.store.dispatch({ type: "item.check", itemId: IDS.item, checked: false });
    h.store.dispatch(check);
    await h.settle();
    expect(h.seen).toHaveLength(3);
    expect(h.seen).toEqual([...h.seen].sort());
  });

  it("fetches a newer version when told about one, and ignores older ones", async () => {
    const h = harness();
    h.store.noticeVersion(1);
    expect(h.fetchMock).not.toHaveBeenCalled();

    h.setServer({ ...tripSnapshot("ben", 5), items: [] });
    h.store.noticeVersion(5);
    await vi.waitFor(() => expect(h.store.getState().view.trip.version).toBe(5));
    expect(h.store.getState().view.items).toEqual([]);

    h.setServer(tripSnapshot("ben", 3));
    await h.store.refresh();
    expect(h.store.getState().view.trip.version).toBe(5);
  });

  it("refreshes and resends when woken", async () => {
    const h = harness();
    h.setServer(tripSnapshot("ben", 9));
    h.store.wake();
    await vi.waitFor(() => expect(h.store.getState().view.trip.version).toBe(9));
  });

  it("stays as it is when a refresh fails", async () => {
    const h = harness();
    h.respond.snapshot = () => Promise.reject(new TypeError("offline"));
    await h.store.refresh();
    expect(h.store.getState()).toMatchObject({ connected: false, ended: null });

    h.respond.snapshot = async () => new Response("oops", { status: 500 });
    await h.store.refresh();
    expect(h.store.getState().view.trip.version).toBe(1);
  });

  it.each([
    [403, "forbidden", "removed"],
    [404, "not_found", "deleted"],
    [401, "signed_out", "signed_out"],
  ] as const)("ends when the snapshot answers %i %s", async (status, error, ended) => {
    const h = harness();
    h.respond.snapshot = async () => Response.json({ error }, { status });
    await h.store.refresh();
    expect(h.store.getState().ended).toBe(ended);

    h.store.dispatch(check);
    expect(h.store.getState().unsent).toBe(0);
    await h.store.refresh();
    expect(h.fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([403, 404, 200])(
    "does not believe a %i page that is not from our server",
    async (status) => {
      const h = harness();
      h.respond.snapshot = async () => new Response("<html>proxy</html>", { status });
      await h.store.refresh();
      expect(h.store.getState()).toMatchObject({ ended: null, connected: false });

      h.respond.command = async () => new Response("<html>proxy</html>", { status });
      h.store.dispatch(check);
      await vi.waitFor(() => expect(h.timers).toHaveLength(1));
      expect(h.store.getState()).toMatchObject({ unsent: 1, rejected: null });
    },
  );

  it("keeps unsent changes when the login ended", async () => {
    const h = harness();
    h.respond.command = async () => Response.json({ error: "signed_out" }, { status: 401 });
    h.store.dispatch(check);
    await vi.waitFor(() => expect(h.store.getState().ended).toBe("signed_out"));
    expect(h.saved.get(QUEUE_KEY)).toContain("item.check");
  });

  it("leaves the unsent changes of another tab alone", async () => {
    const h = harness();
    const other = { id: IDS.other, command: check, at: "2027-01-01T00:00:00Z" };
    h.saved.set(QUEUE_KEY, JSON.stringify([other]));
    h.store.dispatch(check);
    await h.settle();
    expect(JSON.parse(h.saved.get(QUEUE_KEY)!)).toEqual([other]);
  });

  it("schedules one retry however many changes pile up", async () => {
    const h = harness();
    h.respond.command = () => Promise.reject(new TypeError("offline"));
    for (let i = 0; i < 4; i++) {
      h.store.dispatch(check);
      await vi.waitFor(() => expect(h.fetchMock).toHaveBeenCalledTimes(i + 1));
      await new Promise((resolve) => setTimeout(resolve));
    }
    expect(h.timers).toHaveLength(1);
  });

  it("ends when the trip is deleted from here", async () => {
    const h = harness();
    h.respond.command = async () => Response.json({ version: 2, deleted: true });
    h.store.dispatch({ type: "trip.delete" });
    await vi.waitFor(() => expect(h.store.getState().ended).toBe("deleted"));
  });

  it("works without storage, or with storage that throws", async () => {
    const h = harness();
    const deps = (h.store as unknown as { deps: StoreDeps }).deps;
    deps.storage = {
      getItem: () => null,
      setItem: () => {
        throw new Error("quota");
      },
      removeItem: () => {},
    };
    h.store.dispatch(check);
    await h.settle();

    deps.storage = null;
    h.store.resume();
    h.store.dispatch(check);
    await h.settle();
    expect(h.seen).toHaveLength(2);
  });
});
