import { palette, paletteIntro } from "@/content";
import { tie } from "@/lib/format";
import { PaletteStory } from "../PaletteStory";
import { Write } from "../Write";
import { delay } from "../delay";
import { SECTION } from "./ids";

export function Palette() {
  return (
    <section className="pal" id={SECTION.palette} aria-labelledby="pal-h">
      <div className="wrap">
        <div className="pal__head" data-rv-group="">
          <h2 id="pal-h" className="rv rv--write">
            <Write text="Farby nášho dňa" />
          </h2>
        </div>
        <div className="pal__copy" data-rv-group="">
          <p className="lead rv rv--write" style={delay(400)}>
            <Write mode="prose" text={tie(paletteIntro)} />
          </p>
          <p className="pal__hint rv rv--write" style={delay(1050)}>
            <span className="pal__hint--hover">
              <Write mode="prose" text={tie("Prejdite myšou po farbách a vyskúšajte si ich.")} />
            </span>
            <span className="pal__hint--tap">
              <Write mode="prose" text={tie("Ťuknite na farbu a vyskúšajte si ju.")} />
            </span>
          </p>
        </div>
        <PaletteStory palette={palette} />
      </div>
    </section>
  );
}
