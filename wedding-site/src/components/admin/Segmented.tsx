"use client";

import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { cn } from "cn";

/**
 * Slides one shared „on“ pill between a group's options instead of switching each option's
 * own background: the group draws it as its `before:` layer (see `pillTrack`) from
 * --pill-x/y/w/h, measured here from the option matching `selector`. Until the first
 * measurement the options keep their own active background, and the first placement
 * doesn't animate, so nothing slides in from the corner. `key` is the current choice.
 * It re-measures after every render and whenever an option resizes: a count that changes
 * or a chip that leaves shifts the active one without a new choice.
 */
export function useSlidingPill(ref: RefObject<HTMLElement | null>, selector: string, key: unknown) {
  const last = useRef(key);
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const place = () => {
      const el = root.querySelector<HTMLElement>(selector);
      if (!el) {
        delete root.dataset.pill;
        return;
      }
      root.style.setProperty("--pill-x", `${el.offsetLeft}px`);
      root.style.setProperty("--pill-y", `${el.offsetTop}px`);
      root.style.setProperty("--pill-w", `${el.offsetWidth}px`);
      root.style.setProperty("--pill-h", `${el.offsetHeight}px`);
    };
    // Placed before and now a different choice: it moves from here on. The first placement only appears.
    if (!root.dataset.pill) root.dataset.pill = "still";
    else if (last.current !== key) root.dataset.pill = "move";
    last.current = key;
    place();
    const ro = new ResizeObserver(place);
    ro.observe(root);
    for (const el of root.children) ro.observe(el);
    return () => ro.disconnect();
  });
}

/** The track's classes for `useSlidingPill`: positioned, with the pill drawn under the options. */
export const pillTrack =
  "relative before:pointer-events-none before:absolute before:top-0 before:left-0 before:hidden before:h-(--pill-h) before:w-(--pill-w) before:translate-x-(--pill-x) before:translate-y-(--pill-y) before:rounded-full before:bg-card before:shadow-[0_1px_2px_rgb(17_17_17/0.08),0_0_0_0.5px_rgb(17_17_17/0.06)] data-pill:before:block data-[pill=move]:before:transition-[translate,width,height] data-[pill=move]:before:duration-(--adm-dur-state) data-[pill=move]:before:ease-(--adm-ease-out) motion-reduce:before:transition-none";

/**
 * A choice of two to four options drawn like a shadcn ToggleGroup, but built on
 * native radios so it posts with the form (Radix toggles don't).
 */
export function Segmented<V extends string>({
  name,
  options,
  value,
  defaultValue,
  onChange,
  label,
  className,
}: {
  name: string;
  options: readonly { value: V; label: string }[];
  value?: V;
  defaultValue?: V;
  onChange?: (v: V) => void;
  /** Names the choice for screen readers when no visible label does. */
  label?: string;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // An uncontrolled group still needs to know its choice to move the pill.
  const [picked, setPicked] = useState(defaultValue);
  useSlidingPill(ref, "label:has(input:checked)", value ?? picked);
  return (
    <div
      ref={ref}
      role={label ? "radiogroup" : undefined}
      aria-label={label}
      onChange={(e) => setPicked((e.target as HTMLInputElement).value as V)}
      className={cn("group/seg inline-flex w-fit flex-wrap gap-0.5 rounded-full bg-muted p-1 touch:p-0.5 phone:p-0.5", pillTrack, className)}
    >
      {options.map((o) => (
        <label
          key={o.value}
          className="adm-seg__opt relative inline-flex h-7 cursor-pointer items-center rounded-full px-3 text-[0.8125rem] font-medium text-muted-foreground transition-colors hover:text-foreground has-checked:bg-card has-checked:text-foreground has-checked:shadow-xs has-focus-visible:ring-2 has-focus-visible:ring-ring group-data-pill/seg:has-checked:bg-transparent group-data-pill/seg:has-checked:shadow-none"
        >
          <input
            type="radio"
            className="sr-only"
            name={name}
            value={o.value}
            {...(value !== undefined
              ? { checked: value === o.value, onChange: () => onChange?.(o.value) }
              : { defaultChecked: defaultValue === o.value })}
          />
          {o.label}
        </label>
      ))}
    </div>
  );
}
