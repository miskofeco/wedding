// What each review item says and where it leads. Safe for client and server.
import type { Invite, Review, StoredAnswer } from "@/lib/records";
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
  duplicate: "Opakovaná odpoveď",
  conflict: "Áno aj nie",
  over: "Viac ľudí",
  extra: "Navyše",
  potentialInvite: "Zatiaľ nepozvaní",
  potentialPlace: "Potenciálne miesto",
};

export function describeReview(r: Review, answers: Map<string, StoredAnswer>, invites: Map<string, Invite>): ReviewText {
  switch (r.kind) {
    case "unlinked": {
      const a = answers.get(r.answerId);
      return {
        key: `u-${r.answerId}`,
        title: a?.name ?? "Odpoveď",
        detail: "Meno sa nenašlo na žiadnej pozvánke. Priraďte ju.",
        href: `/admin/odpovede?id=${r.answerId}`,
      };
    }
    case "ambiguous": {
      const a = answers.get(r.answerId);
      return {
        key: `a-${r.answerId}`,
        title: a?.name ?? "Odpoveď",
        detail: "Rovnaké meno je na viacerých pozvánkach. Vyberte správnu.",
        href: `/admin/odpovede?id=${r.answerId}`,
      };
    }
    case "duplicate": {
      const inv = r.inviteId ? invites.get(r.inviteId) : undefined;
      // The first id is the newer answer, the one counted; open an older one, the likely leftover.
      const older = r.answerIds[r.answerIds.length - 1];
      const n = r.answerIds.length;
      return {
        key: `d-${r.answerIds.join("-")}`,
        title: inv?.household ?? r.people[0] ?? "Odpoveď",
        detail:
          n > 1
            ? `${n} ${plural(n, ["odpoveď", "odpovede", "odpovedí"])} za tých istých ľudí (${r.people.join(", ")}). Rátame ich z novšej; kto je len v staršej, ráta sa tiež. Staršiu môžete zmazať.`
            : `V jednej odpovedi je to isté meno dvakrát (${r.people.join(", ")}). Rátame ho raz.`,
        href: `/admin/odpovede?id=${older}`,
      };
    }
    case "conflict": {
      const inv = invites.get(r.inviteId);
      return {
        key: `c-${r.inviteId}`,
        title: inv?.household ?? "Pozvánka",
        detail: "Jedna odpoveď hovorí áno, iná nie. Overte si, ako to je, a nesprávnu zmažte.",
        href: `/admin/pozvani?id=${r.inviteId}`,
      };
    }
    case "over": {
      const inv = invites.get(r.inviteId);
      return {
        key: `o-${r.inviteId}`,
        title: inv?.household ?? "Pozvánka",
        detail: `Prídu ${r.coming} ${plural(r.coming, ["človek", "ľudia", "ľudí"])}, pozvánka je pre ${r.expected}. Zvýšte počet na pozvánke, alebo sa ozvite hosťom.`,
        href: `/admin/pozvani?id=${r.inviteId}`,
      };
    }
    case "extra": {
      const inv = invites.get(r.inviteId);
      const names = r.people.map((p) => (p.alsoOn ? `${p.name} (aj na pozvánke ${invites.get(p.alsoOn)?.household ?? "?"})` : p.name)).join(", ");
      return {
        key: `x-${r.inviteId}`,
        title: inv?.household ?? "Pozvánka",
        detail: `Prídu aj ľudia, s ktorými pozvánka nepočíta: ${names}. Pridajte ich na pozvánku, alebo sa ozvite hosťom.`,
        href: `/admin/odpovede?filter=kontrola`,
      };
    }
    case "potentialInvite": {
      const inv = invites.get(r.inviteId);
      return {
        key: `pi-${r.inviteId}`,
        title: inv?.household ?? "Pozvánka",
        detail: r.people.length
          ? `Odpovedali zatiaľ nepozvaní hostia (${r.people.join(", ")}). Do počtov sa zarátajú, až keď pozvánku presuniete medzi aktívne.`
          : "Prišla odpoveď „nie“ od zatiaľ nepozvaných hostí. Presuňte pozvánku medzi aktívne, alebo ju vymažte.",
        href: `/admin/pozvani?id=${r.inviteId}`,
      };
    }
    case "potentialPlace": {
      const inv = invites.get(r.inviteId);
      return {
        key: `pp-${r.inviteId}`,
        title: inv?.household ?? "Pozvánka",
        detail: `Na potenciálnom mieste bez mena: ${r.people.map((p) => p.name).join(", ")}. Do počtov sa zaráta po potvrdení.`,
        href: `/admin/odpovede?filter=kontrola`,
      };
    }
  }
}
