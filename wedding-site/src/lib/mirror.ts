// Copies every row waiting for the Google Sheet. Runs after each write (via
// `after`) and from the „Synchronizovať“ button in /admin. With no Sheet
// connected it only removes deleted rows for good. Server-only.
import "server-only";
import { after } from "next/server";
import { mirrorAnswer, pendingAnswerIds, purgeDeletedAnswers } from "./answers";
import { mirrorInvite, pendingInviteIds, purgeDeletedInvites } from "./invites";
import { sheetConfigured } from "./sheet";
import { postgresConfigured } from "./postgres";
import { logError } from "./log";

export interface SyncResult {
  done: number;
  left: number;
  /** The pass stopped early (database or Sheet error): `left` doesn't count what it never reached. */
  failed: boolean;
}

/** After a write: copy what changed to the Sheet once the reply is sent. Postgres sites have no Sheet copy. */
export function syncAfterWrite(): void {
  if (!postgresConfigured()) after(() => syncPending());
}

let running: Promise<SyncResult> | null = null;
let next: Promise<SyncResult> | null = null;

export function syncPending(): Promise<SyncResult> {
  if (postgresConfigured()) return Promise.resolve({ done: 0, left: 0, failed: false });
  // One pass at a time per server instance. A caller arriving mid-pass may have written a row that pass
  // already listed, so it waits for the next pass instead, shared by everyone who arrived meanwhile.
  if (running) {
    return (next ??= running.then(() => {
      next = null;
      return syncPending();
    }));
  }
  running = pass().finally(() => {
    running = null;
  });
  return running;
}

async function pass(): Promise<SyncResult> {
  let done = 0;
  let left = 0;
  try {
    if (!sheetConfigured()) {
      // A deletion must not wait for a Sheet that may never come. The other
      // rows stay marked, so a Sheet connected later still gets them.
      done = (await purgeDeletedAnswers()) + (await purgeDeletedInvites());
      return { done, left, failed: false };
    }
    // One by one: the script holds a lock per request anyway.
    for (const id of await pendingAnswerIds()) {
      if (await mirrorAnswer(id)) done++;
      else left++;
    }
    for (const id of await pendingInviteIds()) {
      if (await mirrorInvite(id)) done++;
      else left++;
    }
    return { done, left, failed: false };
  } catch (err) {
    logError("Sheet sync failed", err);
    return { done, left, failed: true };
  }
}
