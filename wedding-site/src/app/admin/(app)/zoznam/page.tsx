import type { Metadata } from "next";
import Link from "next/link";
import { site } from "@/content";
import { looksLikeAllergy, SIDES } from "@/lib/records";
import { formatDay, plural } from "@/components/admin/format";
import { Icon } from "@/components/admin/Icon";
import { Notice, PageHead } from "@/components/admin/PageHead";
import { PrintButton } from "@/components/admin/PrintButton";
import { loadBoard } from "../../data";

export const metadata: Metadata = { title: "Hostia a kuchyňa" };

const sk = (a: string, b: string) => a.localeCompare(b, "sk");

/**
 * Everyone coming, one row per person (each person once), the kitchen list per
 * person, and the guesthouse interest: for the venue, the caterer and the seating plan.
 */
export default async function PeoplePage() {
  const board = await loadBoard();
  const s = board.summary;
  const people = [...board.guests.people].sort((a, b) => sk(a.household, b.household) || Number(a.kid) - Number(b.kid));
  const kitchen = people
    .filter((p) => p.dietary.trim() !== "")
    .map((p) => ({ ...p, allergy: looksLikeAllergy(p.dietary) }))
    .sort((a, b) => Number(b.allergy) - Number(a.allergy) || sk(a.name, b.name));
  const allergies = kitchen.filter((p) => p.allergy).length;
  const stay = board.stay.filter((u) => u.stay !== "no").sort((a, b) => (a.stay === b.stay ? sk(a.label, b.label) : a.stay === "yes" ? -1 : 1));
  const stayYes = stay.filter((u) => u.stay === "yes");
  const withInvites = board.invites.length > 0;

  return (
    <main className="adm-page adm-print">
      <PageHead title="Hostia a kuchyňa" sub={`Stav k ${formatDay(new Date().toISOString().slice(0, 10))} · svadba ${site.dateLabel}`}>
        <PrintButton />
      </PageHead>

      {s.reviews > 0 && (
        <Notice tone="info">
          {s.reviews} {plural(s.reviews, ["vec čaká", "veci čakajú", "vecí čaká"])} na kontrolu. Každý človek je tu zarátaný iba raz, ale{" "}
          <Link href="/admin/odpovede?filter=kontrola">pozrite si ich</Link> pred odoslaním zoznamu.
        </Notice>
      )}

      <section className="adm-strip" aria-label="Súhrn">
        <p>
          <strong>{s.guests}</strong> {plural(s.guests, ["hosť", "hostia", "hostí"])}
        </p>
        <p>
          <strong>{s.adults}</strong> {plural(s.adults, ["dospelý", "dospelí", "dospelých"])}
        </p>
        <p>
          <strong>{s.kids}</strong> {plural(s.kids, ["dieťa", "deti", "detí"])}
        </p>
        <p>
          <strong>{s.diets}</strong> so stravou alebo alergiou
        </p>
        <p>
          <strong>{s.stayPeople}</strong> so záujmom o penzión
        </p>
      </section>

      <section className="adm-panel adm-panel--flush" aria-labelledby="people-h">
        <header className="adm-panel__head">
          <div>
            <h2 id="people-h">Všetci hostia</h2>
            <p className="adm-panel__sub">Zoradení podľa domácnosti, deti na konci každej</p>
          </div>
          <a className="adm-btn adm-btn--small adm-noprint" href="/admin/export/hostia" download>
            <Icon name="download" size={16} />
            CSV
          </a>
        </header>
        {people.length === 0 ? (
          <p className="adm-chart__empty">Zatiaľ nikto nepotvrdil účasť.</p>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table adm-table--dense adm-table--list">
              <thead>
                <tr>
                  <th scope="col" className="adm-num">
                    #
                  </th>
                  <th scope="col">Meno</th>
                  <th scope="col">Vek</th>
                  <th scope="col">Domácnosť</th>
                  <th scope="col">Strava a alergie</th>
                  {withInvites && <th scope="col">Strana</th>}
                  {withInvites && <th scope="col">Skupina</th>}
                </tr>
              </thead>
              <tbody>
                {people.map((p, i) => (
                  <tr key={`${p.answerId}-${p.name}-${i}`}>
                    <td className="adm-num adm-muted adm-list__n">{i + 1}</td>
                    <th scope="row">
                      {p.name}
                      {p.kid && <span className="adm-tag">dieťa</span>}
                    </th>
                    <td className="adm-list__wide-only">{p.kid ? "dieťa" : "dospelý"}</td>
                    <td data-label="Domácnosť">{p.household}</td>
                    <td data-label="Strava" data-empty={!p.dietary || undefined}>
                      {p.dietary ? (
                        <span className="adm-pre">
                          {looksLikeAllergy(p.dietary) && <span className="adm-tag adm-tag--alert">alergén</span>} {p.dietary}
                        </span>
                      ) : (
                        <span className="adm-muted">–</span>
                      )}
                    </td>
                    {withInvites && (
                      <td data-label="Strana" data-empty={!p.side || undefined}>
                        {p.side ? SIDES[p.side] : <span className="adm-muted">–</span>}
                      </td>
                    )}
                    {withInvites && (
                      <td data-label="Skupina" data-empty={!p.group || undefined}>
                        {p.group || <span className="adm-muted">–</span>}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="adm-panel adm-panel--flush adm-break" id="kuchyna" aria-labelledby="kitchen-h">
        <header className="adm-panel__head">
          <div>
            <h2 id="kitchen-h">Pre kuchyňu</h2>
            <p className="adm-panel__sub">
              {s.adults} {plural(s.adults, ["porcia", "porcie", "porcií"])} pre dospelých, {s.kids} {plural(s.kids, ["detská", "detské", "detských"])}
              {kitchen.length > 0 && ` · ${kitchen.length} ${plural(kitchen.length, ["človek", "ľudia", "ľudí"])} s poznámkou`}
              {allergies > 0 && `, z toho ${allergies} s možným alergénom (sú prví)`}
            </p>
          </div>
          <a className="adm-btn adm-btn--small adm-noprint" href="/admin/export/kuchyna" download>
            <Icon name="download" size={16} />
            CSV
          </a>
        </header>
        {kitchen.length === 0 ? (
          <p className="adm-chart__empty">Nikto neuviedol stravu ani alergiu.</p>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table adm-table--dense">
              <thead>
                <tr>
                  <th scope="col">Meno</th>
                  <th scope="col">Strava a alergie</th>
                  <th scope="col">Domácnosť</th>
                </tr>
              </thead>
              <tbody>
                {kitchen.map((p, i) => (
                  <tr key={`${p.answerId}-${i}`} data-alert={p.allergy || undefined}>
                    <th scope="row">
                      {p.name}
                      {p.kid && <span className="adm-tag">dieťa</span>}
                    </th>
                    <td className="adm-pre" data-label="Strava">
                      {p.allergy && <span className="adm-tag adm-tag--alert">alergén</span>} {p.dietary}
                    </td>
                    <td data-label="Domácnosť">{p.household}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="adm-field__hint adm-panel__foot">„Alergén“ je odhad podľa slov v poznámke. Kuchyni pošlite celý text.</p>
      </section>

      <section className="adm-panel adm-panel--flush" id="penzion" aria-labelledby="stay-h">
        <header className="adm-panel__head">
          <div>
            <h2 id="stay-h">Záujem o penzión</h2>
            <p className="adm-panel__sub">
              {stayYes.length} {plural(stayYes.length, ["domácnosť", "domácnosti", "domácností"])} so záujmom, spolu {s.stayPeople}{" "}
              {plural(s.stayPeople, ["človek", "ľudia", "ľudí"])}. Nezáväzné, overte si to s hosťami.
            </p>
          </div>
          <a className="adm-btn adm-btn--small adm-noprint" href="/admin/export/penzion" download>
            <Icon name="download" size={16} />
            CSV
          </a>
        </header>
        {stay.length === 0 ? (
          <p className="adm-chart__empty">Zatiaľ nikto neprejavil záujem.</p>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table adm-table--dense">
              <thead>
                <tr>
                  <th scope="col">Domácnosť</th>
                  <th scope="col">Záujem</th>
                  <th scope="col" className="adm-num">
                    Ľudí
                  </th>
                  <th scope="col">Mená</th>
                  {withInvites && <th scope="col">Kontakt</th>}
                </tr>
              </thead>
              <tbody>
                {stay.map((u) => (
                  <tr key={u.key}>
                    <th scope="row">
                      <Link href={`/admin/odpovede?id=${u.answerId}`}>{u.label}</Link>
                    </th>
                    <td data-label="Záujem">
                      {u.stay === "yes" ? (
                        <span className="adm-status adm-status--coming">Áno</span>
                      ) : (
                        <span className="adm-status adm-status--waiting">Neodpovedali</span>
                      )}
                    </td>
                    <td className="adm-num" data-label="Ľudí">
                      {u.people}
                    </td>
                    <td data-label="Mená">{u.names.join(", ")}</td>
                    {withInvites && (
                      <td data-label="Kontakt" data-empty={!u.contact || undefined}>
                        {u.contact || <span className="adm-muted">–</span>}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
