import { site } from "@/content";
import { isAdmin } from "@/lib/auth";
import { listAnswers } from "@/lib/answers";
import { listInvites } from "@/lib/invites";
import { invitedPlaces, looksLikeAllergy, resolveGuests, SIDES, slovakDay, stayUnits, toCsv } from "@/lib/records";
import { ALLERGEN_LABEL, MENU_LABEL, NEED_LABEL, OTHER_LABEL, readDiet } from "@/lib/diet";
import { formatStamp } from "@/components/admin/format";

const STATUS = { coming: "príde", declined: "nepríde", waiting: "čaká sa" } as const;

/**
 * CSV downloads for Excel or Sheets: answers, invites, people, kitchen, guesthouse.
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
  const STAY_TEXT = { yes: "áno", no: "nie", "": "neodpovedali" } as const;

  const STAY = { yes: "áno", no: "nie", "": "" } as const;
  let rows: (string | number)[][];
  switch (kind) {
    case "odpovede":
      rows = [
        ["Meno", "Príde", "Počet hostí", "Z toho detí", "Mená hostí", "Strava a alergie", "Záujem o penzión", "Odkaz", "Pozvánka", "Započítaní", "Prijaté", "Zdroj"],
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
            x.potential ? `celá pozvánka (${x.expected})` : x.expected - invitedPlaces(x, st.realized),
            SIDES[x.side],
            x.group,
            STATUS[st.status],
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
    case "penzion":
      rows = [
        ["Domácnosť", "Záujem", "Ľudí", "Mená", "Kontakt"],
        ...stayUnits(answers, invites, g)
          .filter((u) => u.stay !== "no")
          .sort((a, b) => (a.stay === b.stay ? a.label.localeCompare(b.label, "sk") : a.stay === "yes" ? -1 : 1))
          .map((u) => [u.label, STAY_TEXT[u.stay], u.people, u.names.join(", "), u.contact]),
      ];
      break;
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
