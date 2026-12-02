"use client";

import { useActionState, useEffect, useId, useState } from "react";
import { resetSiteContent, retryGuestRefresh, saveSiteContent } from "@/app/admin/actions";
import { initialContentState, type ContentFormState } from "@/lib/admin";
import { guard } from "./guard";
import { art, type DrawingName } from "@/lib/art";
import type { Colour, ProgrammeEvent, Question, Request } from "@/content/types";
import {
  CONTENT_LIMITS as L,
  PICTURES,
  TINT_NAMES,
  TINTS,
  type ContentKey,
  type Details,
  type EditableContent,
  type RequestsContent,
} from "@/lib/site-content";
import { Tint } from "../Tint";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field as UiField, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatStamp } from "@/lib/format";
import { guestHref } from "@/lib/guest-url";
import { Icon } from "./Icon";
import { InlineConfirm } from "./InlineConfirm";
import { Notice } from "./PageHead";

type Errors = Partial<Record<string, string>>;
const newId = () => crypto.randomUUID().slice(0, 8);

// ---- shared pieces ----

function Field({
  label,
  path,
  errors,
  hint,
  count,
  max,
  children,
}: {
  label: string;
  path: string;
  errors: Errors;
  hint?: string;
  count?: number;
  max?: number;
  children: (props: { id: string; "aria-invalid"?: true; "aria-describedby"?: string }) => React.ReactNode;
}) {
  const id = useId();
  const error = errors[path];
  return (
    <UiField data-invalid={error ? true : undefined}>
      <div className="flex items-baseline justify-between gap-2">
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        {max !== undefined && count !== undefined && count > max * 0.7 && (
          <span className={cn("text-xs tabular-nums text-muted-foreground", count > max && "font-semibold text-destructive")}>
            {count}/{max}
          </span>
        )}
      </div>
      {children({ id, ...(error ? { "aria-invalid": true as const, "aria-describedby": `${id}-e` } : {}) })}
      {hint && !error && <FieldDescription>{hint}</FieldDescription>}
      {error && <FieldError id={`${id}-e`}>{error}</FieldError>}
    </UiField>
  );
}

