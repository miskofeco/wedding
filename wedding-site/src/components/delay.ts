import type { CSSProperties } from "react";

/** The `--d` reveal delay that motion.css reads, in ms after the element's group comes into view. */
export const delay = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;
