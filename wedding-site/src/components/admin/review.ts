// What each review item says and where it leads. Safe for client and server.
import { reviewKey, type Invite, type Review, type StoredAnswer } from "@/lib/records";
import type { MatchKind } from "@/lib/match";
import { plural } from "./format";

export interface ReviewText {
  key: string;
  title: string;
  detail: string;
  href: string;
}

export const MATCH_LABEL: Record<MatchKind, string> = {
  exact: "rovnaké meno",
  alias: "to isté meno inak",
  similar: "podobné meno",
  surname: "rovnaké priezvisko",
  first: "len krstné meno",
};

/** Short labels for flags on a row. */
export const FLAG: Record<Review["kind"], string> = {
  unlinked: "Bez pozvánky",
  ambiguous: "Viac pozvánok",
  spans: "Z viacerých pozvánok",
  duplicate: "Opakovaná odpoveď",
  conflict: "Áno aj nie",
  over: "Viac ľudí",
  extra: "Navyše",
  potentialInvite: "Potenciálna pozvánka",
  potentialPlace: "Potenciálne miesto",
};

export function describeReview(r: Review, answers: Map<string, StoredAnswer>, invites: Map<string, Invite>): ReviewText {
  const key = reviewKey(r);
  switch (r.kind) {
    case "unlinked": {
      const a = answers.get(r.answerId);
      return {
        key,
        title: a?.name ?? "Odpoveď",
        detail: a?.attending === false
          ? "Meno sa nenašlo na žiadnej pozvánke a odpoveď je „nie“. Priraďte ju, alebo ju označte, že je len na vedomie."
          : "Meno sa nenašlo na žiadnej pozvánke. Priraďte ju.",
        href: `/admin/odpovede?id=${r.answerId}`,
      };
    }
    case "ambiguous": {
      const a = answers.get(r.answerId);
      return {
        key,
        title: a?.name ?? "Odpoveď",
        detail: "Rovnaké meno je na viacerých pozvánkach. Vyberte správnu.",
        href: `/admin/odpovede?id=${r.answerId}`,
      };
    }
    case "spans": {
      const a = answers.get(r.answerId);
      return {
        key,
        title: a?.name ?? "Odpoveď",
        detail: "V odpovedi sú ľudia z viacerých pozvánok. Priraďte ju k pozvánke toho, kto odpovedal; kto sa už ráta na svojej pozvánke, nezaráta sa dvakrát.",
        href: `/admin/odpovede?id=${r.answerId}`,
      };
    }
    case "duplicate": {
      const inv = r.inviteId ? invites.get(r.inviteId) : undefined;
      // The first id is the newer answer, the one counted; open an older one, the likely leftover.
      const older = r.answerIds[r.answerIds.length - 1];
      const n = r.answerIds.length;
      return {
        key,
        title: inv?.household ?? r.people[0] ?? "Odpoveď",
        detail:
          n > 1
            ? `${n} ${plural(n, ["odpoveď", "odpovede", "odpovedí"])} od rôznych ľudí menujú tých istých hostí (${r.people.join(", ")}). Každého rátame raz, z novšej odpovede. Ak to sedí, označte to ako vyriešené.`
            : `V jednej odpovedi je to isté meno dvakrát (${r.people.join(", ")}). Rátame ho raz.`,
        href: `/admin/odpovede?id=${older}`,
      };
    }
    case "conflict": {
      const inv = invites.get(r.inviteId);
      return {
        key,
        title: inv?.household ?? "Pozvánka",
        detail: "Niekto, kto sa ráta ako „príde“, v inej odpovedi napísal „nie“. Overte si, ako to je: nechajte platiť jednu odpoveď, alebo to označte ako vyriešené.",
        href: `/admin/pozvani?id=${r.inviteId}`,
      };
    }
    case "over": {
      const inv = invites.get(r.inviteId);
      return {
        key,
        title: inv?.household ?? "Pozvánka",
        detail: `Prídu ${r.coming} ${plural(r.coming, ["človek", "ľudia", "ľudí"])}, pozvánka je pre ${r.expected}. Zvýšte počet na pozvánke, ozvite sa hosťom, alebo to označte ako vyriešené.`,
        href: `/admin/pozvani?id=${r.inviteId}`,
      };
    }
    case "extra": {
      const inv = invites.get(r.inviteId);
      const names = r.people.map((p) => (p.alsoOn ? `${p.name} (aj na pozvánke ${invites.get(p.alsoOn)?.household ?? "?"})` : p.name)).join(", ");
      return {
        key,
        title: inv?.household ?? "Pozvánka",
        detail: `Prídu aj ľudia, s ktorými pozvánka nepočíta: ${names}. Pridajte ich na pozvánku, alebo ich nerátajte.`,
        href: `/admin/odpovede?filter=kontrola`,
      };
    }
    case "potentialInvite": {
      const inv = invites.get(r.inviteId);
      return {
        key,
        title: inv?.household ?? "Pozvánka",
        detail: `Prišla odpoveď „áno“ na potenciálnu pozvánku (${r.people.join(", ")}). Do počtov sa zaráta, až keď ju presuniete medzi aktívne.`,
        href: `/admin/pozvani?id=${r.inviteId}`,
      };
    }
    case "potentialPlace": {
      const inv = invites.get(r.inviteId);
      return {
        key,
        title: inv?.household ?? "Pozvánka",
        detail: `Na potenciálnom mieste bez mena: ${r.people.map((p) => p.name).join(", ")}. Do počtov sa zaráta po potvrdení; ak s ním nepočítate, nerátajte ho.`,
        href: `/admin/odpovede?filter=kontrola`,
      };
    }
  }
}
