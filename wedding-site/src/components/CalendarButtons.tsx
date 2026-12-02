import { AppleLogo, GoogleLogo } from "./CalendarLogos";

/** The wedding as a calendar file (app/svadba.ics) and the name it is saved under. */
export const ICS_HREF = "/svadba.ics";
export const ICS_FILE = "svadba-barbora-michal.ics";

/** Google opens a prefilled event; Apple (and any other app) gets the .ics. Server- and client-safe. */
export function CalendarButtons({ googleUrl }: { googleUrl: string }) {
  return (
    <>
      <a className="btn cal__btn cal__btn--google" href={googleUrl} target="_blank" rel="noopener noreferrer">
        <GoogleLogo />
        Google Kalendár<span className="sr-only"> (otvorí sa v novom okne)</span>
      </a>
      <a className="btn cal__btn cal__btn--apple" href={ICS_HREF} download={ICS_FILE}>
        <AppleLogo />
        Apple Kalendár
      </a>
    </>
  );
}
