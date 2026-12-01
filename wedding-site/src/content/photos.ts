import type { Photo } from "./types";
import autumnSelfie from "@/assets/photos/autumn-selfie.jpg";
import flowerGarden from "@/assets/photos/flower-garden.jpg";
import together1 from "@/assets/photos/together-1.jpg";
import together2 from "@/assets/photos/together-2.jpg";
import together3 from "@/assets/photos/together-3.jpg";
import together4 from "@/assets/photos/together-4.jpg";
import together5 from "@/assets/photos/together-5.jpg";
import together6 from "@/assets/photos/together-6.jpg";
import together7 from "@/assets/photos/together-7.jpg";

// Regenerate the files with `npm run photos` (strips location metadata).
export const photos: Photo[] = [
  { src: together5, alt: "Barbora a Michal sa bozkávajú pod vŕbou", caption: null, position: "50% 34%" },
  { src: together3, alt: "Rozosmiati Barbora a Michal na skalách nad údoliami", caption: null, position: "50% 50%" },
  { src: together1, alt: "Barbora a Michal na slnečnom námestí", caption: null, position: "50% 35%" },
  { src: together2, alt: "Barbora a Michal v objatí na moste nad Dunajom", caption: null, position: "58% 83%" },
  { src: together6, alt: "Barbora a Michal v slnečných okuliaroch pri vysielači", caption: null, position: "47% 54%" },
  { src: flowerGarden, alt: "Barbora a Michal v kvetinovej záhrade", caption: null, position: "50% 38%" },
  { src: autumnSelfie, alt: "Barbora a Michal, jesenná selfie", caption: null, position: "50% 57%" },
  { src: together4, alt: "Michal bozkáva Barboru na líce v meste", caption: null, position: "50% 45%" },
  { src: together7, alt: "Barbora a Michal v spoločenskom oblečení", caption: null, position: "50% 35%" },
];
