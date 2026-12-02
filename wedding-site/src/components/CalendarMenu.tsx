import type { CSSProperties } from "react";
import { googleCalendarUrl } from "@/lib/calendar";
import { getSiteContent } from "@/lib/content";
import { CalendarButtons, ICS_FILE, ICS_HREF } from "./CalendarButtons";
import { Disclosure } from "./Disclosure";

/** The butter „Pridať do kalendára“ disclosure: Google, Apple and an .ics for the rest. */
export async function CalendarMenu({ className, style }: { className?: string; style?: CSSProperties }) {
  const calendarUrl = googleCalendarUrl(await getSiteContent());
  return (
    <Disclosure className={["cal", className].filter(Boolean).join(" ")} style={style}>
      <summary className="btn cal__toggle">Pridať do kalendára</summary>
      <div className="cal__drop">
        <div className="cal__menu">
          <CalendarButtons googleUrl={calendarUrl} />
        </div>
        <a className="cal__other" href={ICS_HREF} download={ICS_FILE}>
          Outlook a&nbsp;iné kalendáre (.ics)
        </a>
      </div>
    </Disclosure>
  );
}
