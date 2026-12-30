/**
 * Saves edits to the board in order, one request at a time, through
 * `PATCH /api/boards/{id}/elements` (`editor::store::apply_patch` on the
 * backend). Edits made while a request is out are merged into the next one.
 *
 * The server merges edits to different elements on its own; it answers 409
 * only when someone else changed an element this edit touches. Then the
 * board is reloaded, our unsaved edits are laid over it again, and the
 * request is sent once more against the new revision.
 */

import { ApiError } from "@/api";
import type { CanvasElement } from "@/canvas/scene";

import { randomId } from "./elements";
import { applyAfter } from "./store";

export type SaveStatus =
  | { kind: "saved" }
  | { kind: "saving" }
  | { kind: "offline" }
  | { kind: "failed"; message: string };

export interface PatchBody {
  baseRevision: number;
  clientOperationId: string;
  upserts: CanvasElement[];
  deletedIds: string[];
}

export interface SyncOptions {
  revision: number;
  send: (body: PatchBody) => Promise<{ revision: number }>;
  reload: () => Promise<{ revision: number; elements: CanvasElement[] }>;
  /** The board after a reload, with our unsaved edits laid over it. */
  onRebase: (elements: CanvasElement[]) => void;
  onStatus: (status: SaveStatus) => void;
  /** Waits before retrying; tests make it instant. */
  wait?: (ms: number) => Promise<void>;
}

/** Element id to its latest state, or null when deleted. */
type Pending = Map<string, CanvasElement | null>;

const RETRY_DELAYS = [1000, 2000, 5000, 10000, 30000];
const MAX_CONFLICT_RETRIES = 3;

export function newOperationId(): string {
  return `mobile-${randomId(20)}`;
}

function toBody(pending: Pending, revision: number): PatchBody {
  const upserts: CanvasElement[] = [];
  const deletedIds: string[] = [];
  for (const [id, element] of pending) {
    if (element) upserts.push(element);
    else deletedIds.push(id);
  }
  return {
    baseRevision: revision,
    clientOperationId: newOperationId(),
    upserts,
    deletedIds,
  };
}

export class BoardSync {
  private revision: number;
  private queued: Pending = new Map();
  private inFlight: Pending | null = null;
  private running = false;
  private stopped = false;
  private readonly wait: (ms: number) => Promise<void>;

  constructor(private readonly options: SyncOptions) {
    this.revision = options.revision;
    this.wait =
      options.wait ??
      ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  }

  get currentRevision(): number {
    return this.revision;
  }

  /** Whether edits are still waiting to be saved. */
  get hasPending(): boolean {
    return this.inFlight !== null || this.queued.size > 0;
  }

  /** Queues an edit's result for saving. */
  push(after: Record<string, CanvasElement | null>): void {
    for (const [id, element] of Object.entries(after)) {
      this.queued.set(id, element);
    }
    void this.run();
  }

  /** Resumes saving after stop(), e.g. when the screen mounts again. */
  start(): void {
    this.stopped = false;
    void this.run();
  }

  stop(): void {
    this.stopped = true;
  }

  /** Sends whatever is queued, now, until nothing is left. */
  private async run(): Promise<void> {
    if (this.running) return;
    this.running = true;
    let lastOk = true;
    try {
      while (!this.stopped && this.queued.size > 0) {
        this.inFlight = this.queued;
        this.queued = new Map();
        this.options.onStatus({ kind: "saving" });
        const ok = await this.sendInFlight();
        this.inFlight = null;
        lastOk = ok;
        if (!ok) break;
      }
      if (lastOk && !this.stopped && this.queued.size === 0) {
        this.options.onStatus({ kind: "saved" });
      }
    } finally {
      this.running = false;
    }
  }

  /** Sends the in-flight edit; false when it was given up. */
  private async sendInFlight(): Promise<boolean> {
    const pending = this.inFlight!;
    let body = toBody(pending, this.revision);
    let attempt = 0;
    let conflicts = 0;
    while (!this.stopped) {
      try {
        const result = await this.options.send(body);
        this.revision = Math.max(this.revision, result.revision);
        return true;
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) {
          conflicts += 1;
          if (conflicts > MAX_CONFLICT_RETRIES) {
            this.giveUp(
              "Someone else keeps changing these shapes. The board was reloaded.",
            );
            await this.reloadWithout();
            return false;
          }
          const rebased = await this.rebase();
          if (!rebased) return false;
          body = toBody(pending, this.revision);
          continue;
        }
        if (error instanceof ApiError && error.status === 0) {
          // No connection: keep the same operation id so a request that did
          // reach the server is not applied twice.
          this.options.onStatus({ kind: "offline" });
          await this.wait(
            RETRY_DELAYS[Math.min(attempt, RETRY_DELAYS.length - 1)]!,
          );
          attempt += 1;
          this.options.onStatus({ kind: "saving" });
          continue;
        }
        // The server refused the edit (a locked board, a plan limit, bad
        // data). Saving it again would fail the same way.
        this.giveUp(
          error instanceof ApiError && error.status < 500
            ? error.message
            : "Your last change couldn't be saved. The board was reloaded.",
        );
        await this.reloadWithout();
        return false;
      }
    }
    return false;
  }

  private giveUp(message: string): void {
    this.options.onStatus({ kind: "failed", message });
  }

  /** Reloads the board and lays every unsaved edit over it. */
  private async rebase(): Promise<boolean> {
    try {
      const fresh = await this.options.reload();
      this.revision = fresh.revision;
      let elements = fresh.elements;
      for (const pending of [this.inFlight, this.queued]) {
        if (pending)
          elements = applyAfter(elements, Object.fromEntries(pending));
      }
      this.options.onRebase(elements);
      return true;
    } catch {
      this.giveUp("We couldn't reload the board. Check your connection.");
      return false;
    }
  }

  /** After giving up on an edit: show the server's board, keep later edits. */
  private async reloadWithout(): Promise<void> {
    try {
      const fresh = await this.options.reload();
      this.revision = fresh.revision;
      this.options.onRebase(
        applyAfter(fresh.elements, Object.fromEntries(this.queued)),
      );
    } catch {
      // The error status already tells people something is wrong.
    }
  }
}
