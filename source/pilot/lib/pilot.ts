import { z } from "zod";
import type { StoredFile } from "./files";
import { registration } from "./research.ts";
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
const offer = z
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
  })
  .strict();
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
// Records kept beside the conversation. None of them is a supplier's reply status.
const records = [
  "Outreach",
  "Contact",
  "Registration",
  "Paper",
  "Offer",
  "Shared",
  "Brief",
  "Reuse",
] as const;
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
        channel: z.enum(["Email", "Telegram", "Voice"]),
        language: z.enum(["km", "en"]),
      })
      .strict()
      .optional(),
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
    brief: brief.optional(),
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
  .refine((e) => (e.stage === "Brief") === !!e.brief)
  .refine(
    (e) =>
      !["Registration", "Paper", "Offer", "Shared", "Brief", "Reuse"].includes(
        e.stage,
      ) ||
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
export const supplierKey = (s: string) =>
  s.normalize("NFKC").toLowerCase().trim().replace(/\s+/gu, " ");
// The newest finding for this supplier name, from any request.
export const correctionFor = (updates: Update[], supplier: string) =>
  updates.find(
    ({ entry: e }) =>
      e.registration && supplierKey(e.supplier) === supplierKey(supplier),
  );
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
export function question(e: Entry) {
  if (e.next) return e.next;
  switch (e.stage) {
    case "Payment conflict":
      return "Can you accept the buyer’s payment terms at the quoted price?";
    case "Needs details":
      return "Can you confirm stock for the full quantity and the total including delivery and tax?";
    case "Contact":
      return "Check the supplier contact before sending.";
    case "Registration":
      return "Ask for the registration certificate.";
    case "Outreach":
      return "Wait for a supplier reply.";
    case "Price record":
      return "Keep proof of this historical price.";
    case "Lead":
      return "Can you supply the requested items and quote your best price for the full quantity?";
    case "Waiting for reply":
      return "Have you had a chance to check the request and confirm availability?";
    case "For review":
      return "Check the written offer against the original request before sharing it.";
    case "Paper":
      return "Check the certificate before relying on it.";
    case "Offer":
      return "Confirm the offer in writing.";
    case "Shared":
      return "Ask the buyer which suppliers entered their process.";
    case "Brief":
      return "Ask the buyer for anything still missing.";
    case "Reuse":
      return "Check that the saved papers are still current.";
    case "Declined":
      return "Find another supplier for the uncovered items.";
  }
}

export function reviewed(r: Inquiry, items: Update[]) {
  if (r.queued) return [];
  return current(items.filter((u) => u.reference === r.reference))
    .filter(
      ({ entry: e, created }) =>
        e.verified &&
        e.stage === "For review" &&
        Number(e.total) > 0 &&
        (!r.checkedAt || Date.parse(created) >= Date.parse(r.checkedAt)),
    )
    .sort((a, b) => Number(a.entry.total) - Number(b.entry.total));
}

// Only fields explicitly intended for the buyer. Never include notes or source links.
export function buyerDraft(r: Inquiry, updates: Update[]) {
  const offers = reviewed(r, updates);
  if (!offers.length) return "";
  const km = r.locale === "km";
  const lines =
    r.research?.items.map((i) =>
      [
        i.quantity ?? "?",
        km && i.khmer ? i.khmer.unit : i.unit,
        km && i.khmer ? i.khmer.name : i.name,
      ].join(" "),
    ) ?? [];
  const options = offers.map(({ entry: e }, n) =>
    [
      n +
        1 +
        ". " +
        e.supplier +
        " · " +
        Number(e.total).toLocaleString("en-US", {
          style: "currency",
          currency: "USD",
        }) +
        " USD",
      e.terms,
    ]
      .filter(Boolean)
      .join(" — "),
  );
  return [
    r.reference === "EXAMPLE" ? "SAMPLE ONLY · Fictional quotes" : "",
    (km ? "សួស្តី " : "Hi ") + r.name + ",",
    (km ? "សម្រង់តម្លៃសរុបសម្រាប់សំណើ " : "Here are the full-order quotes for ") +
      r.reference +
      (r.delivery ? " · " + r.delivery : ""),
    lines.join("\n"),
    options.join("\n"),
    offers.length > 1
      ? (km ? "តម្លៃសរុបទាបបំផុតគឺពី " : "The lowest reviewed total is from ") +
        offers[0].entry.supplier +
        "."
      : "",
    km
      ? "សូមប្រាប់យើងថាតើអ្នកចង់ឱ្យយើងបញ្ជាក់ជម្រើសមួយណា។ យើងមិនទាន់បានបញ្ជាទិញទេ។"
      : "Which option would you like us to reconfirm? No order has been placed.",
    "Keoyet",
  ]
    .filter(Boolean)
    .join("\n\n");
}
