"use client";

/** Adult / child choice for one guest. Without JavaScript the radios still post `kid-N`. */
export function KidPick({
  field,
  value,
  onChange,
  guest,
}: {
  /** The radio group name, `kid-2` … `kid-10`. */
  field: `kid-${number}`;
  value: boolean;
  onChange: (kid: boolean) => void;
  /** Name of the guest, for the screen-reader label. */
  guest: string;
}) {
  return (
    <div className="kidpick" role="radiogroup" aria-label={`${guest}: dospelý alebo dieťa`}>
      <label className="kidpick__opt">
        <input type="radio" name={field} value="adult" checked={!value} onChange={() => onChange(false)} />
        <span>Dospelý</span>
      </label>
      <label className="kidpick__opt">
        <input type="radio" name={field} value="kid" checked={value} onChange={() => onChange(true)} />
        <span>Dieťa</span>
      </label>
    </div>
  );
}
