import { getSiteContent } from "@/lib/content";
import { art } from "@/lib/art";
import { tie } from "@/lib/format";
import { Drawing } from "../Drawing";
import { Tint } from "../Tint";
import { Write } from "../Write";
import { delay } from "../delay";
import { SECTION } from "./ids";

// Each request reveals as one group: the sticker is inked and its colours drop in, then the time is brushed in
// at 500 ms, the title written at 650 ms and the text at 1050 ms. Requests that enter together follow each other
// 110 ms apart (data-rv-stagger).

/** A few friendly requests, told in the order of the day, between the places and the map that leads to them. */
export async function Requests() {
  const { requests, requestsIntro } = await getSiteContent();
  return (
    <section className="asks" id={SECTION.requests} aria-labelledby="asks-h">
      <div className="wrap">
        <header className="asks__head" data-rv-group="">
          <h2 id="asks-h" className="rv rv--write">
            <Write text="Pár prosieb" />
          </h2>
          <Drawing className="sprig rv rv--ink" src={art("rose-border", "black")} style={delay(450)} />
          <p className="lead rv rv--write" style={delay(350)}>
            <Write mode="prose" text={tie(requestsIntro)} />
          </p>
        </header>
        <ol className="asks__list" data-rv-stagger="110">
          {requests.map((r) => (
            <li className="ask" key={r.id} data-rv-group="" data-rv-threshold="0.25">
              <Tint className="sticker ask__art" src={art(r.drawing, "black")} c={r.tint[0]} c2={r.tint[1]} />
              <p className="ask__when rv rv--brush" style={delay(500)}>
                {tie(r.when)}
              </p>
              <h3 className="rv rv--write" style={delay(650)}>
                <Write text={tie(r.title)} />
              </h3>
              <p className="ask__text rv rv--write" style={delay(1050)}>
                <Write mode="prose" text={tie(r.text)} />
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
