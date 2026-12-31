import { z } from "zod";
import type { StoredFile } from "./files";
import { registration } from "./research.ts";
import { phonePattern } from "./outreach.ts";
export const stages = [
  "Lead",
  "Waiting for reply",
  "Needs details",
  "Payment conflict",
  "For review",
  "Declined",
  "Price record",
] as const;
export const paperKinds = [
  "Registration",
  "Patent tax",
  "VAT",
  "Sample invoice",
] as const;
export const paperStatuses = [
  "Received",
  "Checked",
  "None",
  "Problem",
] as const;
export const pictureAnswers = ["Needed", "Clear", "Not needed"] as const;
export const artworkAnswers = [
  "Unknown",
  "Not needed",
  "Needed",
  "Have it",
] as const;
const paper = z
  .object({
    kind: z.enum(paperKinds),
    status: z.enum(paperStatuses),
    year: z.number().int().min(2020).max(2100).optional(),
    checkedOn: z.string().date().optional(),
    method: z.string().trim().min(1).max(120).optional(),
  })
  .strict()
  .refine((p) => (p.status === "Checked") === !!(p.checkedOn && p.method))
  .refine(
    (p) =>
      (p.kind === "Patent tax" &&
        ["Received", "Checked"].includes(p.status)) === !!p.year,
  );
// One supplier's price for one line of the buyer's list.
export const offer = z
  .object({
    line: z.number().int().positive().max(100),
    item: z.string().trim().min(1).max(180),
    quantity: z.number().positive().finite(),
    unit: z.string().trim().min(1).max(50),
    unitPrice: z.number().positive().finite(),
    currency: z.enum(["USD", "KHR"]),
    vat: z.enum(["Included", "Not included", "Not charged", "Unknown"]),
    delivery: z.string().trim().max(240),
    payment: z.string().trim().max(240),
    validUntil: z.string().date().optional(),
    // The operator holds the price in writing: a message, file or photo.
    written: z.boolean(),
    // Which of the supplier's models this is, when it offers more than one.
    model: z.string().trim().min(1).max(60).optional(),
    // What sets the goods apart, one "Name: value" on each line. The buyer
    // compares the same names side by side.
    facts: z
      .string()
      .trim()
      .regex(/^[^:\n]{1,40}: [^\n]{1,80}(?:\n[^:\n]{1,40}: [^\n]{1,80}){0,7}$/)
      .optional(),
    // Why we suggest this one. The newest suggestion for an item wins.
    pick: z.string().trim().min(1).max(160).optional(),
    // The owner keeps this one from the buyer.
    out: z.literal(true).optional(),
    // Priced with a logo we assumed for this supplier, not one the buyer needs.
    logo: z.literal(true).optional(),
    // How the goods differ from the request. The buyer sees it.
    differs: z.string().trim().max(400).optional(),
    // Claude read this price. It stays hidden from the buyer until the owner
    // compares it with the original.
    unchecked: z.literal(true).optional(),
  })
  .strict();
const short = z
  .object({
    en: z.string().trim().min(1).max(200),
    km: z.string().trim().min(1).max(200),
  })
  .strict();
// What stands behind one supplier's price for one model: its photo, the clip or
// picture where the price was given, and what is still to ask about the goods.
// The newest of each counts. Files are numbered in the entry's own list.
export const proof = z
  .object({
    line: z.number().int().positive().max(100),
    model: z.string().trim().min(1).max(60).optional(),
    photo: z.number().int().min(0).max(19).optional(),
    proof: z
      .object({
        // Missing when nobody kept a recording or picture.
        file: z.number().int().min(0).max(19).optional(),
        // The proof goes away when the price changes.
        unitPrice: z.number().positive().finite(),
      })
      .strict()
      .optional(),
    // Leave out to keep the questions, or send none to clear them.
    ask: z.array(short).max(6).optional(),
    // Whether the goods do what the item needs, by the need's English name.
    // One left out is unknown, so the supplier is asked.
    meets: z
      .array(
        z
          .object({
            need: z.string().trim().min(1).max(60),
            ok: z.boolean(),
            because: short,
          })
          .strict(),
      )
      .max(4)
      .optional(),
  })
  .strict()
  .refine((p) => p.photo !== undefined || p.proof || p.ask || p.meets);
// What suppliers need to know before they can price a request. The newest
// complete answer wins, so each save repeats every field.
const brief = z
  .object({
    delivery: z.string().trim().max(500),
    neededBy: z.string().trim().max(120),
    payment: z.string().trim().max(240),
    invoice: z.string().trim().max(240),
    // The buyer answered the open questions from research.
    clarified: z.boolean(),
    // The buyer accepts shops that are not confirmed as registered. Left out,
    // registration is required.
    anyShop: z.literal(true).optional(),
    items: z
      .array(
        z
          .object({
            item: z.string().trim().min(1).max(180),
            picture: z.enum(pictureAnswers),
            artwork: z.enum(artworkAnswers),
          })
          .strict(),
      )
      .max(100),
  })
  .strict();
