// Everything the admin pages read, loaded once per request. Server-only.
import { cache } from "react";
import { listActivity } from "@/lib/activity";
import { listAnswers } from "@/lib/answers";
import { requireAdmin } from "@/lib/auth";
import { dbConfigured } from "@/lib/db";
import { listInvites } from "@/lib/invites";
import { listSettled } from "@/lib/settled";
import { listLodging } from "@/lib/lodging-store";
import { resolveGuests, stayUnits, summarize, type Guests, type Invite, type StayUnit, type StoredAnswer } from "@/lib/records";
import { sheetConfigured } from "@/lib/sheet";

export interface Board {
  answers: StoredAnswer[];
  invites: Invite[];
  /** Links, head counts and what to review (records.ts `resolveGuests`). */
  guests: Guests;
  stay: StayUnit[];
  summary: ReturnType<typeof summarize>;
  db: "ok" | "not_configured" | "failed";
  sheet: { configured: boolean; pending: number; url: string | null };
}

// Pages render alongside the layout, so the layout's check can't stop a page from
// reading (and sending) the guest list: the check is here, next to the data.
export const loadBoard = cache(async (): Promise<Board> => {
  await requireAdmin();
  const [a, i, settled] = await Promise.all([listAnswers(), listInvites(), listSettled()]);
  const answers = a.ok ? a.data : [];
  const invites = i.ok ? i.data : [];
  const guests = resolveGuests(answers, invites, settled);
  const viewUrl = process.env.RSVP_SHEET_VIEW_URL ?? "";
  const mirrorConfigured = sheetConfigured();
  return {
    answers,
    invites,
    guests,
    stay: stayUnits(answers, invites, guests),
    summary: summarize(answers, invites, guests),
    db: !dbConfigured() ? "not_configured" : a.ok && i.ok ? "ok" : "failed",
    sheet: {
      configured: mirrorConfigured,
      pending: answers.filter((x) => x.sheetPending).length + invites.filter((x) => x.sheetPending).length,
      url: mirrorConfigured && viewUrl.startsWith("https://") ? viewUrl : null,
    },
  };
});

/**
 * The accommodation decisions, apart from `loadBoard`: if their table is missing (the
 * migration not applied yet), only the accommodation page says so; every other page works.
 */
export const loadLodging = cache(async () => {
  await requireAdmin();
  return listLodging();
});

/** The activity log, newest first (activity.ts); null when it can't be read. */
export const loadActivity = cache(async (limit: number) => {
  await requireAdmin();
  return listActivity(limit);
});
