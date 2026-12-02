// Links from the admin to the invitation. On the admin project (admin.baskamisko.sk)
// the guest pages live on another host, NEXT_PUBLIC_SITE_URL (www.baskamisko.sk);
// elsewhere they are on the same host as the admin. Both values are fixed at build
// time (next.config.ts), so this works in server and client components alike.
const base = process.env.ADMIN_ONLY === "1" ? (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/$/, "") : "";

/** `/rsvp` → `/rsvp` on the guest site's host, `https://www.baskamisko.sk/rsvp` from the admin project. */
export const guestHref = (path: string) => `${base}${path}`;
