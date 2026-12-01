import { cn } from "@/lib/utils";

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
  return (
    <div role={label ? "radiogroup" : undefined} aria-label={label} className={cn("inline-flex w-fit flex-wrap gap-0.5 rounded-md bg-muted p-0.5", className)}>
      {options.map((o) => (
        <label
          key={o.value}
          className="adm-seg__opt relative inline-flex h-6 cursor-pointer items-center rounded-sm px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground has-checked:bg-card has-checked:text-foreground has-checked:shadow-xs has-focus-visible:ring-2 has-focus-visible:ring-ring"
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
