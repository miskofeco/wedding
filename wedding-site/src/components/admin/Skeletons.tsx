// Loading placeholders for the admin, one per screen (the routes' loading.tsx).
// Each is built from the same column, title and card shapes as its page, with the
// real page title, so the content replaces the skeleton in place without a jump.
// They fade in only after 120ms (`adm-skel`), so a fast load never flashes them.
import { cn } from "cn";
import { IconTile, pageColumn } from "./PageHead";
import type { IconName } from "./Icon";

/** A placeholder bar in the paper tone that breathes slowly. */
export function Bone({ className, ink }: { className?: string; ink?: boolean }) {
  return <span aria-hidden="true" className={cn("adm-bone", ink && "adm-bone--ink", className)} />;
}

/** The page column with its real title, announced once as loading. */
export function SkeletonPage({
  title,
  sub = 1,
  actions = 0,
  narrow,
  className,
  children,
}: {
  title: string;
  /** Lines of the muted subtitle. */
  sub?: number;
  /** Buttons in the title row (they wrap under the title on phones). */
  actions?: number;
  narrow?: boolean;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div role="status" aria-busy="true" className={cn("adm-skel", pageColumn(narrow), className)}>
      <span className="sr-only">Načítavam: {title}</span>
      <header aria-hidden="true" className="flex flex-wrap items-end justify-between gap-x-5 gap-y-3">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="font-heading text-[1.75rem] leading-tight font-semibold tracking-tight md:text-4xl">{title}</p>
          <div className="flex flex-col gap-1.5 py-1">
            {Array.from({ length: sub }, (_, i) => (
              <Bone key={i} className={cn("h-3", i === sub - 1 ? "w-44" : "w-72 max-w-[80vw]")} />
            ))}
          </div>
        </div>
        {actions > 0 && (
          <div className="flex gap-2">
            {Array.from({ length: actions }, (_, i) => (
              <Bone key={i} className={cn("h-11 rounded-full md:h-9", i === actions - 1 ? "w-36 md:w-32" : "w-24 md:w-20")} />
            ))}
          </div>
        )}
      </header>
      {children}
    </div>
  );
}

/** A white card like `Panel`, optionally with its real title and glyph. */
export function CardBone({
  title,
  icon,
  description = 0,
  className,
  children,
}: {
  title?: string;
  icon?: IconName;
  description?: number;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div aria-hidden="true" className={cn("flex flex-col gap-4 rounded-xl bg-card py-4 ring-1 ring-foreground/[0.07] md:gap-5 md:py-5", className)}>
      {(title || description > 0) && (
        <div className="flex flex-col gap-2 px-4 md:px-5">
          {title ? (
            <p className="flex items-center gap-2.5 text-sm font-semibold tracking-tight">
              {icon && <IconTile name={icon} />}
              {title}
            </p>
          ) : (
            <Bone className="h-4 w-40" />
          )}
          {Array.from({ length: description }, (_, i) => (
            <Bone key={i} className={cn("h-3", i === description - 1 ? "w-1/2" : "w-11/12")} />
          ))}
        </div>
      )}
      {children && <div className="flex flex-col gap-3 px-4 md:px-5">{children}</div>}
    </div>
  );
}

/** Search field, filter chips and a row of buttons: the list toolbars. */
export function ToolbarBone({ chips = 4, buttons = 2, select }: { chips?: number; buttons?: number; select?: boolean }) {
  return (
    <div aria-hidden="true" className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center">
      <Bone className="h-11 w-full rounded-full md:h-9 md:w-56 2xl:w-72" />
      <div className="flex h-12 gap-1 overflow-hidden rounded-full bg-muted p-0.5 md:h-9 md:p-1">
        {Array.from({ length: chips }, (_, i) => (
          <Bone key={i} className={cn("h-full rounded-full", i === 0 ? "w-20 bg-card" : "w-18")} />
        ))}
      </div>
      {select && <Bone className="h-11 w-full rounded-full md:h-9 md:w-40" />}
      <div className="flex gap-2 md:ml-auto">
        {Array.from({ length: buttons }, (_, i) => (
          <Bone key={i} className={cn("h-11 rounded-full md:h-9", i === buttons - 1 ? "flex-1 md:w-36 md:flex-none" : "w-20")} />
        ))}
      </div>
    </div>
  );
}

/** Row cards on phones (initials, name with a pill, a line or two), table rows on wider screens. */
export function RowsBone({ rows = 6, lines = 2, footerEvery = 0 }: { rows?: number; lines?: number; footerEvery?: number }) {
  return (
    <>
      <ul aria-hidden="true" className="flex flex-col gap-2 md:hidden">
        {Array.from({ length: rows }, (_, i) => (
          <li key={i} className="flex flex-col rounded-xl bg-card ring-1 ring-foreground/8">
            <div className="flex items-center gap-3 px-4 pt-3.5 pb-3">
              <Bone className="size-10 shrink-0 rounded-full" />
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="flex items-center justify-between gap-3">
                  <Bone className={cn("h-4", i % 3 === 1 ? "w-28" : "w-40")} />
                  <Bone className="h-5 w-16 rounded-full" />
                </div>
                <Bone className="h-3 w-3/5" />
              </div>
            </div>
            <div className="flex flex-col gap-2 px-4 pb-3.5">
              {Array.from({ length: Math.max(1, lines - 1) }, (_, j) => (
                <Bone key={j} className={cn("h-3", j === lines - 2 ? "w-1/2" : "w-4/5")} />
              ))}
            </div>
            {footerEvery > 0 && i % footerEvery === 0 && (
              <div className="flex h-12 items-center justify-between border-t border-foreground/6 pr-2 pl-4">
                <Bone className="h-3 w-24" />
                <Bone className="h-8 w-28 rounded-full" />
              </div>
            )}
          </li>
        ))}
      </ul>
      <div aria-hidden="true" className="hidden overflow-hidden rounded-xl bg-card ring-1 ring-foreground/[0.07] md:block">
        <div className="flex h-10 items-center gap-6 border-b px-4">
          {["w-1/4", "w-1/6", "w-1/8", "w-1/5"].map((w) => (
            <Bone key={w} className={cn("h-2.5", w)} />
          ))}
        </div>
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex h-14 items-center gap-6 border-b px-4 last:border-0">
            <Bone className="size-8 shrink-0 rounded-full" />
            <Bone className={cn("h-3.5", i % 2 ? "w-40" : "w-52")} />
            <Bone className="h-3 w-24" />
            <Bone className="ml-auto h-5 w-16 rounded-full" />
          </div>
        ))}
      </div>
    </>
  );
}

/** A grid of headline numbers on glyph tiles (Hostia, Ubytovanie). */
export function FactsBone({ n = 5 }: { n?: number }) {
  return (
    <div aria-hidden="true" className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-5">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="flex items-center gap-3 py-1">
          <Bone className="size-9 shrink-0 rounded-lg" />
          <div className="flex flex-col gap-1.5">
            <Bone className="h-6 w-10" />
            <Bone className="h-2.5 w-16" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Thin label/value lines inside a card. */
export function LinesBone({ n = 3, tall }: { n?: number; tall?: boolean }) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className={cn("flex items-center gap-3", tall ? "min-h-12" : "min-h-9")}>
          <Bone className="size-8 shrink-0 rounded-full" />
          <Bone className={cn("h-3", i % 2 ? "w-1/3" : "w-1/2")} />
          <Bone className="ml-auto h-3 w-10" />
        </div>
      ))}
    </>
  );
}
