"use client";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Icon } from "./Icon";

/** Every way the guests page leaves the screen, in one menu: paper and the spreadsheet files. */
export function ExportMenu() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {/* asChild hands the trigger its own data-slot, so the button rules for taps and press are added here. */}
        <Button variant="outline" className="adm-noprint adm-press max-md:min-h-11">
          <Icon name="download" data-icon="inline-start" />
          Exportovať
          <Icon name="chevronDown" data-icon="inline-end" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {/* Print once the menu has closed and released the page, or the dialog captures the open menu. */}
        <DropdownMenuItem className="max-md:min-h-11" onSelect={() => window.setTimeout(() => window.print(), 150)}>
          <Icon name="print" />
          Vytlačiť túto stránku
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Tabuľka CSV (Excel)</DropdownMenuLabel>
          {[
            { href: "/admin/export/hostia", label: "Všetci hostia", icon: "people" as const },
            { href: "/admin/export/kuchyna", label: "Pre kuchyňu", icon: "cutlery" as const },
            { href: "/admin/export/penzion", label: "Záujem o penzión", icon: "bed" as const },
          ].map((x) => (
            <DropdownMenuItem key={x.href} asChild className="max-md:min-h-11">
              <a href={x.href} download>
                <Icon name={x.icon} />
                {x.label}
              </a>
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
