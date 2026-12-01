import type { CSSProperties } from "react";
import { photos } from "@/content/photos";
import { art } from "@/lib/art";
import { tie } from "@/lib/format";
import { Drawing } from "../Drawing";
import { PhotoGallery } from "../PhotoGallery";
import { Write } from "../Write";

export function Photos() {
  return (
    <section className="photos" id="fotky" aria-labelledby="ph-h">
      <div className="wrap">
        <div className="photos__head" data-rv-group="">
          <h2 id="ph-h" className="rv rv--write">
            <Write text="Naše chvíle doteraz" />
          </h2>
          <Drawing className="sprig rv rv--ink" src={art("rose-border", "black")} style={{ "--d": "500ms" } as CSSProperties} />
          <p className="lead rv rv--write" style={{ "--d": "450ms" } as CSSProperties}>
            <Write mode="prose" text={tie("Pár momentov z cesty, ktorá nás priviedla až sem.")} />
          </p>
          <Drawing className="photos__cam rv rv--ink" src={art("camera", "black")} style={{ "--d": "120ms" } as CSSProperties} />
        </div>
        <PhotoGallery photos={photos} />
      </div>
    </section>
  );
}
