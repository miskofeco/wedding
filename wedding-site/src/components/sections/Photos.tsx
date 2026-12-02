import { photos } from "@/content/photos";
import { art } from "@/lib/art";
import { tie } from "@/lib/format";
import { Drawing } from "../Drawing";
import { PhotoGallery } from "../PhotoGallery";
import { Write } from "../Write";
import { delay } from "../delay";
import { SECTION } from "./ids";

export function Photos() {
  return (
    <section className="photos" id={SECTION.photos} aria-labelledby="ph-h">
      <div className="wrap">
        <div className="photos__head" data-rv-group="">
          <h2 id="ph-h" className="rv rv--write">
            <Write text="Naše chvíle doteraz" />
          </h2>
          <Drawing className="sprig rv rv--ink" src={art("rose-border", "black")} style={delay(500)} />
          <p className="lead rv rv--write" style={delay(450)}>
            <Write mode="prose" text={tie("Pár momentov z cesty, ktorá nás priviedla až sem.")} />
          </p>
          <Drawing className="photos__cam rv rv--ink" src={art("camera", "black")} style={delay(120)} />
        </div>
        <PhotoGallery photos={photos} />
      </div>
    </section>
  );
}
