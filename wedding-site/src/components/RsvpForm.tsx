"use client";

import { useActionState, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { submitRsvp } from "@/app/(site)/rsvp/actions";
import { stays } from "@/content";
import { art } from "@/lib/art";
import { tie } from "@/lib/format";
import { initialRsvpState, LIMITS, type Field, type RsvpState } from "@/lib/rsvp";
import { AppleLogo, GoogleLogo } from "./CalendarLogos";
import { InfoTip, KidPick } from "./KidPick";
import { Tint } from "./Tint";

function FieldError({ id, state }: { id: Field; state: RsvpState }) {
  const message = state.errors[id];
  if (!message) return null;
  return (
    <p className="field__error" id={`${id}-error`}>
      {message}
    </p>
  );
}

const described = (id: Field, state: RsvpState, hint?: string) =>
  [state.errors[id] ? `${id}-error` : null, hint].filter(Boolean).join(" ") || undefined;

// One key per answer, made in the browser: a retry of the same answer sends the same key, so the
// Sheet stores it once. A new key after "sent", so a second household on this device is a new answer.
let answerKey: string | null = null;
const keyStore = {
  subscribe: () => () => {},
  get: () => (answerKey ??= globalThis.crypto?.randomUUID?.() ?? ""),
  // The static page is shared by every guest, so the server never renders a key.
  server: () => "",
  renew: () => {
    answerKey = null;
  },
};

/** 1 osoba, 2–4 osoby, 5 osôb */
const persons = (n: number) => (n === 1 ? "osoba" : n >= 2 && n <= 4 ? "osoby" : "osôb");

/** Number input with − and + buttons. Without JavaScript the input alone still works. */
function GuestsField({ state, value, onChange }: { state: RsvpState; value: string; onChange: (v: string) => void }) {
  const n = Number.parseInt(value, 10);
  const valid = Number.isInteger(n);
  const step = (by: number) => onChange(String(Math.min(LIMITS.guestsMax, Math.max(1, (valid ? n : 1) + by))));
  return (
    <div className="stepper">
      <button type="button" className="stepper__btn" onClick={() => step(-1)} disabled={valid && n <= 1} aria-label="O jednu osobu menej">
        −
      </button>
      <input
        id="guests"
        name="guests"
        type="number"
        inputMode="numeric"
        min={1}
        max={LIMITS.guestsMax}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={state.errors.guests ? true : undefined}
        aria-describedby={described("guests", state, "guests-unit")}
      />
      <button type="button" className="stepper__btn" onClick={() => step(1)} disabled={valid && n >= LIMITS.guestsMax} aria-label="O jednu osobu viac">
        +
      </button>
      <span className="stepper__unit" id="guests-unit">
        {valid && n >= 1 ? persons(n) : "osoby"}, aj s&nbsp;vami
      </span>
    </div>
  );
}

/**
 * One required name per guest, each with an adult / child choice. The first place is the
 * respondent (from step 1); answers typed for places that are removed come back if the count goes up again.
 */
function PartyNames({
  state,
  count,
  you,
  names,
  setNames,
}: {
  state: RsvpState;
  count: number;
  you: string;
  /** Names of guests 2…10, kept for places that are removed. */
  names: string[];
  setNames: (update: (all: string[]) => string[]) => void;
}) {
  const [kids, setKids] = useState(() =>
    Array.from({ length: LIMITS.guestsMax - 1 }, (_, i) => state.values[`kid-${i + 2}`] === "kid"),
  );
  return (
    <ol className="party" aria-describedby="party-hint">
      <li className="party__row party__row--you">
        <span className="party__num" aria-hidden="true">
          1
        </span>
        <span className="party__you">
          {you.trim() || "Vaše meno z prvého kroku"} <span className="party__tag">vy</span>
        </span>
      </li>
      {names.slice(0, Math.max(0, count - 1)).map((value, i) => {
        const field = `party-${i + 2}` as const;
        return (
          <li className="party__row" key={field}>
            <label className="party__num" htmlFor={field}>
              <span className="sr-only">Meno a priezvisko {i + 2}. hosťa</span>
              <span aria-hidden="true">{i + 2}</span>
            </label>
            <div className="party__field">
              <input
                id={field}
                name="party"
                required
                autoComplete="off"
                maxLength={LIMITS.name}
                value={value}
                onChange={(e) => setNames((all) => all.map((n, j) => (j === i ? e.target.value : n)))}
                aria-invalid={state.errors[field] ? true : undefined}
                aria-describedby={described(field, state)}
              />
              <KidPick
                field={`kid-${i + 2}`}
                value={kids[i]}
                onChange={(kid) => setKids((all) => all.map((k, j) => (j === i ? kid : k)))}
                guest={value.trim() || `${i + 2}. hosť`}
              />
              <FieldError id={field} state={state} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}

const DIETS = ["vegetariánska", "vegánska", "bezlepková", "bez laktózy"] as const;

const items = (text: string) =>
  text
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

/** Quick chips that add or remove a common diet, above one line of free text. */
function DietField({ state, n, guest }: { state: RsvpState; n: number; guest: string }) {
  const field = `diet-${n}` as const;
  const [text, setText] = useState(state.values[field] ?? "");
  const has = (d: string) => items(text).some((i) => i.toLowerCase() === d);
  const toggle = (d: string) =>
    setText((t) => (has(d) ? items(t).filter((i) => i.toLowerCase() !== d) : [...items(t), d]).join(", "));
  return (
    <div className="diet__field">
      <div className="chips" role="group" aria-label={`Časté možnosti: ${guest}`}>
        {DIETS.map((d) => (
          <button key={d} type="button" className="chip" aria-pressed={has(d)} onClick={() => toggle(d)}>
            {d}
          </button>
        ))}
      </div>
      <input
        id={field}
        name={field}
        autoComplete="off"
        maxLength={LIMITS.diet}
        placeholder="Napríklad alergia na orechy"
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-invalid={state.errors[field] ? true : undefined}
        aria-describedby={described(field, state)}
      />
      <FieldError id={field} state={state} />
    </div>
  );
}

/**
 * One diet field per person coming, the respondent first. Each guest carries the same numbered badge
 * as in the guest list above, so it is clear whose note this is. With one person the step heading is the label.
 */
function DietList({ state, people }: { state: RsvpState; people: string[] }) {
  const several = people.length > 1;
  return (
    <ol className={several ? "diet" : "diet diet--one"}>
      {people.map((guest, i) => (
        <li className={i === 0 ? "diet__row diet__row--you" : "diet__row"} key={i}>
          {several && (
            <span className="party__num diet__num" aria-hidden="true">
              {i + 1}
            </span>
          )}
          <div className="diet__body">
            {several && (
              <label className="diet__who" htmlFor={`diet-${i + 1}`}>
                {i === 0 ? (
                  <>
                    {guest || "Vy"}
                    {guest && <span className="party__tag">vy</span>}
                  </>
                ) : (
                  guest
                )}
              </label>
            )}
            <DietField state={state} n={i + 1} guest={guest || "vy"} />
          </div>
        </li>
      ))}
    </ol>
  );
}

/** The guesthouse held for the guests (the stay marked `reserved`), if there is one. */
const held = stays.find((s) => s.reserved);
/** Rough price the couple gave; the guesthouse's own price list is not final yet. */
const HELD_PRICE = "približne 30\u00A0€ za osobu";

/** Non-binding yes / no about the held guesthouse. Optional: neither radio is picked at first. */
function StayStep({ state }: { state: RsvpState }) {
  if (!held) return null;
  const km = typeof held.distanceKm === "number" ? `, ${held.distanceKm.toLocaleString("sk-SK")}\u00A0km od stodoly` : "";
  return (
    <li className="step step--coming">
      <fieldset className="step__set" aria-describedby="stay-hint">
        <legend className="step__title">
          <h2 className="step__heading">Prespíte v&nbsp;penzióne?</h2>
        </legend>
        <p className="field__hint" id="stay-hint">
          {tie(
            `${held.name} (${held.town}${km}) máme celý zarezervovaný pre našich hostí. Nocľah vyjde ${HELD_PRICE}. Zatiaľ len zisťujeme záujem, odpoveď vás k ničomu nezaväzuje. Nepovinné.`,
          )}
        </p>
        {typeof held.url === "string" && (
          <a className="link stay-pick__link" href={held.url} target="_blank" rel="noopener noreferrer">
            Pozrieť penzión<span className="sr-only"> (otvorí sa v novom okne)</span>
          </a>
        )}
        <div className="kidpick stay-pick" role="radiogroup" aria-label="Záujem o penzión">
          <label className="kidpick__opt">
            <input type="radio" name="stay" value="yes" defaultChecked={state.values.stay === "yes"} />
            <span>Áno, mám záujem</span>
          </label>
          <label className="kidpick__opt">
            <input type="radio" name="stay" value="no" defaultChecked={state.values.stay === "no"} />
            <span>Nie, ďakujem</span>
          </label>
        </div>
      </fieldset>
    </li>
  );
}

/** The numbered stops. Remounts with the form after each attempt, so its state starts from the echoed values. */
function FormSteps({
  state,
  pending,
  privacy,
  contact,
}: {
  state: RsvpState;
  pending: boolean;
  privacy: string;
  contact: string | null;
}) {
  const [name, setName] = useState(state.values.name ?? "");
  const [guests, setGuests] = useState(state.values.guests || "1");
  const [names, setNames] = useState(() =>
    Array.from({ length: LIMITS.guestsMax - 1 }, (_, i) => state.values[`party-${i + 2}`] ?? ""),
  );
  const n = Number.parseInt(guests, 10);
  const count = Number.isInteger(n) ? Math.min(LIMITS.guestsMax, Math.max(1, n)) : 1;
  const people = [
    name.trim(),
    ...names.slice(0, count - 1).map((g, i) => g.trim() || `${i + 2}. hosť`),
  ];
  return (
    <ol className="steps">
      <li className="step">
        <h2 className="step__heading">
          <label className="step__title" htmlFor="code">
            Kód z&nbsp;pozvánky
          </label>
        </h2>
        <p className="field__hint" id="code-hint">
          Nájdete ho na pozvánke. Na veľkých písmenách ani medzerách nezáleží.
        </p>
        <input
          id="code"
          name="code"
          className="code-input"
          required
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          maxLength={64}
          defaultValue={state.values.code}
          aria-invalid={state.errors.code ? true : undefined}
          aria-describedby={described("code", state, "code-hint")}
        />
        <FieldError id="code" state={state} />
      </li>

      <li className="step">
        <h2 className="step__heading">
          <label className="step__title" htmlFor="name">
            Ako sa voláte?
          </label>
        </h2>
        <p className="field__hint" id="name-hint">
          Meno a&nbsp;priezvisko. Ostatných z&nbsp;domácnosti dopíšete o&nbsp;dva kroky nižšie.
        </p>
        <input
          id="name"
          name="name"
          autoComplete="name"
          required
          maxLength={LIMITS.name}
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={state.errors.name ? true : undefined}
          aria-describedby={described("name", state, "name-hint")}
        />
        <FieldError id="name" state={state} />
      </li>

      <li className="step">
        <fieldset className="step__set" aria-describedby={described("attending", state)}>
          <legend className="step__title">
            <h2 className="step__heading">Budete s&nbsp;nami 29.&nbsp;mája?</h2>
          </legend>
          <div className="tiles" role="radiogroup" aria-invalid={state.errors.attending ? true : undefined}>
            <label className="tile tile--yes">
              <input
                type="radio"
                name="attending"
                value="yes"
                id="attending-yes"
                required
                defaultChecked={state.values.attending === "yes"}
              />
              <Tint className="tile__art" src={art("champagne-toast", "black")} c="butter" c2="peony" reveal={false} />
              <span className="tile__title">Áno, s radosťou</span>
              <span className="tile__note">Ďalej už len kto príde, strava a&nbsp;nocľah.</span>
            </label>
            <label className="tile tile--no">
              <input type="radio" name="attending" value="no" id="attending-no" defaultChecked={state.values.attending === "no"} />
              <Tint className="tile__art" src={art("ranunculus-bouquet", "black")} c="linen" c2="butter" reveal={false} />
              <span className="tile__title">Žiaľ, tentoraz nie</span>
              <span className="tile__note">Pošlite nám aspoň pár slov.</span>
            </label>
          </div>
        </fieldset>
        <FieldError id="attending" state={state} />
      </li>

      <li className="step step--coming">
        <h2 className="step__heading">
          <label className="step__title" htmlFor="guests">
            Koľko vás príde?
          </label>
        </h2>
        <GuestsField state={state} value={guests} onChange={setGuests} />
        <FieldError id="guests" state={state} />
        <p className="field__hint" id="party-hint">
          Ak prídete viacerí, dopíšte, prosím, meno a&nbsp;priezvisko každého hosťa a&nbsp;označte, či ide o&nbsp;dieťa.{" "}
          <InfoTip label="Prečo sa pýtame, či ide o dieťa">
            Pomôže nám to pri zasadacom poriadku a&nbsp;pri plánovaní veľkosti porcií.
          </InfoTip>
        </p>
        <PartyNames state={state} count={count} you={name} names={names} setNames={setNames} />
      </li>

      <li className="step step--coming">
        <h2 className="step__heading">
          {count === 1 ? (
            <label className="step__title" htmlFor="diet-1">
              Niečo, čo nejete?
            </label>
          ) : (
            <span className="step__title">Niečo, čo nejete?</span>
          )}
        </h2>
        <p className="field__hint">
          {count === 1
            ? "Vyberte alebo dopíšte, napríklad alergiu. Nepovinné."
            : "Pri každom hosťovi vyberte alebo dopíšte, napríklad alergiu. Nepovinné."}
        </p>
        <DietList state={state} people={people} />
      </li>

      <StayStep state={state} />

      <li className="step" id="odkaz">
        <h2 className="step__heading">
          <label className="step__title" htmlFor="sprava">
            Chcete nám niečo odkázať?
          </label>
        </h2>
        <p className="field__hint" id="message-hint">
          Otázka, prianie alebo čokoľvek, čo by sme mali vedieť. Nepovinné.
        </p>
        <textarea
          id="sprava"
          name="message"
          rows={4}
          maxLength={LIMITS.message}
          defaultValue={state.values.message}
          aria-describedby={described("message", state, "message-hint")}
        />
        <FieldError id="message" state={state} />
      </li>

      <li className="step step--send">
        {/* Honeypot for bots: hidden from people and assistive technology. Its name and label match
            nothing browsers or password managers autofill, so a guest's autofill never trips it. */}
        <div className="hp" aria-hidden="true">
          <label htmlFor="hp_note">Nechajte prázdne</label>
          <input id="hp_note" name="hp_note" tabIndex={-1} autoComplete="off" />
        </div>
        <button className="btn btn--solid btn--send" type="submit" disabled={pending} data-pending={pending || undefined}>
          {pending ? "Odosielam…" : "Odoslať odpoveď"}
        </button>
        <p className="field__hint">
          {tie(
            `${privacy} ${
              contact
                ? `Ak chcete niečo opraviť alebo vymazať skôr, napíšte nám: ${contact}.`
                : "Ak chcete niečo opraviť alebo vymazať skôr, dajte nám vedieť."
            }`,
          )}
        </p>
      </li>
    </ol>
  );
}

interface RsvpFormProps {
  contact: string | null;
  /** Google Calendar link for the thank-you screen (built on the server). */
  calendarUrl: string;
  /** Who sees the answer, where it is kept and when it is deleted. */
  privacy: string;
}

export function RsvpForm({ contact, calendarUrl, privacy }: RsvpFormProps) {
  const [state, action, pending] = useActionState(submitRsvp, initialRsvpState);
  const submission = useSyncExternalStore(keyStore.subscribe, keyStore.get, keyStore.server);
  const v = state.values;
  const form = useRef<HTMLFormElement>(null);
  const notice = useRef<HTMLDivElement>(null);
  const done = useRef<HTMLHeadingElement>(null);

  // After each attempt, take the guest to what needs their attention.
  useEffect(() => {
    if (state.status === "invalid") {
      const first = form.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
      (first?.matches("input, textarea") ? first : first?.querySelector<HTMLElement>("input"))?.focus();
    }
    else if (state.status === "failed" || state.status === "unavailable") notice.current?.focus();
    else if (state.status === "sent" || state.status === "closed") {
      if (state.status === "sent") keyStore.renew();
      done.current?.focus();
    }
  }, [state]);

  if (state.status === "sent") {
    const coming = v.attending === "yes";
    return (
      <div className={`reply-end${coming ? " reply-end--yes" : ""}`} role="status">
        <Tint
          className="reply-end__art"
          src={coming ? art("dance-twirl", "black") : art("ranunculus-bouquet", "black")}
          c={coming ? "peony" : "linen"}
          c2="butter"
          reveal={false}
        />
        <h2 ref={done} tabIndex={-1}>
          {coming ? "Ďakujeme, tešíme sa na vás!" : "Ďakujeme, že ste nám dali vedieť."}
        </h2>
        <p className="lead">
          {coming
            ? "Vašu odpoveď sme dostali. Uložte si dátum do kalendára, nech vás 29.\u00A0máj nezaskočí."
            : "Vašu odpoveď sme dostali. Budete nám chýbať a\u00A0pripijeme si aj na vás."}
        </p>
        {coming && (
          <div className="reply-end__cal">
            <a className="btn cal__btn cal__btn--google" href={calendarUrl} target="_blank" rel="noopener noreferrer">
              <GoogleLogo />
              Google Kalendár<span className="sr-only"> (otvorí sa v novom okne)</span>
            </a>
            <a className="btn cal__btn cal__btn--apple" href="/svadba.ics" download="svadba-barbora-michal.ics">
              <AppleLogo />
              Apple a&nbsp;iné kalendáre
            </a>
          </div>
        )}
        <p className="reply-end__links">
          {coming ? (
            <>
              <Link className="link" href="/#program">
                Pozrieť program
              </Link>
              <Link className="link" href="/#ubytovanie">
                Kde prespať
              </Link>
              <Link className="link" href="/#otazky">
                Časté otázky
              </Link>
            </>
          ) : (
            <Link className="link" href="/">
              Späť na pozvánku
            </Link>
          )}
        </p>
        <p className="field__hint">
          {contact ? `Ak sa niečo zmení, napíšte nám: ${contact}.` : "Ak sa niečo zmení, dajte nám, prosím, vedieť."}
        </p>
      </div>
    );
  }

  if (state.status === "closed") {
    return (
      <div className="reply-end" role="status">
        <h2 ref={done} tabIndex={-1}>
          Termín na odpoveď už uplynul.
        </h2>
        <p className="lead">{contact ? `Ozvite sa nám, prosím, priamo: ${contact}.` : "Ozvite sa nám, prosím, priamo."}</p>
      </div>
    );
  }

  return (
    // key: remount with the echoed values after each attempt, so nothing typed is lost
    <form ref={form} className="rsvp-form" action={action} key={JSON.stringify(v)} noValidate>
      {(state.status === "unavailable" || state.status === "failed" || state.status === "invalid") && (
        <div className="notice" role="alert" ref={notice} tabIndex={-1}>
          {state.status === "invalid" && <p>Ešte chvíľku: skontrolujte, prosím, označené kroky.</p>}
          {state.status === "unavailable" && (
            <p>
              <strong>Odpoveď sa zatiaľ nedá odoslať online, vašu odpoveď sme nedostali.</strong>{" "}
              {contact ? `Dajte nám, prosím, vedieť priamo: ${contact}.` : "Dajte nám, prosím, vedieť osobne alebo telefonicky."}
            </p>
          )}
          {state.status === "failed" && (
            <p>
              <strong>Odpoveď sa nepodarilo odoslať.</strong> Skúste to, prosím, o&nbsp;chvíľu znova
              {contact ? ` alebo nám napíšte priamo: ${contact}.` : "."}
            </p>
          )}
        </div>
      )}

      <input type="hidden" name="submission" value={submission} />
      <FormSteps state={state} pending={pending} privacy={privacy} contact={contact} />
    </form>
  );
}
