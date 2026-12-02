"use client"

import * as React from "react"
import { cn } from "cn"
import { Dialog as DialogPrimitive } from "radix-ui"

import { Button } from "@/components/ui/button"
import { Icon } from "@/components/admin/Icon"

function Dialog({ ...props }: React.ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogClose({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogPortal({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      className={cn(
        "fixed inset-0 z-50 bg-black/40 duration-200 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 data-closed:duration-150",
        className
      )}
      {...props}
    />
  )
}

/** Pulled this far, or flicked this fast, a sheet closes when let go. */
const DISMISS_PX = 120
const DISMISS_SPEED = 0.6 // px per ms

/**
 * Swipe a phone sheet down by its grabber or header to close it, as on iOS. The
 * sheet follows the finger; let go early and it settles back. Only below `md`,
 * where it is a sheet; nothing here runs for a mouse on the centred modal.
 */
function useSwipeDown(ref: React.RefObject<HTMLDivElement | null>, close: React.RefObject<HTMLButtonElement | null>) {
  const drag = React.useRef<{ y: number; t: number; dy: number; id: number } | null>(null)
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current
    // `data-locked`: the sheet holds unsaved changes (Drawer `keep`), so only its X closes it.
    if (!el || e.button !== 0 || "locked" in el.dataset || !window.matchMedia("(max-width: 767px)").matches) return
    const target = e.target as HTMLElement
    // React bubbles pointer events through portals: a sheet opened on top of this one
    // must not move (and close) this one, only itself.
    if (target.closest("[data-slot=dialog-content]") !== el) return
    if (!target.closest("[data-sheet-grabber], [data-slot=dialog-header]") || target.closest("button, a, input, textarea, select, [role=button]")) return
    drag.current = { y: e.clientY, t: e.timeStamp, dy: 0, id: e.pointerId }
    el.setPointerCapture(e.pointerId)
    el.style.transition = "none"
  }
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    const el = ref.current
    if (!d || !el || e.pointerId !== d.id) return
    const raw = e.clientY - d.y
    // Downward it follows the finger; upward it resists, so the sheet feels anchored.
    d.dy = raw > 0 ? raw : raw / 6
    el.style.transform = `translateY(${d.dy}px)`
  }
  const onPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    const el = ref.current
    if (!d || !el || e.pointerId !== d.id) return
    drag.current = null
    const speed = d.dy / Math.max(1, e.timeStamp - d.t)
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (e.type === "pointerup" && (d.dy > DISMISS_PX || (d.dy > 24 && speed > DISMISS_SPEED))) {
      // Finish the slide from where the finger left it, then close without Radix's
      // own exit animation (it would restart from the top).
      let finished = false
      const done = () => {
        if (finished) return
        finished = true
        el.removeEventListener("transitionend", onEnd)
        el.dataset.swiped = ""
        close.current?.click()
      }
      // Only the sheet's own slide counts (a child's transition bubbles here too); and if the
      // slide never reports its end (the app went to the background), close anyway.
      const onEnd = (ev: TransitionEvent) => {
        if (ev.target === el && ev.propertyName === "transform") done()
      }
      if (reduce) return done()
      el.style.transition = "transform 180ms cubic-bezier(0.55, 0, 1, 0.45)"
      el.style.transform = "translateY(100%)"
      el.addEventListener("transitionend", onEnd)
      setTimeout(done, 260)
      return
    }
    el.style.transition = reduce ? "none" : "transform 260ms cubic-bezier(0.34, 1.36, 0.64, 1)"
    el.style.transform = ""
  }
  return { onPointerDown, onPointerMove, onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd }
}

/**
 * Responsive by CSS alone, so a resize never remounts what's inside: under `md`
 * it is a bottom sheet (grabber, swipe down to close, clear of the home
 * indicator, lifted above the keyboard by `--adm-kb`) that leaves a strip of the
 * page showing above it (a tap there closes it); from `md` up it is a centred modal.
 */
function DialogContent({
  className,
  children,
  showCloseButton = true,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  showCloseButton?: boolean
}) {
  const ref = React.useRef<HTMLDivElement>(null)
  const closeRef = React.useRef<HTMLButtonElement>(null)
  const swipe = useSwipeDown(ref, closeRef)
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Content
        ref={ref}
        data-slot="dialog-content"
        {...swipe}
        className={cn(
          "fixed z-50 flex flex-col overflow-hidden bg-popover text-xs/relaxed text-popover-foreground shadow-[0_24px_64px_-16px_rgb(17_17_17/0.28),0_2px_8px_rgb(17_17_17/0.06)] outline-none data-swiped:animate-none!",
          // Phones: a sheet from the bottom, at least 3.5rem of page left above it (more under a tall status bar).
          "inset-x-0 bottom-[var(--adm-kb,0px)] max-h-[calc(100dvh-var(--adm-kb,0px)-max(3.5rem,var(--adm-safe-top,0px)+0.75rem))] rounded-t-[1.25rem] pr-[var(--adm-safe-right,0px)] pl-[var(--adm-safe-left,0px)] duration-300 ease-[cubic-bezier(.22,1,.36,1)] data-open:animate-in data-open:slide-in-from-bottom data-closed:animate-out data-closed:slide-out-to-bottom data-closed:duration-200 data-closed:ease-[cubic-bezier(.55,0,1,.45)]",
          // Tablets and up: centred.
          "md:inset-x-auto md:bottom-auto md:top-1/2 md:left-1/2 md:w-[calc(100%-3rem)] md:max-w-xl md:max-h-[min(86dvh,56rem)] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-2xl md:px-0 md:duration-200 md:data-open:slide-in-from-bottom-0 md:data-open:fade-in-0 md:data-open:zoom-in-[0.97] md:data-closed:slide-out-to-bottom-0 md:data-closed:fade-out-0 md:data-closed:zoom-out-[0.97] md:data-closed:duration-150",
          className
        )}
        {...props}
      >
        <div data-sheet-grabber="" aria-hidden="true" className="adm-grabber md:hidden" />
        {children}
        {/* Always there for the swipe to press; the visible X below is the one people use. */}
        <DialogPrimitive.Close ref={closeRef} hidden tabIndex={-1} aria-hidden="true" />
        {showCloseButton && (
          <DialogPrimitive.Close data-slot="dialog-close" asChild>
            <Button
              variant="ghost"
              className="absolute top-3.5 right-3.5 md:top-4 md:right-4"
              size="icon-sm"
            >
              <Icon name="close" />
              <span className="sr-only">Zavrieť</span>
            </Button>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-1.5 px-5 pt-5 pb-4 md:px-6 md:pt-6", className)}
      {...props}
    />
  )
}

function DialogBody({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-body"
      className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[max(1.5rem,var(--adm-safe-bottom,0px))] has-data-[slot=action-bar]:pb-6 md:px-6 md:pb-6", className)}
      {...props}
    />
  )
}

function DialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "flex flex-col-reverse gap-2 border-t bg-popover px-5 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] md:flex-row md:items-center md:px-6 md:pb-3.5",
        className
      )}
      {...props}
    />
  )
}

function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn("text-sm font-medium text-foreground", className)}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn("text-xs/relaxed text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogTrigger,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogBody,
  DialogFooter,
  DialogTitle,
  DialogDescription,
}
