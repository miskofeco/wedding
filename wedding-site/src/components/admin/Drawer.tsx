"use client";

import { useRef } from "react";
import { cn } from "cn";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/**
 * The detail and form panel (shadcn Dialog): a centred modal from `md` up, a
 * bottom sheet with a strip of the page left above it on phones. Focus stays
 * inside; Escape, the X and a press outside close it, and focus returns to the
 * control that opened it. Focus starts on the title, not the first field, so a
 * phone doesn't open its keyboard and nothing shows a ring the person didn't ask
 * for. Put the panel's buttons in an `ActionBar` as its last child: it sticks to
 * the bottom edge while the content scrolls. On phones it has a grabber and closes
 * with a swipe down. Pass `keep` while a form inside has unsaved changes: a stray
 * tap above the sheet, a swipe or Escape then leaves it open, and only the X (or the
 * form's own Zrušiť) closes it, so a draft is never thrown away by accident.
 */
export function Drawer({
  open,
  onClose,
  title,
  sub,
  keep,
  returnFocus,
  children,
}: {
  keep?: boolean;
  /** Where focus goes when it closes, for a sheet opened without a Dialog trigger (a popover's button). */
  returnFocus?: React.RefObject<HTMLElement | null>;
  open: boolean;
  onClose: () => void;
  title: string;
  sub?: React.ReactNode;
  children: React.ReactNode;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        data-locked={keep ? "" : undefined}
        onInteractOutside={(e) => keep && e.preventDefault()}
        onEscapeKeyDown={(e) => keep && e.preventDefault()}
        onCloseAutoFocus={(e) => {
          if (!returnFocus?.current) return;
          e.preventDefault();
          returnFocus.current.focus({ preventScroll: true });
        }}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          titleRef.current?.focus({ preventScroll: true });
        }}
        {...(sub ? {} : { "aria-describedby": undefined })}
      >
        <DialogHeader className="border-b pr-14 md:pr-16">
          <DialogTitle
            ref={titleRef}
            tabIndex={-1}
            className="font-heading text-xl font-semibold tracking-tight text-balance [overflow-wrap:anywhere] focus:outline-none md:text-2xl"
          >
            {title}
          </DialogTitle>
          {sub && <DialogDescription className="text-[0.8125rem]">{sub}</DialogDescription>}
        </DialogHeader>
        <DialogBody className="pt-5">{children}</DialogBody>
      </DialogContent>
    </Dialog>
  );
}

/**
 * The panel's buttons, pinned to its bottom edge while the content above
 * scrolls. Order children as: destructive (wrapped in `ActionBar.Danger`), then
 * secondary, then the primary action last, so it sits on the right on wide
 * screens. On phones every button shares the row and wraps when it has to.
 */
export function ActionBar({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div
      data-slot="action-bar"
      className={cn(
        "sticky -bottom-6 z-10 -mx-5 mt-6 -mb-6 flex flex-wrap items-center gap-2 border-t bg-popover px-5 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] md:-mx-6 md:justify-end md:px-6 md:pb-3.5",
        "max-md:*:flex-1 max-md:[&>form>[data-slot=button]]:flex-1",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Keeps a destructive action apart from the rest: its own line on phones, the far left on wide screens. */
ActionBar.Danger = function ActionBarDanger({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap max-md:order-last max-md:basis-full! max-md:[&>[data-slot=button]]:w-full md:mr-auto">{children}</div>;
};
