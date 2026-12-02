// Stands in for `next/cache` in the tests (hooks.mjs): there is no page cache to refresh.
export function revalidatePath(path: string, type?: "layout" | "page"): void {
  void path;
  void type;
}
