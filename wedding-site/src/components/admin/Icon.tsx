// The admin's icons: Hugeicons (free stroke set, MIT), named by what they mean here,
// so a page asks for „answers“, not for a library glyph. 20 px, 1.6 px strokes.
import {
  Add01Icon,
  Alert02Icon,
  ArrowDown01Icon,
  ArrowDown02Icon,
  ArrowReloadHorizontalIcon,
  ArrowRight01Icon,
  ArrowUp02Icon,
  ArrowUpDownIcon,
  BedDoubleIcon,
  BubbleChatIcon,
  Calendar03Icon,
  Call02Icon,
  Cancel01Icon,
  ChartBarStackedIcon,
  ChartLineData01Icon,
  CheckListIcon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  Comment01Icon,
  Copy01Icon,
  DashboardSquare01Icon,
  Delete02Icon,
  Download01Icon,
  File01Icon,
  Globe02Icon,
  Home01Icon,
  KidIcon,
  Leaf01Icon,
  LinkSquare02Icon,
  Loading03Icon,
  Logout01Icon,
  Mail01Icon,
  MinusSignIcon,
  Notification01Icon,
  PencilEdit02Icon,
  PieChartIcon,
  PrinterIcon,
  Search01Icon,
  SidebarLeftIcon,
  SpoonAndKnifeIcon,
  Table01Icon,
  Tick02Icon,
  Undo02Icon,
  UserGroupIcon,
  UserIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";

const icons = {
  overview: DashboardSquare01Icon,
  answers: BubbleChatIcon,
  invites: Mail01Icon,
  people: UserGroupIcon,
  content: File01Icon,
  search: Search01Icon,
  plus: Add01Icon,
  minus: MinusSignIcon,
  download: Download01Icon,
  print: PrinterIcon,
  copy: Copy01Icon,
  close: Cancel01Icon,
  edit: PencilEdit02Icon,
  trash: Delete02Icon,
  up: ArrowUp02Icon,
  down: ArrowDown02Icon,
  sync: ArrowReloadHorizontalIcon,
  external: LinkSquare02Icon,
  logout: Logout01Icon,
  bell: Notification01Icon,
  message: Comment01Icon,
  check: Tick02Icon,
  warning: Alert02Icon,
  sheet: Table01Icon,
  sort: ArrowUpDownIcon,
  chevron: ArrowRight01Icon,
  phone: Call02Icon,
  calendar: Calendar03Icon,
  globe: Globe02Icon,
  undo: Undo02Icon,
  chevronDown: ArrowDown01Icon,
  loader: Loading03Icon,
  panel: SidebarLeftIcon,
  adult: UserIcon,
  child: KidIcon,
  cutlery: SpoonAndKnifeIcon,
  leaf: Leaf01Icon,
  bed: BedDoubleIcon,
  clock: Clock01Icon,
  checkCircle: CheckmarkCircle02Icon,
  trend: ChartLineData01Icon,
  pie: PieChartIcon,
  bars: ChartBarStackedIcon,
  checklist: CheckListIcon,
  home: Home01Icon,
} satisfies Record<string, IconSvgElement>;

export type IconName = keyof typeof icons;

export function Icon({ name, size = 20, className, ...rest }: { name: IconName; size?: number } & Omit<React.ComponentProps<"svg">, "name" | "ref" | "strokeWidth">) {
  return (
    <HugeiconsIcon
      icon={icons[name]}
      size={size}
      strokeWidth={1.6}
      aria-hidden={rest.role ? undefined : true}
      focusable="false"
      {...rest}
      className={className ? `adm-icon ${className}` : "adm-icon"}
    />
  );
}
