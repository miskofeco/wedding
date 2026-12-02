import { Button } from "@/components/ui/button";

/**
 * The second step of an inline „are you sure“: the question, a solid yes and a quiet no, in one tinted strip.
 * The caller keeps the action state; this only draws the form. Extra fields (hidden ids) go in `children`.
 */
export function InlineConfirm({
  action,
  label,
  question,
  confirm,
  busy,
  pending,
  onCancel,
  children,
  footer,
}: {
  action: (form: FormData) => void;
  /** The group's name for screen readers. */
  label: string;
  question: React.ReactNode;
  confirm: string;
  /** The yes button's text while the action runs, e.g. „Mažem…“. */
  busy: string;
  pending: boolean;
  onCancel: () => void;
  children?: React.ReactNode;
  /** Shown under the buttons, full width (an error). */
  footer?: React.ReactNode;
}) {
  return (
    <form
      action={action}
      className="flex flex-wrap items-center gap-2 rounded-md bg-declined-soft py-1 pr-1 pl-3 text-xs font-medium"
      role="group"
      aria-label={label}
    >
      {children}
      <span>{question}</span>
      <Button type="submit" variant="destructive-solid" disabled={pending}>
        {pending ? busy : confirm}
      </Button>
      <Button type="button" variant="ghost" onClick={onCancel} disabled={pending}>
        Nie
      </Button>
      {footer}
    </form>
  );
}