const words = z
  .object({
    en: z.string().trim().min(1).max(700),
    km: z.string().trim().min(1).max(700),
  })
  .strict();
// The buyer's private page: a few questions, each with our guess marked.
// Whoever holds the token can open it, until a newer entry switches it off.
export const page = z
  .object({
    token: z.string().regex(/^[a-f0-9]{64}$/),
    on: z.boolean(),
    title: words,
    intro: words,
    questions: z
      .array(
        z
          .object({
            name: words,
            ask: words,
            why: words,
            // Which of the entry's files, and whose picture it is.
            photos: z
              .array(
                z
                  .object({
                    file: z.number().int().min(0).max(19),
                    from: z.enum(["buyer", "supplier"]),
                  })
                  .strict(),
              )
              .max(2),
            // The first option is our guess. A prompt opens a text box.
            options: z
              .array(
                z.object({ label: words, prompt: words.optional() }).strict(),
              )
              .min(2)
              .max(5),
          })
          .strict(),
      )
      .min(1)
      .max(12),
    assumed: z.array(words).max(12),
    footer: words,
  })
  .strict();
// What the buyer sent back. A question missing here was skipped: our guess
// stands, but the buyer never confirmed it.
export const answer = z
  .object({
    page: z.string().uuid(),
    // Older pages asked this first. Now a page asks it like any other question.
    needed: z.boolean().optional(),
    picks: z
      .array(
        z
          .object({
            question: z.number().int().min(0),
            option: z.number().int().min(0),
            text: z.string().trim().max(500),
          })
          .strict(),
      )
      .max(12),
    note: z.string().trim().max(1000),
  })
  .strict();
// Why the owner ruled a supplier out. Research reads these before it suggests one.
export const misfitReasons = [
  "Wrong product",
  "Too expensive",
  "Too small",
] as const;
// Records kept beside the conversation. None of them is a supplier's reply status.
const records = [
  "Outreach",
  "Contact",
  "Registration",
  "Paper",
  "Offer",
  "Proof",
  "Shared",
  "Brief",
  "Page",
  "Answer",
  "Reuse",
  "Match",
  "Logo",
  "Closed",
  "Fit",
] as const;
// Entries about the buyer, which name no supplier.
export const isBuyerEntry = (e: Pick<Entry, "stage">) =>
  ["Shared", "Brief", "Page", "Answer"].includes(e.stage);
