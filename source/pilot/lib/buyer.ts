// The buyer's private page: which one is open, and the only things it may show.
import { z } from "zod";
import { deskSuppliers, isOff } from "./followup.ts";
import { page, type Entry, type Inquiry, type Update } from "./pilot.ts";
import { newest, shortlist, supplierCount } from "./shortlist.ts";

type Page = NonNullable<Entry["page"]>;
export type Answer = Omit<NonNullable<Entry["answer"]>, "page">;
export type BuyerView = Pick<Page, "title" | "intro" | "assumed" | "footer"> & {
  id: string;
  locale: "en" | "km";
  questions: (Omit<Page["questions"][number], "photos"> & {
    photos: { from: "buyer" | "supplier"; src: string }[];
  })[];
  progress: ReturnType<typeof progress>;
  answer?: Answer;
};

const ofRequest = (r: Pick<Inquiry, "reference">, updates: Update[]) =>
  newest(updates).filter((u) => u.reference === r.reference);
// The newest page, if it is still switched on.
export function openPage(r: Pick<Inquiry, "reference">, updates: Update[]) {
  const last = ofRequest(r, updates).find((u) => u.entry.page);
  return last?.entry.page?.on ? last : undefined;
}
// The buyer's last word, with the page it was about.
export function latestAnswer(r: Pick<Inquiry, "reference">, updates: Update[]) {
  const mine = ofRequest(r, updates);
  const sent = mine.find((u) => u.entry.answer);
  const about = mine.find((u) => u.id === sent?.entry.answer?.page)?.entry.page;
  return sent && about
    ? { answer: sent.entry.answer!, page: about, on: sent.created }
    : undefined;
}

// Counts only. A supplier's name, words, price or problem never goes in here.
export function progress(r: Inquiry, updates: Update[]) {
  const suppliers = deskSuppliers(r, updates, new Map()).filter(
    (s) => !isOff(s),
  );
  return shortlist(r, updates).map(({ item, rows }, n) => {
    const able = suppliers.filter((s) => s.lines.includes(n + 1));
    return {
      name: { en: item.name, km: item.khmer?.name ?? item.name },
      quantity: item.quantity,
      found: able.length,
      asked: able.filter((s) => s.talk).length,
      prices: supplierCount(rows.filter((x) => x.share)),
    };
  });
}

// Every field is chosen here, so a new private field cannot slip through.
export function buyerView(
  r: Inquiry,
  updates: Update[],
  photo: (file: number) => string,
): BuyerView | undefined {
  const open = openPage(r, updates);
  if (!open) return;
  const p = open.entry.page!;
  const last = latestAnswer(r, updates)?.answer;
  return {
    id: open.id,
    locale: r.locale === "km" ? "km" : "en",
    title: p.title,
    intro: p.intro,
    assumed: p.assumed,
    footer: p.footer,
    questions: p.questions.map(({ name, ask, why, options, photos }) => ({
      name,
      ask,
      why,
      options,
      photos: photos.map((x) => ({ from: x.from, src: photo(x.file) })),
    })),
    progress: progress(r, updates),
    answer:
      last?.page === open.id
        ? { needed: last.needed, picks: last.picks, note: last.note }
        : undefined,
  };
}

// One line for each question: what the buyer chose, or the guess that stands.
export function answerLines({
  answer,
  page: p,
}: NonNullable<ReturnType<typeof latestAnswer>>) {
  if (!answer.needed) return [];
  return p.questions.map((q, n) => {
    const pick = answer.picks.find((x) => x.question === n);
    const chosen = pick && q.options[pick.option];
    return {
      name: q.name.en,
      confirmed: !!chosen,
      text: chosen
        ? [chosen.label.en, pick.text].filter(Boolean).join(": ")
        : q.options[0].label.en,
    };
  });
}
// Every pick must name a real option, once.
export const fits = (a: Answer, p: Page) =>
  new Set(a.picks.map((x) => x.question)).size === a.picks.length &&
  a.picks.every((x) => !!p.questions[x.question]?.options[x.option]);

// The file the owner opens in the desk: the page's words, with its pictures
// inside. Pictures are stored as private files, not in the entry.
const picture = z
  .object({
    from: z.enum(["buyer", "supplier"]),
    data: z
      .string()
      .max(200000)
      .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/),
  })
  .strict();
const pageFile = page.omit({ token: true, on: true }).extend({
  questions: z.array(
    page.shape.questions.element.extend({
      photos: z.array(picture).max(2).default([]),
    }),
  ),
});
export function readPageFile(text: string, token: string) {
  const { questions, ...rest } = pageFile.parse(JSON.parse(text));
  const photos: string[] = [];
  const made = page.parse({
    ...rest,
    token,
    on: true,
    questions: questions.map((q) => ({
      ...q,
      photos: q.photos.map(({ from, data }) => ({
        from,
        file: photos.push(data) - 1,
      })),
    })),
  });
  return { page: made, photos };
}
