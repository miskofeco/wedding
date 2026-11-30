"use client";

import { useMemo, useState } from "react";
import { removeAnswer } from "@/app/admin/actions";
import { initialAdminState } from "@/lib/admin";
import { fold, looksLikeAllergy, reviewAnswers, type Guests, type Invite, type Review, type StoredAnswer } from "@/lib/records";
import { AnswerEditor } from "./AnswerEditor";
import { AssignInvite } from "./AssignInvite";
import { ConfirmDelete } from "./ConfirmDelete";
import { Drawer } from "./Drawer";
import { formatShort, formatStamp, plural } from "./format";
import { Icon } from "./Icon";
import { describeReview, FLAG, MATCH_LABEL } from "./review";
import { SortHeader, type Sort } from "./SortHeader";

type Filter = "all" | "review" | "yes" | "no" | "diet" | "kids" | "stay" | "note" | "unlinked";
type Key = "name" | "guests" | "submitted";

interface Props {
  answers: StoredAnswer[];
  invites: Invite[];
  guests: Guests;
  /** Open this answer (from ?id=) or a new one (?nova=1) on load. */
  initialOpen: string | null;
  initialFilter?: Filter;
}

const kidsOf = (a: StoredAnswer) => a.kids.filter(Boolean).length;
const STAY_LABEL = { yes: "Áno, nezáväzne", no: "Nie", "": "Neodpovedali" } as const;

