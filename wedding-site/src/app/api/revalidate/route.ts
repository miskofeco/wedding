// Called by the admin project (admin.baskamisko.sk) after a content save or reset,
// so this deployment rebuilds its guest pages. See src/lib/guest-refresh.ts.
import { refreshAuthorized, refreshGuestPagesHere } from "@/lib/guest-refresh";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "private, no-store" };

export async function POST(request: Request) {
  if (!refreshAuthorized(request.headers.get("authorization"))) {
    return Response.json({ ok: false }, { status: 401, headers: noStore });
  }
  refreshGuestPagesHere();
  return Response.json({ ok: true }, { headers: noStore });
}
