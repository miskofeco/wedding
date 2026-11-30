"use client";

import { Button } from "@/components/ui/button";
import { Icon } from "./Icon";

export function PrintButton({ label = "Tlačiť" }: { label?: string }) {
  return (
    <Button type="button" variant="outline" onClick={() => window.print()}>
      <Icon name="print" data-icon="inline-start" />
      {label}
    </Button>
  );
}