export function AnswersTable({ answers, invites, guests, initialOpen, initialFilter = "all" }: Props) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>(initialFilter);
  const [sort, setSort] = useState<Sort<Key>>({ key: "submitted", dir: "desc" });
  const [open, setOpen] = useState<string | null>(initialOpen);
  const [editing, setEditing] = useState(initialOpen === "new");
  const inviteById = useMemo(() => new Map(invites.map((i) => [i.id, i])), [invites]);
  const answerById = useMemo(() => new Map(answers.map((a) => [a.id, a])), [answers]);
  const { inviteOf, how, suggestions, counted } = guests;

  // Answer id → the reviews that concern it.
  const reviewsOf = useMemo(() => {
    const m = new Map<string, Review[]>();
    for (const r of guests.reviews) for (const id of reviewAnswers(r)) m.set(id, [...(m.get(id) ?? []), r]);
    return m;
  }, [guests.reviews]);

  const filters: { id: Filter; label: string; test: (a: StoredAnswer) => boolean }[] = [
    { id: "all", label: "Všetky", test: () => true },
    ...(guests.reviews.length ? [{ id: "review" as const, label: "Na kontrolu", test: (a: StoredAnswer) => reviewsOf.has(a.id) }] : []),
    { id: "yes", label: "Prídu", test: (a) => a.attending },
    { id: "no", label: "Neprídu", test: (a) => !a.attending },
    { id: "diet", label: "Strava", test: (a) => a.attending && a.dietary !== "" },
    { id: "kids", label: "S deťmi", test: (a) => a.attending && kidsOf(a) > 0 },
    { id: "stay", label: "Penzión", test: (a) => a.attending && a.stay === "yes" },
    { id: "note", label: "S odkazom", test: (a) => a.message !== "" },
    ...(invites.length ? [{ id: "unlinked" as const, label: "Bez pozvánky", test: (a: StoredAnswer) => !inviteOf[a.id] }] : []),
  ];
  const activeFilter = filters.some((f) => f.id === filter) ? filter : "all";

  const visible = useMemo(() => {
    const f = filters.find((x) => x.id === activeFilter)?.test ?? (() => true);
    const q = fold(query);
    const rows = answers.filter(
      (a) => f(a) && (!q || fold(`${a.name} ${a.party.join(" ")} ${a.dietary} ${a.message} ${inviteById.get(inviteOf[a.id])?.household ?? ""}`).includes(q)),
    );
    const dir = sort.dir === "asc" ? 1 : -1;
    return rows.sort((a, b) => {
      if (sort.key === "name") return dir * a.name.localeCompare(b.name, "sk");
      if (sort.key === "guests") return dir * ((a.attending ? a.guests : -1) - (b.attending ? b.guests : -1));
      return dir * a.submittedAt.localeCompare(b.submittedAt);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answers, activeFilter, query, sort, inviteOf, inviteById, reviewsOf]);

  const current = open && open !== "new" ? answerById.get(open) : undefined;
  const close = () => {
    setOpen(null);
    setEditing(false);
  };

  return (
    <>
      <div className="adm-toolbar">
        <label className="adm-search">
          <Icon name="search" />
          <span className="sr-only">Hľadať</span>
          <input type="search" placeholder="Hľadať meno, stravu, odkaz…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <div className="adm-chips" role="group" aria-label="Filter">
          {filters.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`adm-chip${f.id === "review" ? " adm-chip--alert" : ""}`}
              aria-pressed={activeFilter === f.id}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
              <span className="adm-chip__count">{answers.filter(f.test).length}</span>
            </button>
          ))}
        </div>
        <div className="adm-toolbar__end">
          <a className="adm-btn" href="/admin/export/odpovede" download>
            <Icon name="download" />
            CSV
          </a>
          <button type="button" className="adm-btn adm-btn--primary" onClick={() => (setOpen("new"), setEditing(true))}>
            <Icon name="plus" />
            Pridať odpoveď
          </button>
        </div>
      </div>

      <div className="adm-table-wrap">
        <table className="adm-table">
          <caption className="sr-only">
            Odpovede hostí, {visible.length} z {answers.length}
          </caption>
          <thead>
            <tr>
              <SortHeader label="Meno" k="name" sort={sort} onSort={setSort} />
              <th scope="col">Účasť</th>
              <SortHeader label="Hostia" k="guests" sort={sort} onSort={setSort} num />
              {invites.length > 0 && <th scope="col">Pozvánka</th>}
              <th scope="col">Strava a alergie</th>
              <th scope="col">Odkaz</th>
              <SortHeader label="Prijaté" k="submitted" sort={sort} onSort={setSort} />
            </tr>
          </thead>
          <tbody>
            {visible.map((a) => {
              const kids = kidsOf(a);
              const flags = reviewsOf.get(a.id) ?? [];
              const linked = inviteOf[a.id] ? inviteById.get(inviteOf[a.id]) : undefined;
              const best = suggestions[a.id]?.[0];
              const bestInvite = best ? inviteById.get(best.inviteId) : undefined;
              const repeated = a.attending && counted[a.id] < a.guests;
              return (
                <tr key={a.id} onClick={() => setOpen(a.id)} aria-selected={open === a.id || undefined} data-review={flags.length ? "" : undefined}>
                  <th scope="row">
                    <button type="button" className="adm-rowlink" onClick={(e) => (e.stopPropagation(), setOpen(a.id))}>
                      {a.name}
                    </button>
                    {a.attending && a.party.length > 1 && <span className="adm-cell__sub">s {a.party.slice(1).join(", ")}</span>}
                    {flags.length > 0 && (
                      <span className="adm-flags">
                        {[...new Set(flags.map((r) => r.kind))].map((k) => (
                          <span key={k} className="adm-flagtag">
                            {FLAG[k]}
                          </span>
                        ))}
                      </span>
                    )}
                  </th>
                  <td data-label="Účasť">
                    <span className={`adm-status adm-status--${a.attending ? "coming" : "declined"}`}>{a.attending ? "Príde" : "Nepríde"}</span>
                  </td>
                  <td className="adm-num" data-label="Hostia" data-empty={!a.attending || undefined}>
                    {a.attending ? (
                      <>
                        {a.guests}
                        {kids > 0 && <span className="adm-cell__sub">{kids} {plural(kids, ["dieťa", "deti", "detí"])}</span>}
                        {repeated && <span className="adm-cell__sub">rátame {counted[a.id]}</span>}
                      </>
                    ) : (
                      <span className="adm-muted">–</span>
                    )}
                  </td>
                  {invites.length > 0 && (
                    <td data-label="Pozvánka" className="adm-invite-cell">
                      {linked ? (
                        <>
                          {linked.household}
                          <span className="adm-cell__sub">{how[a.id] === "manual" ? "priradená ručne" : "podľa mena"}</span>
                        </>
                      ) : bestInvite && best ? (
                        <>
                          <span className="adm-flag">Nepriradená</span>
                          <span className="adm-suggest">
                            <span className="adm-cell__sub">
                              Možno {bestInvite.household} · {MATCH_LABEL[best.kind]}
                            </span>
                            <AssignInvite answerId={a.id} inviteId={bestInvite.id} label="Priradiť" hint={`k pozvánke ${bestInvite.household}`} />
                          </span>
                        </>
                      ) : (
                        <span className="adm-flag">Nepriradená</span>
                      )}
                    </td>
                  )}
                  <td className="adm-clip" data-label="Strava" data-empty={!a.dietary || undefined}>
                    {a.dietary ? <span className="adm-clamp adm-pre">{a.dietary}</span> : <span className="adm-muted">–</span>}
                  </td>
                  <td className="adm-clip" data-label="Odkaz" data-empty={!a.message || undefined}>
                    {a.message ? <span className="adm-clamp">{a.message}</span> : <span className="adm-muted">–</span>}
                  </td>
                  <td className="adm-stamp" data-label="Prijaté">
                    <span title={formatStamp(a.submittedAt)}>{formatShort(a.submittedAt)}</span>
                    {a.source === "admin" && <span className="adm-cell__sub">ručne</span>}
                    {a.sheetPending && (
                      <span className="adm-dot adm-dot--waiting" title="Čaká na zápis do tabuľky Google">
                        <span className="sr-only">Čaká na zápis do tabuľky Google</span>
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {answers.length === 0 ? (
          <div className="adm-empty">
            <h2>Zatiaľ žiadne odpovede</h2>
            <p>Keď hostia odpovedia cez formulár na webe, objavia sa tu aj v tabuľke Google. Odpovede po telefóne pridajte tlačidlom „Pridať odpoveď“.</p>
          </div>
        ) : visible.length === 0 ? (
          <div className="adm-empty">
            <p>Tomuto hľadaniu nič nezodpovedá.</p>
            <button type="button" className="adm-btn" onClick={() => (setQuery(""), setFilter("all"))}>
              Zrušiť filter
            </button>
          </div>
        ) : null}
      </div>

      <Drawer
        open={open !== null && (open === "new" || current !== undefined)}
        onClose={close}
        title={open === "new" ? "Nová odpoveď" : current?.name ?? ""}
        sub={
          open === "new"
            ? "Pre hostí, ktorí odpovedali telefonicky alebo osobne."
            : current && `${current.source === "admin" ? "Pridané ručne" : "Z webu"} · ${formatStamp(current.submittedAt)}`
        }
      >
        {open === "new" ? (
          <AnswerEditor invites={invites} onDone={close} />
        ) : current && editing ? (
          <AnswerEditor answer={current} invites={invites} inviteId={inviteOf[current.id]} onDone={() => setEditing(false)} />
        ) : current ? (
          <div className="adm-detail">
            {(reviewsOf.get(current.id) ?? []).map((r) => {
              const t = describeReview(r, answerById, inviteById);
              return (
                <p key={t.key} className="adm-notice adm-notice--review">
                  <strong>{FLAG[r.kind]}.</strong> {t.detail}
                  {r.kind === "duplicate" &&
                    r.answerIds.length > 1 &&
                    (r.answerIds[0] === current.id ? " Táto je novšia, rátame ju." : " Táto je staršia, z nej nerátame tých, ktorí sú v novšej.")}
                </p>
              );
            })}
            <dl className="adm-dl">
              <div>
                <dt>Účasť</dt>
                <dd>
                  <span className={`adm-status adm-status--${current.attending ? "coming" : "declined"}`}>
                    {current.attending ? "Príde" : "Nepríde"}
                  </span>
                </dd>
              </div>
              {current.attending && (
                <div>
                  <dt>
                    Hostia ({current.guests}
                    {kidsOf(current) > 0 && `, z toho ${kidsOf(current)} ${plural(kidsOf(current), ["dieťa", "deti", "detí"])}`})
                  </dt>
                  <dd>
                    <ol className="adm-people">
                      {current.party.map((n, i) => {
                        const diet = current.diets[i] || (i === 0 && !current.diets.some(Boolean) ? current.dietary : "");
                        return (
                          <li key={i}>
                            <span className="adm-people__name">
                              {n}
                              {current.kids[i] && <span className="adm-tag">dieťa</span>}
                            </span>
                            {diet ? (
                              <span className="adm-people__diet">
                                {looksLikeAllergy(diet) && <span className="adm-tag adm-tag--alert">alergén</span>}
                                {diet}
                              </span>
                            ) : (
                              <span className="adm-people__diet adm-muted">bez obmedzení</span>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                  </dd>
                </div>
              )}
              {current.attending && (
                <div>
                  <dt>Záujem o penzión</dt>
                  <dd>{current.stay ? STAY_LABEL[current.stay] : <span className="adm-muted">{STAY_LABEL[""]}</span>}</dd>
                </div>
              )}
              <div>
                <dt>Odkaz</dt>
                <dd className="adm-pre">{current.message || <span className="adm-muted">Bez odkazu</span>}</dd>
              </div>
              {invites.length > 0 && (
                <div>
                  <dt>Pozvánka</dt>
                  <dd>
                    {inviteOf[current.id] ? (
                      <div className="adm-linked">
                        <span>
                          {inviteById.get(inviteOf[current.id])?.household}{" "}
                          <span className="adm-muted">({how[current.id] === "manual" ? "priradená ručne" : "podľa mena"})</span>
                        </span>
                        {how[current.id] === "manual" && (
                          <AssignInvite answerId={current.id} inviteId={null} label="Zrušiť priradenie" quiet />
                        )}
                      </div>
                    ) : (
                      <span className="adm-muted">Nepriradená</span>
                    )}
                    {!inviteOf[current.id] && (suggestions[current.id]?.length ?? 0) > 0 && (
                      <ul className="adm-suggestions" aria-label="Možné pozvánky">
                        {suggestions[current.id].map((s) => {
                          const inv = inviteById.get(s.inviteId);
                          if (!inv) return null;
                          return (
                            <li key={s.inviteId}>
                              <span>
                                <strong>{inv.household}</strong>
                                <span className="adm-cell__sub">
                                  {MATCH_LABEL[s.kind]}: {s.typed} ≈ {s.listed}
                                  {guests.invites[s.inviteId]?.status === "waiting" ? " · zatiaľ bez odpovede" : " · už má odpoveď"}
                                </span>
                              </span>
                              <AssignInvite answerId={current.id} inviteId={inv.id} label="Priradiť" hint={`k pozvánke ${inv.household}`} />
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    {!inviteOf[current.id] && (
                      <p className="adm-field__hint">Inú pozvánku vyberiete v úprave odpovede.</p>
                    )}
                  </dd>
                </div>
              )}
              {current.updatedAt && current.updatedAt !== current.submittedAt && (
                <div>
                  <dt>Upravené</dt>
                  <dd>{formatStamp(current.updatedAt)}</dd>
                </div>
              )}
            </dl>
            <div className="adm-form__actions">
              <button type="button" className="adm-btn adm-btn--primary" onClick={() => setEditing(true)}>
                <Icon name="edit" />
                Upraviť
              </button>
              <ConfirmDelete id={current.id} what={`odpoveď ${current.name}`} action={removeAnswer} initial={initialAdminState} onDone={close} />
            </div>
          </div>
        ) : null}
      </Drawer>
    </>
  );
}
