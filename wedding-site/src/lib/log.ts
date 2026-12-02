// Server-side error logging. Only the error's message is written, never the
// data being handled, so guest details stay out of the logs.

/** Logs `<what>: <error message>`. */
export function logError(what: string, err: unknown): void {
  console.error(`${what}: ${err instanceof Error ? err.message : "unknown error"}`);
}
