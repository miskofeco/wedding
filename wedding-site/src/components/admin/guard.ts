import { unstable_rethrow } from "next/navigation";

/**
 * Runs an admin save. A request that gets no reply (offline, timeout, a new deploy) becomes an error
 * message on the form instead of the error page, so the edit stays on screen. Redirects (an expired
 * sign-in) still go through.
 */
export async function guard<S extends { status: string; errors: object; message?: string; at: number }>(run: () => Promise<S>): Promise<S> {
  try {
    return await run();
  } catch (err) {
    unstable_rethrow(err);
    return { status: "error", errors: {}, message: "Spojenie zlyhalo a uloženie sa nepotvrdilo. Skontrolujte internet a skúste to znova.", at: Date.now() } as S;
  }
}
