// Stands in for `next/cache` in the tests (hooks.mjs): there are no cached pages to refresh.
export function revalidatePath(path: string, type?: "layout" | "page"): void {
  void path;
  void type;
}
