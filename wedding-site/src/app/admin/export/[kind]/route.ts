import { site } from "@/content";
import { isAdmin } from "@/lib/auth";
import { listAnswers } from "@/lib/answers";
import { listInvites } from "@/lib/invites";
import { invitedPlaces, looksLikeAllergy, openPotential, resolveGuests, SIDES, slovakDay, toCsv } from "@/lib/records";
import { PAYER_LABEL, PLACE_LABEL, resolveLodging } from "@/lib/lodging";
import { listLodging } from "@/lib/lodging-store";
import { ALLERGEN_LABEL, MENU_LABEL, NEED_LABEL, OTHER_LABEL, readDiet } from "@/lib/diet";
import { formatStamp } from "@/components/admin/format";

const STATUS = { coming: "príde", declined: "nepríde", waiting: "čaká sa" } as const;

/**
 * CSV downloads for Excel or Sheets: answers, invites, people, kitchen, accommodation.
 * People and counts come from `resolveGuests`, the same as the screens. Signed-in only, never cached.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ kind: string }> }) {
  if (!(await isAdmin())) return new Response("Prihláste sa.", { status: 401 });
  const { kind } = await params;
  const [a, i] = await Promise.all([listAnswers(), listInvites()]);
  if (!a.ok || !i.ok) return new Response("Údaje sa nepodarilo načítať.", { status: 503 });
  const answers = a.data;
  const invites = i.data;
  const g = resolveGuests(answers, invites);
  const household = (id: string) => invites.find((x) => x.id === g.inviteOf[id])?.household ?? "";

  const STAY = { yes: "áno", no: "nie", "": "" } as const;
  let rows: (string | number)[][];
  switch (kind) {
    case "odpovede":
      rows = [
        ["Meno", "Príde", "Počet hostí", "Z toho detí", "Mená hostí", "Strava a alergie", "Záujem o penzión", "Odkaz", "Pozvánka", "Započítaní", "Nahradená novšou", "Prijaté", "Zdroj"],
        ...answers.map((x) => [
          x.name,
          x.attending ? "áno" : "nie",
          x.attending ? x.guests : 0,
          x.kids.filter(Boolean).length,
          x.party.join(", "),
          x.dietary,
          x.attending ? STAY[x.stay] : "",
          x.message,
          household(x.id),
          g.counted[x.id] ?? 0,
          x.id in g.superseded ? "áno" : "",
          formatStamp(x.submittedAt),
          x.source === "admin" ? "ručne" : "web",
        ]),
      ];
      break;
    case "pozvani":
      rows = [
        ["Domácnosť", "Mená", "Pozvaných", "Potenciálni", "Strana", "Skupina", "Stav", "Prídu", "Kontakt", "Poznámka", "Pripomenuté"],
        ...invites.map((x) => {
          const st = g.invites[x.id];
          return [
            x.household,
            x.members.map((m) => (!x.potential && x.potentialMembers.includes(m) ? `${m} (možno)` : m)).join(", "),
            invitedPlaces(x, st.realized),
            x.potential ? 0 : openPotential(x, st),
            SIDES[x.side],
            x.group,
            x.potential ? (st.status === "declined" ? "Zatiaľ nepozvaní, odmietli" : "Zatiaľ nepozvaní") : STATUS[st.status],
            st.coming,
            x.contact,
            x.note,
            x.remindedAt ? formatStamp(x.remindedAt) : "",
          ];
        }),
      ];
      break;
    case "hostia":
      rows = [
        ["Meno", "Vek", "Domácnosť", "Strana", "Skupina", "Strava a alergie"],
        ...g.people.map((p) => [
          p.name,
          p.kid ? "dieťa" : "dospelý",
          p.household,
          p.side ? SIDES[p.side] : "",
          p.group,
          p.dietary,
        ]),
      ];
      break;
    case "kuchyna":
      rows = [
        ["Meno", "Vek", "Menu", "Úpravy", "Alergény", "Možná alergia", "Strava a alergie (text hosťa)", "Domácnosť"],
        ...g.people
          .filter((p) => readDiet(p.dietary).noted)
          .map((p) => {
            const d = readDiet(p.dietary);
            return [
              p.name,
              p.kid ? "dieťa" : "dospelý",
              MENU_LABEL[d.menu],
              [...d.needs.map((n) => NEED_LABEL[n]), ...(d.other ? [OTHER_LABEL] : [])].join(", "),
              d.allergens.map((a) => ALLERGEN_LABEL[a]).join(", "),
              looksLikeAllergy(p.dietary) ? "áno" : "",
              p.dietary,
              p.household,
            ];
          }),
      ];
      break;
    case "ubytovanie": {
      // A missing table (migration not applied) still exports who asked in the RSVP.
      const stored = await listLodging();
      const contact = (inviteId: string | null) => invites.find((x) => x.id === inviteId)?.contact ?? "";
      const inviteOf = new Map(g.people.map((p) => [`g:${p.inviteId ?? p.answerId}`, p.inviteId]));
      const SOURCE = { rsvp: "z odpovede", added: "pridaný", manual: "mimo hostí" } as const;
      rows = [
        ["Domácnosť", "Meno", "Vek", "Miesto", "Upresnenie", "Kto platí", "Zdroj", "Kontakt"],
        ...resolveLodging(g.people, answers, stored.ok ? stored.data : [], invites)
          .staying.sort((x, y) => x.household.localeCompare(y.household, "sk") || Number(x.kid) - Number(y.kid))
          .map((l) => [
            l.household,
            l.name,
            l.kid ? "dieťa" : "dospelý",
            PLACE_LABEL[l.place],
            l.placeNote,
            PAYER_LABEL[l.payer],
            SOURCE[l.source],
            contact(inviteOf.get(l.groupKey) ?? null),
          ]),
      ];
      break;
    }
    default:
      return new Response("Neznámy export.", { status: 404 });
  }

  const file = `svadba-${site.date}-${kind}-${slovakDay(new Date())}.csv`;
  return new Response(toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${file}"`,
      "Cache-Control": "no-store",
    },
  });
}
