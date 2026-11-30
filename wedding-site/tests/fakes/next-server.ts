// Stands in for `next/server` in the tests (hooks.mjs). `after` would run its task once the
// response is sent; the tests don't send one, so the task (the Sheet copy) is skipped.
export function after(task: () => unknown): void {
  void task;
}
