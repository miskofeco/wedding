"use client";

import { useActionState } from "react";
import Link from "next/link";
import { unlockRsvp, type GateState } from "@/app/(site)/rsvp/actions";
import { art } from "@/lib/art";
import { Tint } from "./Tint";

/**
 * The code prompt in front of the RSVP form, over the page cover. The form is not rendered on the
 * server until the code is accepted; the right code sets the access cookie and reopens /rsvp.
 * Works without JavaScript (a plain form post to the server action).
 */
export function RsvpGate({ available }: { available: boolean }) {
  const [state, action, pending] = useActionState<GateState, FormData>(unlockRsvp, {});
  return (
    <div className="gate" role="dialog" aria-modal="true" aria-labelledby="gate-title" aria-describedby="gate-hint">
      <div className="gate__card">
        <Tint className="sticker gate__art" src={art("sealed-envelope", "black")} c="peony" c2="butter" eager reveal={false} />
        <p className="gate__kicker">Len pre pozvaných</p>
        <h2 className="gate__title" id="gate-title">
          Kód z&nbsp;pozvánky
        </h2>
        <p className="field__hint" id="gate-hint">
          Nájdete ho na pozvánke. Na veľkých písmenách ani medzerách nezáleží.
        </p>

        {available ? (
          <form className="gate__form" action={action}>
            <label className="sr-only" htmlFor="code">
              Kód z pozvánky
            </label>
            <input
              id="code"
              name="code"
              className="code-input"
              required
              autoFocus
              autoComplete="off"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              maxLength={64}
              defaultValue={state.code}
              // remount after each attempt so the typed code comes back, ready to correct
              key={state.error ?? ""}
              aria-invalid={state.error ? true : undefined}
              aria-describedby={state.error ? "gate-error" : undefined}
            />
            {state.error && (
              <p className="field__error" id="gate-error" role="alert">
                {state.error}
              </p>
            )}
            <button className="btn btn--solid gate__btn" type="submit" disabled={pending} data-pending={pending || undefined}>
              {pending ? "Overujem…" : "Pokračovať"}
            </button>
          </form>
        ) : (
          <p className="notice" role="status">
            <strong>Odpovedať sa zatiaľ nedá online.</strong> Dajte nám, prosím, vedieť osobne alebo telefonicky.
          </p>
        )}

        <Link className="link gate__back" href="/">
          Späť na pozvánku
        </Link>
      </div>
    </div>
  );
}
