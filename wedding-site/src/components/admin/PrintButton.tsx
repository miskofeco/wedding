"use client";

import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Icon } from "./Icon";

export function PrintButton({ label = "Tlačiť", className }: { label?: string; className?: string }) {
  return (
    <Button type="button" variant="outline" onClick={() => window.print()} className={cn("adm-press", className)}>
      <Icon name="print" data-icon="inline-start" />
      {label}
    </Button>
  );
}
