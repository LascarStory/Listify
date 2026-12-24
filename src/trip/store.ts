import { applyCommand } from "./apply";
import { REJECTIONS, type Command, type Envelope, type Rejection } from "./commands";
import type { Snapshot } from "./snapshot";

/**
 * Keeps one trip in sync with the server.
 *
 * A change is shown at once, stored in a queue that survives reloads, and
 * sent in order. If the network is down the queue waits and retries. What
 * the screen shows is always "the server's latest snapshot plus my unsent
 * changes", so it cannot drift from what the server will end up with.
 */
export type TripState = {
  view: Snapshot;
  /** Changes made here that the server has not accepted yet. */
  unsent: number;
  /** False after a request failed to reach the server, until one succeeds. */
  connected: boolean;
  /** Set when this member can no longer see the trip. */
  ended: "removed" | "deleted" | null;
  /** The last change the server refused, until dismissed. */
  rejected: { reason: Rejection; command: Command } | null;
};

type Entry = Envelope & {
  at: string;
  /** Set once the server applied it. Kept until a snapshot that includes it arrives. */
  appliedIn?: number;
};

export type StoreDeps = {
  fetch: typeof fetch;
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null;
  newId: () => string;
  now: () => Date;
  setTimeout: (run: () => void, ms: number) => unknown;
};

const RETRY_MS = [1_000, 2_000, 5_000, 10_000, 30_000];

const isRejection = (value: unknown): value is Rejection => REJECTIONS.includes(value as Rejection);

export class TripStore {
  private server: Snapshot;
  private queue: Entry[] = [];
  private state: TripState;
  private listeners = new Set<() => void>();
  private sending = false;
  private failures = 0;
  private connected = true;
  private ended: TripState["ended"] = null;
  private rejected: TripState["rejected"] = null;

  constructor(
    initial: Snapshot,
    private readonly deps: StoreDeps,
  ) {
    this.server = initial;
    this.state = this.compute();
  }

  private get tripId() {
    return this.server.trip.id;
  }

  private get storageKey() {
    return `listify:queue:${this.tripId}`;
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getState = () => this.state;

  /** Picks up changes left unsent by an earlier visit and starts sending them. */
  resume() {
    try {
      const saved: unknown = JSON.parse(this.deps.storage?.getItem(this.storageKey) ?? "[]");
      if (Array.isArray(saved) && this.queue.length === 0) this.queue = saved as Entry[];
    } catch {
      // A corrupt queue is not worth blocking the page for.
    }
    this.changed();
    void this.send();
  }

  dispatch(command: Command) {
    if (this.ended) return;
    this.queue.push({ id: this.deps.newId(), command, at: this.deps.now().toISOString() });
    this.rejected = null;
    this.changed();
    void this.send();
  }

  dismissRejection() {
    this.rejected = null;
    this.changed();
  }

  /** The server announced a version; fetch it unless we already have it. */
  noticeVersion(version: number) {
    if (version > this.server.trip.version) void this.refresh();
  }

  /** Call when the browser comes back online or the tab becomes visible again. */
  wake() {
    void this.send();
    void this.refresh();
  }

  async refresh(): Promise<void> {
    if (this.ended) return;
    let response: Response;
    try {
      response = await this.deps.fetch(`/api/trips/${this.tripId}/snapshot`, { cache: "no-store" });
    } catch {
      this.setConnected(false);
      return;
    }
    if (response.status === 403 || response.status === 404) {
      this.end(response.status === 403 ? "removed" : "deleted");
      return;
    }
    if (!response.ok) return;

    const snapshot = (await response.json()) as Snapshot;
    if (snapshot.trip.version < this.server.trip.version) return;
    this.server = snapshot;
    this.queue = this.queue.filter(
      (entry) => entry.appliedIn === undefined || entry.appliedIn > snapshot.trip.version,
    );
    this.connected = true;
    this.changed();
  }

  private async send(): Promise<void> {
    if (this.sending || this.ended) return;
    this.sending = true;
    try {
      for (;;) {
        const entry = this.queue.find((candidate) => candidate.appliedIn === undefined);
        if (!entry) return;

        const result = await this.post(entry);
        if (result === "retry") {
          const delay = RETRY_MS[Math.min(this.failures, RETRY_MS.length - 1)]!;
          this.failures += 1;
          this.deps.setTimeout(() => void this.send(), delay);
          return;
        }
        this.failures = 0;
        if (this.ended) return;
      }
    } finally {
      this.sending = false;
    }
  }

  private async post(entry: Entry): Promise<"done" | "retry"> {
    let response: Response;
    try {
      response = await this.deps.fetch(`/api/trips/${this.tripId}/commands`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: entry.id, command: entry.command }),
      });
    } catch {
      this.setConnected(false);
      return "retry";
    }
    // The server or a proxy in front of it is having trouble. Ask again later.
    if (response.status >= 500) {
      this.setConnected(false);
      return "retry";
    }
    this.connected = true;

    const body = (await response.json().catch(() => null)) as {
      version?: number;
      deleted?: boolean;
      error?: unknown;
    } | null;

    if (response.ok && body?.deleted) {
      this.end("deleted");
      return "done";
    }
    if (response.ok && typeof body?.version === "number") {
      entry.appliedIn = body.version;
      this.changed();
      await this.refresh();
      return "done";
    }

    const reason = isRejection(body?.error) ? body.error : "invalid";
    if (reason === "rate_limited") return "retry";

    // Refused for good: undo it on screen and say why.
    this.queue = this.queue.filter((candidate) => candidate !== entry);
    this.rejected = { reason, command: entry.command };
    this.changed();
    await this.refresh();
    return "done";
  }

  private end(why: NonNullable<TripState["ended"]>) {
    this.ended = why;
    this.queue = [];
    this.changed();
  }

  private setConnected(connected: boolean) {
    if (this.connected === connected) return;
    this.connected = connected;
    this.changed();
  }

  private compute(): TripState {
    const view = this.queue.reduce(
      (snapshot, entry) => applyCommand(snapshot, entry.command, entry.at),
      this.server,
    );
    return {
      view,
      unsent: this.queue.filter((entry) => entry.appliedIn === undefined).length,
      connected: this.connected,
      ended: this.ended,
      rejected: this.rejected,
    };
  }

  private changed() {
    const unsent = this.queue.filter((entry) => entry.appliedIn === undefined);
    try {
      if (unsent.length === 0) this.deps.storage?.removeItem(this.storageKey);
      else this.deps.storage?.setItem(this.storageKey, JSON.stringify(unsent));
    } catch {
      // Storage can be full or blocked. The queue still works for this visit.
    }
    this.state = this.compute();
    for (const listener of this.listeners) listener();
  }
}