function PicturePick({
  value,
  tint,
  onChange,
}: {
  value: ProgrammeEvent["drawing"];
  tint: [Colour, Colour];
  onChange: (v: ProgrammeEvent["drawing"]) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        className="flex flex-col items-center gap-1 rounded-md bg-highlight px-2 pt-2.5 pb-2 ring-1 ring-border transition-colors hover:bg-accent"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="w-24 md:w-27">
          <Tint src={art(value, "black")} c={tint[0]} c2={tint[1]} reveal={false} />
        </span>
        <span className="text-xs font-medium text-muted-foreground">Zmeniť obrázok</span>
      </button>
      {open && (
        // Fades in, so the grid reads as opening from the button rather than jumping in.
        <div className="adm-fade grid grid-cols-3 gap-1 rounded-md bg-background p-1.5" role="radiogroup" aria-label="Obrázok">
          {PICTURES.map((p) => (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={p === value}
              aria-label={PICTURE_LABEL[p as Picture] ?? "Obrázok"}
              className="grid aspect-square place-items-center rounded-sm bg-card p-1 transition-colors hover:bg-waiting-soft aria-checked:bg-coming-soft aria-checked:ring-1 aria-checked:ring-coming"
              onClick={() => (onChange(p), setOpen(false))}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={art(p, "black")} alt="" width={56} height={56} loading="lazy" className="h-auto w-full" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Drawings outside the picker: ornaments, and ones without a black version. */
type Picture = Exclude<DrawingName, "rose-border" | "rose-corner" | "couple-kiss" | "garland">;
/** What each drawing shows, for screen readers. A new drawing fails the type check until it has a name here. */
const PICTURE_LABEL: Record<Picture, string> = {
  "couple-cool": "Novomanželia v slnečných okuliaroch",
  "ranunculus-bouquet": "Kytica iskerníkov",
  church: "Kostol",
  "car-vintage": "Auto veterán",
  "champagne-toast": "Prípitok šampanským",
  "dinner-table": "Svadobná tabuľa",
  "dance-twirl": "Tanec s otočkou",
  cake: "Torta",
  "music-notes": "Noty",
  barn: "Stodola",
  "daisy-bouquet": "Kytica margarét",
  "groom-walk": "Kráčajúci ženích",
  "bride-bouquet": "Nevesta s kyticou",
  "groom-dance": "Tancujúci ženích",
  "groom-portrait": "Ženích s kvetom v ruke",
  "bride-champagne": "Nevesta so šampanským",
  "bride-stand": "Nevesta z profilu",
  camera: "Fotoaparát",
  lantern: "Lampáš so sviečkou",
  coffee: "Káva a croissant",
  "sealed-envelope": "Zapečatená obálka",
  "save-the-date": "Kalendár „Save the date“",
  "wedding-bells": "Svadobné zvony",
  polaroids: "Fotky so srdiečkami",
  confetti: "Konfety",
  sunglasses: "Okuliare v tvare sŕdc",
  "disco-ball": "Disko guľa",
  "tuxedo-jacket": "Smoking",
};

function TintPick({ value, onChange }: { value: [Colour, Colour]; onChange: (v: [Colour, Colour]) => void }) {
  const name = useId();
  return (
    <div className="flex flex-col gap-2">
      {(["Hlavná farba", "Malá škvrna"] as const).map((label, slot) => (
        <fieldset key={label} className="flex flex-wrap gap-0.5 md:gap-1.5">
          {/* The chosen colour by name, so it isn't told by the swatch alone (or by a hover title a phone never shows). */}
          <legend className="mb-1 w-full text-xs font-medium text-muted-foreground">
            {label}: <span className="text-foreground">{TINT_NAMES[value[slot]]}</span>
          </legend>
          {TINTS.map((c) => (
            /* A 44px tap area on phones around the 24px swatch. */
            <label
              key={c}
              className="group relative grid size-11 cursor-pointer place-items-center rounded-full has-focus-visible:outline-2 has-focus-visible:outline-ring md:size-6 md:has-focus-visible:outline-offset-4"
              title={TINT_NAMES[c]}
              style={{ "--c": `var(--${c})` } as React.CSSProperties}
            >
              <span
                aria-hidden="true"
                className="size-6 rounded-full bg-(--c) ring-offset-2 ring-offset-card group-has-checked:ring-2 group-has-checked:ring-foreground"
              />
              <input
                type="radio"
                className="sr-only"
                name={`${name}-${slot}`}
                checked={value[slot] === c}
                onChange={() => onChange(slot === 0 ? [c, value[1]] : [value[0], c])}
              />
              <span className="sr-only">{TINT_NAMES[c]}</span>
            </label>
          ))}
        </fieldset>
      ))}
    </div>
  );
}

/** Up, down and remove for one item of a list. */
function ItemTools({
  index,
  total,
  onMove,
  onRemove,
  label,
}: {
  index: number;
  total: number;
  onMove: (to: number) => void;
  onRemove: () => void;
  label: string;
}) {
  return (
    // Apart on touch screens, so a move never lands on the trash next to it.
    <div className="flex gap-0.5 touch:gap-2">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        disabled={index === 0}
        onClick={() => onMove(index - 1)}
        aria-label={`Posunúť vyššie: ${label}`}
      >
        <Icon name="up" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        disabled={index === total - 1}
        onClick={() => onMove(index + 1)}
        aria-label={`Posunúť nižšie: ${label}`}
      >
        <Icon name="down" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="hover:bg-destructive/10 hover:text-destructive"
        onClick={onRemove}
        aria-label={`Odstrániť: ${label}`}
      >
        <Icon name="trash" />
      </Button>
    </div>
  );
}

const move = <T,>(list: T[], from: number, to: number) => {
  const next = [...list];
  const [it] = next.splice(from, 1);
  next.splice(to, 0, it);
  return next;
};

/** Errors for items at `index` after a move or a removal no longer line up: clear them on any structural change. */
function useEditor<K extends ContentKey>(key: K, initial: EditableContent[K]) {
  const [value, setValue] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [state, action, pending] = useActionState(async (prev: ContentFormState, form: FormData) => {
    const r = await guard(() => saveSiteContent(prev, form));
    if (r.status === "saved") setSaved(JSON.parse(String(form.get("value"))));
    return r;
  }, initialContentState);
  const dirty = JSON.stringify(value) !== JSON.stringify(saved);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const errors = state.status === "invalid" ? state.errors : {};
  return { value, setValue, dirty, state, action, pending, errors, revert: () => setValue(saved) };
}

function SaveBar({
  k,
  value,
  dirty,
  pending,
  state,
  action,
  revert,
  updatedAt,
  preview,
}: {
  k: ContentKey;
  value: unknown;
  dirty: boolean;
  pending: boolean;
  state: ContentFormState;
  action: (f: FormData) => void;
  revert: () => void;
  updatedAt: string | null;
  preview: string;
}) {
  const [confirming, setConfirming] = useState(false);
  const [reset, resetAction, resetting] = useActionState(async (prev: ContentFormState, form: FormData) => {
    const r = await resetSiteContent(prev, form);
    if (r.status === "saved") setConfirming(false);
    return r;
  }, initialContentState);
  const [retry, retryAction, retrying] = useActionState(retryGuestRefresh, initialContentState);
  // The newest of a save, a reset and a retry; the reset form is gone once the content is back to the defaults.
  const latest = [state, reset, retry].reduce((a, b) => (b.at > a.at ? b : a));
  const warning = latest.status === "saved" ? latest.warning : undefined;
  const canReset = !!updatedAt && !dirty;
  return (
    // Clears the tab bar and the home indicator on phones; floats just above the page edge from lg up.
    <Card className="sticky bottom-[calc(var(--adm-tabbar-h)+var(--adm-safe-bottom)+0.5rem)] z-10 gap-2 py-2.5 shadow-lg ring-1 ring-foreground/10 lg:bottom-4">
      <CardContent className="flex flex-col gap-1.5">
        <form action={action} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="key" value={k} />
          <input type="hidden" name="value" value={JSON.stringify(value)} />
          <input type="hidden" name="updatedAt" value={updatedAt ?? ""} />
          {/* Phones keep one row: the status shares it with the save button and „Ďalšie“. */}
          <p
            className={cn("min-w-0 flex-[1_1_200px] text-xs phone:flex-[1_1_0%]", dirty ? "font-medium text-foreground" : "text-muted-foreground")}
            role="status"
          >
            {pending ? (
              "Ukladám…"
            ) : state.status === "invalid" || state.status === "error" ? (
              <span className="font-semibold text-destructive">{state.errors._ ?? state.message}</span>
            ) : dirty ? (
              "Neuložené zmeny"
            ) : warning ? (
              <span className="font-semibold text-destructive">{warning}</span>
            ) : state.status === "saved" ? (
              "Uložené. Web sa obnoví pri ďalšej návšteve."
            ) : updatedAt ? (
              `Naposledy uložené ${formatStamp(updatedAt)}`
            ) : (
              "Zobrazuje sa pôvodný obsah zo súborov webu"
            )}
          </p>
          {warning && !dirty && !pending && (
            <Button type="submit" formAction={retryAction} variant="outline" disabled={retrying}>
              <Icon name="sync" data-icon="inline-start" />
              {retrying ? "Obnovujem…" : "Obnoviť web znova"}
            </Button>
          )}
          <Button variant="ghost" asChild className="phone:hidden">
            <a href={guestHref(preview)} target="_blank" rel="noopener">
              <Icon name="external" data-icon="inline-start" />
              Pozrieť na webe
            </a>
          </Button>
          {dirty && (
            <Button type="button" variant="outline" onClick={revert} disabled={pending} className="phone:hidden">
              Zahodiť zmeny
            </Button>
          )}
          <Button type="submit" disabled={!dirty || pending}>
            {pending ? "Ukladám…" : "Uložiť a zverejniť"}
          </Button>
          {/* The menu is portaled out of this form, so its items only navigate or set state, never submit. */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              {/* asChild hands the trigger its own data-slot, so the tap size and press are added here. */}
              <Button type="button" variant="ghost" size="icon" aria-label="Ďalšie" className="adm-press hidden min-h-11 min-w-11 phone:inline-flex">
                <Icon name="more" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" side="top" className="w-60">
              <DropdownMenuItem asChild className="min-h-11">
                <a href={guestHref(preview)} target="_blank" rel="noopener">
                  <Icon name="external" />
                  Pozrieť na webe
                </a>
              </DropdownMenuItem>
              {dirty && (
                <DropdownMenuItem className="min-h-11" disabled={pending} onSelect={revert}>
                  <Icon name="close" />
                  Zahodiť zmeny
                </DropdownMenuItem>
              )}
              {canReset && (
                <DropdownMenuItem className="min-h-11" disabled={resetting} onSelect={() => setConfirming(true)}>
                  <Icon name="undo" />
                  Vrátiť na pôvodný obsah
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </form>
        {canReset &&
          (confirming ? (
            // A sibling of the save form: InlineConfirm is a form of its own.
            <InlineConfirm
              action={resetAction}
              label="Vrátiť na pôvodný obsah"
              question="Vrátiť túto časť na pôvodný obsah zo súborov? Vaše úpravy sa stratia."
              confirm="Áno, vrátiť"
              busy="Vraciam…"
              pending={resetting}
              onCancel={() => setConfirming(false)}
              footer={reset.status === "error" && <FieldError className="basis-full">{reset.message}</FieldError>}
            >
              <input type="hidden" name="key" value={k} />
            </InlineConfirm>
          ) : (
            <Button
              type="button"
              variant="link"
              size="sm"
              className="w-fit px-0 text-muted-foreground phone:hidden"
              disabled={resetting}
              onClick={() => setConfirming(true)}
            >
              <Icon name="undo" data-icon="inline-start" />
              Vrátiť na pôvodný obsah
            </Button>
          ))}
      </CardContent>
    </Card>
  );
}

// ---- programme ----

export function ProgrammeEditor({ initial, updatedAt }: { initial: ProgrammeEvent[]; updatedAt: string | null }) {
  const ed = useEditor("programme", initial);
  const items = ed.value;
  const set = (i: number, patch: Partial<ProgrammeEvent>) => ed.setValue(items.map((e, j) => (j === i ? { ...e, ...patch } : e)));

  return (
    <>
      <ol className="flex flex-col gap-3">
        {items.map((e, i) => (
          <li key={e.id}>
            <Card className="grid gap-6 px-5 md:grid-cols-[10.5rem_minmax(0,1fr)]">
              <div className="grid content-start gap-3.5 max-md:grid-cols-[7.5rem_minmax(0,1fr)]">
                <PicturePick value={e.drawing} tint={e.tint} onChange={(drawing) => set(i, { drawing })} />
                <TintPick value={e.tint} onChange={(tint) => set(i, { tint })} />
              </div>
              <FieldGroup className="gap-3.5">
                <div className="-mb-1 flex items-center justify-between gap-3">
                  <span className="font-heading text-lg font-semibold">{e.time ?? e.relativeTime ?? "Bez času"}</span>
                  <ItemTools
                    index={i}
                    total={items.length}
                    label={e.title || "chvíľa"}
                    onMove={(to) => ed.setValue(move(items, i, to))}
                    onRemove={() => ed.setValue(items.filter((_, j) => j !== i))}
                  />
                </div>
                <Field label="Názov" path={`${i}.title`} errors={ed.errors} count={e.title.length} max={L.title}>
                  {(p) => <Input className="font-semibold" {...p} value={e.title} onChange={(x) => set(i, { title: x.target.value })} />}
                </Field>
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <Field label="Čas" path={`${i}.time`} errors={ed.errors} hint="Prázdne: bez času">
                    {(p) => <Input type="time" {...p} value={e.time ?? ""} onChange={(x) => set(i, { time: x.target.value || null })} />}
                  </Field>
                  <Field label="Namiesto času" path={`${i}.relativeTime`} errors={ed.errors} hint="Napríklad „Po obrade“">
                    {(p) => (
                      <Input
                        {...p}
                        value={e.relativeTime ?? ""}
                        maxLength={L.when}
                        onChange={(x) => set(i, { relativeTime: x.target.value || undefined })}
                      />
                    )}
                  </Field>
                </div>
                <Field label="Miesto" path={`${i}.place`} errors={ed.errors} count={e.place.length} max={L.place}>
                  {(p) => <Input {...p} value={e.place} onChange={(x) => set(i, { place: x.target.value })} />}
                </Field>
                <Field label="Popis" path={`${i}.description`} errors={ed.errors} count={e.description.length} max={L.text}>
                  {(p) => <Textarea rows={2} {...p} value={e.description} onChange={(x) => set(i, { description: x.target.value })} />}
                </Field>
                {e.playlist ? (
                  <FieldSet className="gap-3.5 rounded-md bg-coming-soft/40 p-4">
                    <FieldLegend className="mb-0">Playlist pri tejto chvíli</FieldLegend>
                    <div className="grid gap-3.5 sm:grid-cols-2">
                      <Field label="Nadpis" path={`${i}.playlist.title`} errors={ed.errors}>
                        {(p) => (
                          <Input {...p} value={e.playlist!.title} onChange={(x) => set(i, { playlist: { ...e.playlist!, title: x.target.value } })} />
                        )}
                      </Field>
                      <Field label="Text tlačidla" path={`${i}.playlist.label`} errors={ed.errors}>
                        {(p) => (
                          <Input {...p} value={e.playlist!.label} onChange={(x) => set(i, { playlist: { ...e.playlist!, label: x.target.value } })} />
                        )}
                      </Field>
                    </div>
                    <Field label="Text" path={`${i}.playlist.note`} errors={ed.errors}>
                      {(p) => (
                        <Textarea
                          rows={2}
                          {...p}
                          value={e.playlist!.note}
                          onChange={(x) => set(i, { playlist: { ...e.playlist!, note: x.target.value } })}
                        />
                      )}
                    </Field>
                    <Field
                      label="Odkaz na Spotify"
                      path={`${i}.playlist.url`}
                      errors={ed.errors}
                      hint="Odkaz na spoločný playlist, aj s časťou „pt=“, inak hostia nepridajú pesničky."
                    >
                      {(p) => (
                        <Input
                          type="url"
                          {...p}
                          value={e.playlist!.url}
                          onChange={(x) => set(i, { playlist: { ...e.playlist!, url: x.target.value } })}
                        />
                      )}
                    </Field>
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      className="w-fit px-0 text-muted-foreground"
                      onClick={() => set(i, { playlist: undefined })}
                    >
                      Odstrániť playlist
                    </Button>
                  </FieldSet>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-fit"
                    onClick={() => set(i, { playlist: { title: "Spoločný playlist", note: "", label: "Pridať pesničky", url: "" } })}
                  >
                    <Icon name="plus" data-icon="inline-start" />
                    Pridať playlist
                  </Button>
                )}
              </FieldGroup>
            </Card>
          </li>
        ))}
      </ol>
      {items.length < L.programme && (
        <Button
          type="button"
          variant="outline"
          className="h-11 w-full border-dashed text-muted-foreground hover:text-foreground"
          onClick={() =>
            ed.setValue([
              ...items,
              { id: newId(), title: "", time: null, place: "Stodola Zlatník", description: "", drawing: "music-notes", tint: ["sage", "butter"] },
            ])
          }
        >
          <Icon name="plus" data-icon="inline-start" />
          Pridať chvíľu
        </Button>
      )}
      <SaveBar k="programme" {...ed} updatedAt={updatedAt} preview="/#program" />
    </>
  );
}

// ---- requests ----

export function RequestsEditor({ initial, updatedAt }: { initial: RequestsContent; updatedAt: string | null }) {
  const ed = useEditor("requests", initial);
  const { intro, items } = ed.value;
  const setItems = (next: Request[]) => ed.setValue({ intro, items: next });
  const set = (i: number, patch: Partial<Request>) => setItems(items.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  return (
    <>
      <Card>
        <CardContent>
          <Field label="Úvodná veta pod nadpisom" path="intro" errors={ed.errors} count={intro.length} max={L.intro}>
            {(p) => <Textarea rows={2} {...p} value={intro} onChange={(x) => ed.setValue({ intro: x.target.value, items })} />}
          </Field>
        </CardContent>
      </Card>
      <ol className="flex flex-col gap-3">
        {items.map((r, i) => (
          <li key={r.id}>
            <Card className="grid gap-6 px-5 md:grid-cols-[10.5rem_minmax(0,1fr)]">
              <div className="grid content-start gap-3.5 max-md:grid-cols-[7.5rem_minmax(0,1fr)]">
                <PicturePick value={r.drawing} tint={r.tint} onChange={(drawing) => set(i, { drawing })} />
                <TintPick value={r.tint} onChange={(tint) => set(i, { tint })} />
              </div>
              <FieldGroup className="gap-3.5">
                <div className="-mb-1 flex items-center justify-between gap-3">
                  <span className="font-heading text-lg font-semibold">{r.when || "Kedy?"}</span>
                  <ItemTools
                    index={i}
                    total={items.length}
                    label={r.title || "prosba"}
                    onMove={(to) => setItems(move(items, i, to))}
                    onRemove={() => setItems(items.filter((_, j) => j !== i))}
                  />
                </div>
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <Field label="Nadpis" path={`${i}.title`} errors={ed.errors} count={r.title.length} max={L.title}>
                    {(p) => <Input className="font-semibold" {...p} value={r.title} onChange={(x) => set(i, { title: x.target.value })} />}
                  </Field>
                  <Field label="Kedy" path={`${i}.when`} errors={ed.errors} hint="Napríklad „Počas obradu“">
                    {(p) => <Input {...p} value={r.when} maxLength={L.when} onChange={(x) => set(i, { when: x.target.value })} />}
                  </Field>
                </div>
                <Field label="Text" path={`${i}.text`} errors={ed.errors} count={r.text.length} max={L.text}>
                  {(p) => <Textarea rows={3} {...p} value={r.text} onChange={(x) => set(i, { text: x.target.value })} />}
                </Field>
              </FieldGroup>
            </Card>
          </li>
        ))}
      </ol>
      {items.length < L.requests && (
        <Button
          type="button"
          variant="outline"
          className="h-11 w-full border-dashed text-muted-foreground hover:text-foreground"
          onClick={() => setItems([...items, { id: newId(), when: "", title: "", text: "", drawing: "polaroids", tint: ["peony", "butter"] }])}
        >
          <Icon name="plus" data-icon="inline-start" />
          Pridať prosbu
        </Button>
      )}
      <p className="text-xs text-muted-foreground">Na webe sa prosby ukazujú vedľa seba, najlepšie vyzerajú tri.</p>
      <SaveBar k="requests" {...ed} updatedAt={updatedAt} preview="/#prosby" />
    </>
  );
}

// ---- FAQ ----

export function FaqEditor({ initial, updatedAt }: { initial: Question[]; updatedAt: string | null }) {
  // Questions have no id of their own; keep a stable key per row while editing.
  const [keys, setKeys] = useState(() => initial.map(() => newId()));
  const ed = useEditor("faq", initial);
  const items = ed.value;
  const set = (i: number, patch: Partial<Question>) => ed.setValue(items.map((q, j) => (j === i ? { ...q, ...patch } : q)));
  const missing = items.filter((q) => !q.answer).length;

  return (
    <>
      {missing > 0 && (
        <Notice tone="info">
          {missing} {missing === 1 ? "otázka nemá" : missing <= 4 ? "otázky nemajú" : "otázok nemá"} odpoveď. Hostia pri nich uvidia „Odpoveď
          doplníme.“
        </Notice>
      )}
      <ol className="flex flex-col gap-3">
        {items.map((q, i) => (
          <li key={keys[i]}>
            <Card className="px-5">
              <FieldGroup className="gap-3.5">
                <div className="-mb-1 flex items-center justify-between gap-3">
                  <Badge variant={q.answer ? "coming" : "waiting"}>{q.answer ? "S odpoveďou" : "Bez odpovede"}</Badge>
                  <ItemTools
                    index={i}
                    total={items.length}
                    label={q.question || "otázka"}
                    onMove={(to) => (ed.setValue(move(items, i, to)), setKeys(move(keys, i, to)))}
                    onRemove={() => (ed.setValue(items.filter((_, j) => j !== i)), setKeys(keys.filter((_, j) => j !== i)))}
                  />
                </div>
                <Field label="Otázka" path={`${i}.question`} errors={ed.errors} count={q.question.length} max={L.question}>
                  {(p) => <Input className="font-semibold" {...p} value={q.question} onChange={(x) => set(i, { question: x.target.value })} />}
                </Field>
                <Field label="Odpoveď" path={`${i}.answer`} errors={ed.errors} count={(q.answer ?? "").length} max={L.answer}>
                  {(p) => <Textarea rows={3} {...p} value={q.answer ?? ""} onChange={(x) => set(i, { answer: x.target.value || null })} />}
                </Field>
              </FieldGroup>
            </Card>
          </li>
        ))}
      </ol>
      {items.length < L.faq && (
        <Button
          type="button"
          variant="outline"
          className="h-11 w-full border-dashed text-muted-foreground hover:text-foreground"
          onClick={() => (ed.setValue([...items, { question: "", answer: null }]), setKeys([...keys, newId()]))}
        >
          <Icon name="plus" data-icon="inline-start" />
          Pridať otázku
        </Button>
      )}
      <SaveBar k="faq" {...ed} updatedAt={updatedAt} preview="/#otazky" />
    </>
  );
}

// ---- details ----

export function DetailsEditor({ initial, updatedAt, weddingDay }: { initial: Details; updatedAt: string | null; weddingDay: string }) {
  const ed = useEditor("details", initial);
  const d = ed.value;
  const set = (patch: Partial<Details>) => ed.setValue({ ...d, ...patch });

  return (
    <>
      <Card role="region" aria-labelledby="details-replies">
        <CardHeader>
          <CardTitle>
            <h2 id="details-replies">Odpovede hostí</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Field
            label="Termín na odpovede"
            path="deadline"
            errors={ed.errors}
            hint="Po tomto dni sa formulár zatvorí. Ukazuje sa aj v pozvánke na odpoveď."
          >
            {(p) => (
              // iOS draws an empty date field as a short blank pill: a plain field look, a line's height and a hint fix it.
              <span className="relative block w-48 phone:w-full">
                <Input
                  className="w-full appearance-none [&::-webkit-date-and-time-value]:min-h-[1.5em] [&::-webkit-date-and-time-value]:text-left"
                  type="date"
                  max={weddingDay}
                  {...p}
                  value={d.deadline ?? ""}
                  onChange={(x) => set({ deadline: x.target.value || null })}
                />
                {/* Only iOS leaves an empty date field blank; other browsers show their own dd.mm.rrrr. */}
                {!d.deadline && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-[9px] hidden items-center text-base text-muted-foreground supports-[-webkit-touch-callout:none]:flex"
                  >
                    Vyberte dátum
                  </span>
                )}
              </span>
            )}
          </Field>
        </CardContent>
      </Card>
      <Card role="region" aria-labelledby="details-places">
        <CardHeader>
          <CardTitle>
            <h2 id="details-places">Miesta</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field label="Čas obradu (panel Sobáš)" path="churchTime" errors={ed.errors}>
              {(p) => <Input type="time" {...p} value={d.churchTime ?? ""} onChange={(x) => set({ churchTime: x.target.value || null })} />}
            </Field>
            <Field label="Začiatok oslavy (panel Oslava)" path="venueTime" errors={ed.errors}>
              {(p) => <Input type="time" {...p} value={d.venueTime ?? ""} onChange={(x) => set({ venueTime: x.target.value || null })} />}
            </Field>
          </div>
          <FieldDescription>Čas sobáša v kalendári hostí sa berie z prvej chvíle v Programe.</FieldDescription>
        </CardContent>
      </Card>
      <SaveBar k="details" {...ed} updatedAt={updatedAt} preview="/rsvp" />
    </>
  );
}
