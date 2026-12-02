import type { CSSProperties } from "react";
import { lightIntro, lightMoments, lightPhases, sunDay, weather } from "@/content";
import { art } from "@/lib/art";
import { tie } from "@/lib/format";
import { clock } from "@/lib/sun";
import { Disclosure } from "../Disclosure";
import { SunLive } from "../SunLive";
import { Tint } from "../Tint";
import { Write, writeTime } from "../Write";

const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (_, k: string) => values[k]);
// how far down the road each stop of the weather sits: 0 for the warmest middle of a range, 1 for the coolest
const wxMid = weather.slots.map((w) => (w.lo + w.hi) / 2);
const wxFall = wxMid.map((t) => (Math.max(...wxMid) - t) / (Math.max(...wxMid) - Math.min(...wxMid)));
// one writer at a time (MOTION 8a): each text starts as the previous one is nearly down
const next = (at: number, text: string, mode: "title" | "line" | "prose") => at + Math.round(writeTime(text, mode) * 0.7);
const wxDeg = (w: (typeof weather.slots)[number]) => `${w.lo}–${w.hi}°`;

/**
 * „Zlatá hodina v Zlatníku“: the light on the wedding evening at the barn, from real data (content/sun.ts). The
 * sky is the evening to scale, one flat palette field per phase of light; the sun walks the page's dashed road
 * and sets behind the real hill. Then the day's usual weather. Between the palette and the night's stay.
 */
export function GoldenHour() {
  const e = sunDay.events;
  const lead = fill(lightIntro.lead, { sunset: clock(e.sunset.at), hill: clock(Math.round(e.behindHill.at / 5) * 5) });
  const values = { moon: clock(sunDay.moonrise.at) };
  const watchAt = next(300, tie(weather.lead), "prose");
  const packAt = next(next(watchAt, weather.watch[0], "line"), tie(weather.watch[1]), "prose");
  const wxRoad = wxFall.map((f, n) => `${(n + 0.5) * 100},${(f * 100).toFixed(1)}`).join(" ");

  const moments = (
    <ol className="wrap moments" data-rv-stagger="60">
      {lightMoments.map((m) => (
        <li key={m.at} className="moment rv">
          <i style={{ "--c": `var(--${m.colour})` } as CSSProperties} aria-hidden="true" />
          <b>{m.at === "behindHill" ? `≈ ${clock(Math.round(sunDay.events[m.at].at / 5) * 5)}` : clock(sunDay.events[m.at].at)}</b>
          <span>{tie(fill(m.text, values))}</span>
        </li>
      ))}
    </ol>
  );

  return (
    <section className="gold" id="zlata-hodina" aria-labelledby="gold-h">
      <div className="wrap gold__head" data-rv-group="">
        <h2 id="gold-h" className="rv rv--write">
          <Write text={lightIntro.title} />
        </h2>
        <p className="lead rv rv--write" style={{ "--d": "400ms" } as CSSProperties}>
          <Write mode="prose" text={tie(lead)} />
        </p>
      </div>

      <SunLive day={sunDay} phases={lightPhases} sliderLabel={lightIntro.slider} moments={moments} lantern={art("lantern", "white")} />

      {/* the day's weather as one more stretch of the road: the night cools stop by stop, each stop lower than the
          last, and each holds what you'll reach for at that hour */}
      <div className="wrap wx">
        <div className="wx__head" data-rv-group="">
          <h3 className="rv rv--write">
            <Write text={weather.title} />
          </h3>
          <p className="wx__lead rv rv--write" style={{ "--d": "300ms" } as CSSProperties}>
            <Write mode="prose" text={tie(weather.lead)} />
          </p>
          <p className="wx__watch rv rv--write" style={{ "--d": `${watchAt}ms` } as CSSProperties}>
            <b>
              <Write mode="line" text={weather.watch[0]} />
            </b>{" "}
            <Write mode="prose" text={tie(weather.watch[1])} start={next(0, weather.watch[0], "line")} />
          </p>
          <ul className="wx__pack rv rv--brush" style={{ "--d": `${packAt}ms` } as CSSProperties} aria-label="Čo si pribaliť">
            {weather.pack.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
        <div className="wx__trip">
          <svg className="wx__road" viewBox={`0 0 ${weather.slots.length * 100} 100`} preserveAspectRatio="none" aria-hidden="true">
            <polyline points={wxRoad} />
          </svg>
          <ol className="wx__stops" data-rv-stagger="120">
            {weather.slots.map((w, n) => (
              <li key={w.at} className="wx__stop" style={{ "--f": wxFall[n].toFixed(3) } as CSSProperties} data-rv-group="">
                <Tint className="sticker wx__art" src={art(w.drawing, "black")} c={w.tint[0]} c2={w.tint[1]} />
                <span className="wx__at rv rv--write" style={{ "--d": "300ms" } as CSSProperties}>
                  <Write mode="line" text={w.at} />
                </span>
                <b className="wx__deg rv rv--write" style={{ "--d": `${next(300, w.at, "line")}ms` } as CSSProperties}>
                  <span className="sr-only">
                    {w.lo}–{w.hi}&nbsp;°C
                  </span>
                  <span aria-hidden="true">
                    <Write mode="line" text={wxDeg(w)} />
                  </span>
                </b>
                <p className="wx__say rv rv--write" style={{ "--d": `${next(next(300, w.at, "line"), wxDeg(w), "line")}ms` } as CSSProperties}>
                  <Write mode="prose" text={tie(w.say)} />
                </p>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <Disclosure className="wrap gold__src">
        <summary>
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <circle cx="10" cy="10" r="8.6" />
            <path d="M10 9v5" />
            <circle cx="10" cy="6" r="0.4" fill="currentColor" />
          </svg>
          <span>Vypočítané zo skutočných údajov</span>
        </summary>
        <div className="gold__tip">
          <ul>
            <li>
              <b>Slnko:</b> výpočet NOAA pre Stodolu Zlatník v letnom čase, časy súhlasia so sunrise-sunset.org a&nbsp;U.&nbsp;S. Naval
              Observatory.
            </li>
            <li>
              <b>Kopec:</b> výškový model Copernicus cez Open-Meteo, odhad ±10&nbsp;minút.
            </li>
            <li>
              <b>Počasie:</b> ERA5 cez Open-Meteo pre mapový bod stodoly, 225 dní od 22.&nbsp;5. do 5.&nbsp;6. v&nbsp;rokoch 2012–2026.
              Model s&nbsp;rozlíšením asi 25&nbsp;km, nie meranie priamo na mieste, takže krátku prehánku či búrku nemusí zachytiť.
            </li>
            <li>
              <b>Pôdorys stodoly:</b> ©{" "}
              <a className="link" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
                prispievatelia OpenStreetMap
                <span className="sr-only"> (otvorí sa v novom okne)</span>
              </a>
              .
            </li>
          </ul>
        </div>
      </Disclosure>
    </section>
  );
}
