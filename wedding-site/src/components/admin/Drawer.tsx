"use client";

import { useRef } from "react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";

/**
 * A side panel (shadcn Sheet): focus stays inside, Escape and the backdrop close
 * it, and focus returns to the control that opened it. Focus starts on the title,
 * not the first field, so a phone doesn't open its keyboard and nothing shows a
 * ring the person didn't ask for.
 */
export function Drawer({
  open,
  onClose,
  title,
  sub,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  sub?: React.ReactNode;
  children: React.ReactNode;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        className="w-full gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-lg"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          titleRef.current?.focus({ preventScroll: true });
        }}
        {...(sub ? {} : { "aria-describedby": undefined })}
      >
        <SheetHeader className="border-b px-5 pt-5 pb-4 pr-14">
          <SheetTitle
            ref={titleRef}
            tabIndex={-1}
            className="font-heading text-xl font-semibold tracking-tight [overflow-wrap:anywhere] focus:outline-none"
          >
            {title}
          </SheetTitle>
          {sub && <SheetDescription>{sub}</SheetDescription>}
        </SheetHeader>
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pt-5 pb-8">{children}</div>
      </SheetContent>
    </Sheet>
  );
}
