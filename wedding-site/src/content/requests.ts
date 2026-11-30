import type { Request } from "./types";

// Keep the requests in the order of the day.
export const requestsIntro =
  "Tri maličkosti, o ktoré vás prosíme, aby bol ten deň taký, aký si ho predstavujeme. Idú v poradí dňa.";

export const requests: Request[] = [
  {
    id: "obuv",
    when: "Keď sa chystáte",
    title: "Pohodlná obuv",
    text: "Väčšinu dňa strávime v záhrade a v stodole, kde sa tenké opätky ľahko zaboria do trávy. Ak sa nechcete vzdať lodičiek, pribaľte si aspoň niečo pohodlné na prezutie. Tancovať sa bude dlho.",
    drawing: "dance-twirl",
    tint: ["sage", "butter"],
  },
  {
    id: "dary",
    when: "Pri gratuláciách",
    title: "Namiesto darov a kytíc",
    text: "Najväčším darom pre nás je, že budete pri tom. Ak by ste nás predsa chceli obdarovať, najviac nám pomôže finančný príspevok do začiatkov nášho spoločného života. A namiesto kytice nám pokojne prineste žreb. Kvety by do rána zvädli, žreb nám možno ešte prinesie šťastie.",
    drawing: "sealed-envelope",
    tint: ["peony", "apricot"],
  },
  {
    id: "bunda",
    when: "Keď padne noc",
    title: "Niečo teplé na večer",
    text: "Hoci bude máj, večery vonku vedia byť ešte chladné a v noci sa poriadne ochladí. Vezmite si so sebou bundu alebo teplejší sveter, aby ste s nami vydržali až do rána.",
    drawing: "lantern",
    tint: ["butter", "peony"],
  },
];
