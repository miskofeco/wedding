import { cn } from "cn";
import { ALLERGEN_LABEL, NEED_LABEL, OTHER_LABEL, type Allergen, type Diet, type Menu, type Need } from "@/lib/diet";
import { Icon, type IconName } from "./Icon";

export const MENU_ICON: Record<Menu, IconName> = { standard: "dish", vegetarian: "vegetarian", vegan: "vegan" };
export const NEED_ICON: Record<Need, IconName> = { gluten: "noGluten", lactose: "noLactose" };
export const ALLERGEN_ICON: Record<Allergen, IconName> = {
  nuts: "noNuts",
  peanuts: "noNuts",
  fish: "noFish",
  seafood: "noFish",
  eggs: "noEggs",
  milk: "noLactose",
  soy: "warning",
  sesame: "warning",
  celery: "warning",
  mustard: "warning",
};
/** The ramp colour of each main course, for the bar and the dots beside it. */
export const MENU_FILL: Record<Menu, string> = { standard: "bg-menu-standard", vegetarian: "bg-menu-vegetarian", vegan: "bg-menu-vegan" };

export type MarkTone = "plant" | "gluten" | "lactose" | "alert" | "other";
/** The tint of each kind of mark, shared with the dining overview's icon tiles. */
export const MARK_TONE: Record<MarkTone, string> = {
  plant: "bg-coming-soft",
  gluten: "bg-waiting-soft",
  lactose: "bg-info-soft",
  alert: "bg-declined-soft",
  other: "bg-neutral-soft",
};

/** One mark: a tinted pill with a glyph and a word, so colour is never the only cue. Keeps an outline on paper; 12px on phones. */
export function Mark({ tone, icon, children, className }: { tone: MarkTone; icon: IconName; children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1 rounded-full pr-2 pl-1.5 text-[0.6875rem] font-medium whitespace-nowrap text-foreground phone:text-xs print:h-auto print:py-px print:ring-1 print:ring-foreground/40",
        MARK_TONE[tone],
        tone === "alert" && "font-semibold",
        className,
      )}
    >
      <Icon name={icon} size={14} />
      {children}
    </span>
  );
}

/**
 * What one person's note means for the kitchen: a plant menu, adjustments, named allergens,
 * a warning when it looks like an allergy with nothing named, and „iná požiadavka“.
 * The standard menu shows nothing; the full note is always written beside the marks.
 */
export function DietMarks({ diet, className }: { diet: Diet; className?: string }) {
  if (!diet.noted) return null;
  const unnamedAlert = diet.alert && diet.allergens.length === 0 && diet.needs.length === 0;
  return (
    <span className={cn("flex flex-wrap items-center gap-1", className)}>
      {unnamedAlert && (
        <Mark tone="alert" icon="warning">
          alergia
        </Mark>
      )}
      {diet.allergens.map((a) => (
        <Mark key={a} tone="alert" icon={ALLERGEN_ICON[a]}>
          <span className="sr-only">alergén: </span>
          {ALLERGEN_LABEL[a]}
        </Mark>
      ))}
      {diet.menu !== "standard" && (
        <Mark tone="plant" icon={MENU_ICON[diet.menu]}>
          {diet.menu === "vegan" ? "vegánska" : "vegetariánska"}
        </Mark>
      )}
      {diet.needs.map((n) => (
        <Mark key={n} tone={n === "gluten" ? "gluten" : "lactose"} icon={NEED_ICON[n]}>
          {NEED_LABEL[n].toLowerCase()}
        </Mark>
      ))}
      {diet.other && (
        <Mark tone="other" icon="message">
          {OTHER_LABEL.toLowerCase()}
        </Mark>
      )}
    </span>
  );
}