export const entry = z
  .object({
    supplier: z.string().trim().min(1).max(120),
    stage: z.union([z.enum(stages), z.enum(records)]),
    contact: z
      .object({
        email: z
          .string()
          .trim()
          .email()
          .max(160)
          .regex(/^[a-z0-9_+.'-]+@[a-z0-9.-]+\.[a-z]{2,}$/i)
          .nullable(),
        telegram: z
          .string()
          .regex(/^@[a-z0-9_]{4,32}$/i)
          .nullable(),
        // Entries from before 25 Dec 2026 have none.
        phone: z.string().regex(phonePattern).nullable().optional(),
      })
      .strict()
      .optional(),
    // The owner's own finding. It outranks the register check in the research.
    registration: registration
      .innerType()
      .pick({ status: true, number: true, url: true })
      .strict()
      .optional(),
    sent: z
      .object({
        channel: z.enum(["Email", "Telegram", "Voice", "Phone"]),
        language: z.enum(["km", "en"]),
        // Which draft was sent. Entries from before 25 Dec 2026 have none.
        message: z.enum(["check", "quote", "follow", "confirm"]).optional(),
      })
      .strict()
      .optional(),
    // Whether the business has stopped trading, which a register entry never shows.
    closed: z.boolean().optional(),
    // Whether this supplier suits the request. "items" says for what.
    fit: z.boolean().optional(),
    reason: z.enum(misfitReasons).optional(),
    // Item names. Match: what this supplier could sell. Logo: what it prices
    // with a logo although the buyer did not ask for one.
    items: z.array(z.string().trim().min(1).max(180)).max(100).optional(),
    note: z.string().trim().min(1).max(3000),
    total: z
      .string()
      .trim()
      .regex(/^(?:[0-9]{1,10}(?:\.[0-9]{1,2})?)?$/),
    next: z.string().trim().max(800),
    verified: z.boolean(),
    price: z
      .object({
        kind: z.enum(["Quoted", "Paid", "Advertised"]),
        quoteId: z.string().uuid().optional(),
        market: z.string().trim().max(120).optional(),
        confirmed: z.literal(true).optional(),
        item: z.string().trim().min(1).max(180),
        specs: z.string().trim().max(1400),
        currency: z.enum(["USD", "KHR"]),
        quantity: z.number().positive().finite(),
        unit: z.string().trim().min(1).max(50),
        unitPrice: z.number().positive().finite(),
        date: z
          .string()
          .date()
          .refine(
            (d) =>
              d <=
              new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10),
          ),
        terms: z.string().trim().min(1).max(500),
      })
      .strict()
      .refine((p) => !p.quoteId || p.kind === "Paid")
      .refine(
        (p) =>
          !p.confirmed || (p.kind !== "Advertised" && !!p.specs && !!p.market),
      )
      .optional(),
    terms: z.string().trim().max(500).optional(),
    paper: paper.optional(),
    offer: offer.optional(),
    proof: proof.optional(),
    brief: brief.optional(),
    page: page.optional(),
    answer: answer.optional(),
  })
  .strict()
  .refine((e) =>
    e.stage === "Contact" ? !!e.contact && !e.verified && !e.total : !e.contact,
  )
  .refine((e) =>
    e.stage === "Outreach" ? !!e.sent && !e.verified && !e.total : !e.sent,
  )
  .refine((e) =>
    e.stage === "Price record"
      ? !!e.price && !e.total && !e.verified
      : !e.price,
  )
  .refine((e) => (e.stage === "Registration") === !!e.registration)
  .refine((e) => (e.stage === "Paper") === !!e.paper)
  .refine((e) => (e.stage === "Offer") === !!e.offer)
  .refine((e) => (e.stage === "Proof") === !!e.proof)
  .refine((e) => (e.stage === "Brief") === !!e.brief)
  .refine((e) => (e.stage === "Page") === !!e.page)
  .refine((e) => (e.stage === "Answer") === !!e.answer)
  .refine((e) => ["Match", "Logo", "Fit"].includes(e.stage) === !!e.items)
  .refine((e) => (e.stage === "Fit") === (e.fit !== undefined))
  .refine((e) => !e.reason || e.fit === false)
  .refine((e) => (e.stage === "Closed") === (e.closed !== undefined))
  .refine(
    (e) =>
      ![
        "Registration",
        "Paper",
        "Offer",
        "Proof",
        "Shared",
        "Brief",
        "Page",
        "Answer",
        "Reuse",
        "Match",
        "Logo",
        "Closed",
        "Fit",
      ].includes(e.stage) ||
      (!e.total && !e.verified),
  )
  .refine(
    (e) => e.stage !== "For review" || (e.verified && Number(e.total) > 0),
  );
// Only the server adds files, after storing them. The input schema rejects them.
export type Entry = z.infer<typeof entry> & { files?: StoredFile[] };
export type Update = {
  id: string;
  reference: string;
  created: string;
  entry: Entry;
};
export type Inquiry = Omit<
  typeof import("../db/schema").requests.$inferSelect,
  "submissionId"
> & {
  research?: import("./research").Research | null;
  checkedAt?: string | null;
  queued?: number;
};
// A payment can be recorded independently. Only link genuinely comparable lines.
export function matchesQuote(quote: Entry, paid: Entry) {
  const a = quote.price,
    b = paid.price;
  if (
    !a ||
    !b ||
    a.kind !== "Quoted" ||
    b.kind !== "Paid" ||
    a.date > b.date ||
    quote.supplier !== paid.supplier
  )
    return false;
  return (
    [
      "item",
      "specs",
      "currency",
      "quantity",
      "unit",
      "market",
      "terms",
    ] as const
  ).every((key) => (a[key] ?? "") === (b[key] ?? ""));
}
// One supplier can price several models of one item.
export const modelKey = (o: { line: number; model?: string }) =>
  o.line + " " + supplierKey(o.model ?? "");
export const supplierKey = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u200b-\u200d\ufeff]/g, "")
    .replace(/\u17d2\u178a/g, "\u17d2\u178f")
    .replace(/\u1798\u17d2(?=[\u1780-\u17a2])/g, "\u17c6")
    .replace(
      /[\u17bb\u17c9\u17ca]*([\u17b7-\u17ba])[\u17bb\u17c9\u17ca]*/g,
      "$1",
    )
    .trim()
    .replace(/\s+/gu, " ");
// The newest finding for this supplier name, from any request.
export const correctionFor = (updates: Update[], supplier: string) =>
  updates.find(
    ({ entry: e }) =>
      e.registration && supplierKey(e.supplier) === supplierKey(supplier),
  );
// The newest entry of one kind for this supplier name.
function latest(updates: Update[], stage: Entry["stage"], supplier: string) {
  const key = supplierKey(supplier);
  return updates
    .filter(
      (u) => u.entry.stage === stage && supplierKey(u.entry.supplier) === key,
    )
    .reduce<Update | undefined>(
      (a, b) => (a && a.created >= b.created ? a : b),
      undefined,
    )?.entry;
}
// Whether the owner says this business stopped trading, in any request.
export const closure = (updates: Update[], supplier: string) =>
  !!latest(updates, "Closed", supplier)?.closed;
// The owner's word that it does not suit this request, if so.
export function misfit(updates: Update[], reference: string, supplier: string) {
  const last = latest(
    updates.filter((u) => u.reference === reference),
    "Fit",
    supplier,
  );
  return last?.fit === false ? last : undefined;
}
export function current(updates: Update[]) {
  const seen = new Set<string>();
  return updates.filter(({ entry: e }) => {
    if (
      e.stage === "Price record" ||
      (records as readonly string[]).includes(e.stage)
    )
      return false;
    const key = supplierKey(e.supplier);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
