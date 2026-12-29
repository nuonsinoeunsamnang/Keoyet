import { z } from "zod";
import { phonePattern } from "./outreach.ts";

const required = z.string().trim().min(1);
const both = (max: number) =>
  z.object({ en: required.max(max), km: required.max(max * 2) }).strict();
// What an item is for, and the few things it must do for that. Every option is
// checked against these, and a supplier is asked about the ones still unknown.
export const job = z
  .object({
    goal: both(240),
    needs: z
      .array(
        z
          .object({
            name: both(60),
            why: both(160),
            // Goes to suppliers, so it never names the buyer.
            ask: both(200),
          })
          .strict(),
      )
      .min(1)
      .max(4)
      .refine((n) => new Set(n.map((x) => x.name.en)).size === n.length),
  })
  .strict();
const item = z
  .object({
    name: required.max(180),
    khmer: z
      .object({
        name: required.max(240),
        unit: required.max(60),
        specs: required.max(2000),
      })
      .strict()
      .optional(),
    quantity: z.number().positive().finite().nullable(),
    unit: required.max(50),
    specs: required.max(1400),
    evidence: required.max(180),
    categories: z.array(required.max(100)).max(6).optional(),
    terms: z.array(required.max(180)).min(1).max(8),
    // When the owner last reworded this item. Older prices were for other goods.
    correctedAt: z.string().datetime().optional(),
    job: job.optional(),
  })
  .strict();
export const link = z
  .string()
  .url()
  .max(1000)
  .refine((s) => {
    try {
      const url = new URL(s);
      return (
        url.protocol === "https:" &&
        !url.username &&
        !url.password &&
        url.hostname.includes(".") &&
        !url.hostname.endsWith(".local") &&
        !/^[\d.]+$/.test(url.hostname)
      );
    } catch {
      return false;
    }
  });
// What ties a shop to a company on the Ministry of Commerce register.
export const registration = z
  .object({
    status: z.enum(["confirmed", "likely", "not found"]),
    number: z
      .string()
      .regex(/^\d{6,12}$/)
      .optional(),
    name: required.max(200).optional(),
    url: link.optional(),
    basis: z.array(z.enum(["phone", "email", "address", "number", "owner"])).max(5),
    note: required.max(300).optional(),
    checkedOn: z.string().date(),
  })
  .strict()
  .superRefine((r, ctx) => {
    const found = r.status !== "not found";
    if (
      [r.number, r.name, r.url].some((v) => !!v !== found) ||
      (r.status === "confirmed") !== r.basis.length > 0
    )
      ctx.addIssue({
        code: "custom",
        message: "Confirmed needs a company and matching evidence",
      });
  });
export const lead = z
  .object({
    supplier: required.max(120),
    registration: registration.optional(),
    telegram: z
      .string()
      .regex(/^@[a-zA-Z0-9_]{4,32}$/)
      .nullable(),
    email: z.string().email().max(160).nullable(),
    phone: z.string().regex(phonePattern).nullable().optional(),
    matches: z
      .array(
        z
          .object({
            line: z.number().int().positive(),
            url: link,
            listing: required.max(400),
            basis: z.enum(["model", "product", "shop"]).optional(),
            check: required.max(400),
            checkKm: required.max(600).optional(),
          })
          .strict(),
      )
      .min(1)
      .max(100),
  })
  .strict();
export const photo = z
  .object({
    line: z.number().int().positive(),
    label: required.max(90),
    data: z
      .string()
      .max(150000)
      .regex(
        /^data:image\/(?:jpeg;base64,\/9j\/|png;base64,iVBORw0KGgo)[A-Za-z0-9+/]+={0,2}$/,
      )
      .refine((s) => {
        try {
          return atob(s.split(",")[1]).length > 10;
        } catch {
          return false;
        }
      }),
  })
  .strict();

type Lead = z.infer<typeof lead>;
// Two leads that share any of these are one supplier.
const identities = (l: Lead) =>
  [
    l.supplier.toLowerCase().replace(/[\p{P}\s]/gu, ""),
    l.telegram?.toLowerCase(),
    l.email?.toLowerCase(),
    l.phone,
  ].filter(Boolean) as string[];

export const report = z
  .object({
    photoLines: z.array(z.number().int().positive()).max(24).optional(),
    version: z.literal(2).optional(),
    sources: z
      .array(
        z
          .object({
            source: required.max(100),
            url: link,
            detail: required.max(480),
          })
          .strict(),
      )
      .max(40)
      .optional(),
    items: z.array(item).max(100),
    leads: z.array(lead).max(200),
    questions: z.array(required.max(300)).max(15),
    photos: z.array(photo).max(24).optional(),
  })
  .strict()
  .superRefine((r, ctx) => {
    for (const photo of r.photos ?? [])
      if (photo.line > r.items.length)
        ctx.addIssue({ code: "custom", message: "Unknown image item" });
    if (
      r.version === 2 &&
      (r.items.some((i) => !i.khmer) ||
        r.leads.some((l) => l.matches.some((m) => !m.checkKm)))
    )
      ctx.addIssue({ code: "custom", message: "Provide both languages" });
    const seen = new Set<string>();
    if (!r.items.length && !r.questions.length)
      ctx.addIssue({ code: "custom", message: "Explain missing items" });
    for (const l of r.leads) {
      for (const key of identities(l)) {
        if (seen.has(key))
          ctx.addIssue({
            code: "custom",
            message: "Combine duplicate suppliers",
          });
        seen.add(key);
      }
      for (const m of l.matches)
        if (m.line > r.items.length)
          ctx.addIssue({ code: "custom", message: "Unknown item" });
    }
  });
export type Research = z.infer<typeof report>;
// Research adds to what a request already has. A supplier leaves the list only
// when the owner says so, because replies and prices hang on it. Prices also
// hang on each item's name and place, so it returns null when one has moved.
export function addResearch(before: Research, after: Research) {
  if (before.items.some((i, n) => i.name !== after.items[n]?.name)) return null;
  let kept = before.leads;
  const found = after.leads.map((l) => {
    const keys = identities(l);
    const isSame = (k: Lead) => identities(k).some((x) => keys.includes(x));
    const same = kept.filter(isSame);
    kept = kept.filter((k) => !isSame(k));
    return same.reduce<Lead>(
      (now, old) => ({
        // The log knows a supplier by its first name here.
        supplier: same[0].supplier,
        telegram: now.telegram ?? old.telegram,
        email: now.email ?? old.email,
        phone: now.phone ?? old.phone,
        registration: now.registration ?? old.registration,
        matches: [
          ...now.matches,
          ...old.matches.filter(
            (m) => !now.matches.some((n) => n.line === m.line),
          ),
        ],
      }),
      l,
    );
  });
  return {
    ...after,
    items: after.items.map((i, n) => ({
      ...i,
      correctedAt: before.items[n]?.correctedAt,
      job: i.job ?? before.items[n]?.job,
    })),
    leads: [...found, ...kept],
    // A photo stays until a new one is found for its item.
    photos: [
      ...(after.photos ?? []),
      ...(before.photos ?? []).filter(
        (p) => !after.photos?.some((x) => x.line === p.line),
      ),
    ],
  };
}
export function rankedLeads(leads: Research["leads"], line: number) {
  const rank = (l: Research["leads"][number]) =>
    Math.min(
      ...l.matches
        .filter((m) => !line || m.line === line)
        .map((m) =>
          m.basis === "model"
            ? 0
            : m.basis === "product"
              ? 1
              : m.basis === "shop"
                ? 3
                : 2,
        ),
    );
  return leads
    .filter((l) => Number.isFinite(rank(l)))
    .sort((a, b) => rank(a) - rank(b));
}
export const registrationBadge = {
  confirmed: "✓ Registered",
  likely: "Likely registered",
  "not found": "Not found on register",
  unchecked: "Registration not checked",
};
export function registrationText(
  r: NonNullable<Research["leads"][number]["registration"]>,
) {
  if (r.status === "not found")
    return "It may still be registered. Ask for the certificate";
  // The company may trade under another name, and it is the one that invoices.
  return r.status === "confirmed"
    ? "Registered as " + r.name + " · Same " + r.basis.join(", ")
    : r.name + " · Not enough evidence yet. Ask the supplier to confirm";
}
export function summary(i: Research["items"][number]) {
  return (
    i.name +
    ": " +
    (i.quantity === null
      ? "quantity unknown"
      : i.quantity + " " + plainUnit(i.unit))
  );
}
// "units (EA)" is a form's code. A shop reads "units".
export const plainUnit = (unit: string) =>
  unit
    .replace(/\s*\((?:EA|PCS?|UNITS?)\.?\)\s*$/i, "")
    .replace(/^(?:EA|ឯកតា)$/i, (x) => (/^ea$/i.test(x) ? "units" : "គ្រឿង"));
// Sold in pairs, but the request counts units: 436 gloves may be 218 pairs.
export const soldInPairs = (i: Pick<Item, "name" | "unit">) =>
  /\b(?:gloves?|boots?|shoes?|sandals?|socks?)\b/i.test(i.name) &&
  !/pair/i.test(i.unit);
type Item = Research["items"][number];
type Goods = Pick<Item, "name" | "quantity" | "unit" | "specs"> & {
  // Set when the same goods go to more than one place.
  places?: { name: string; quantity: number | null }[];
  items: Item[];
};
// What a supplier has to price. Lines named "Goods, Place" with the same unit
// and specifications are one product, delivered to several places. A place has
// to appear in the request's delivery, so "Shirt, Red" stays its own product.
export function goods(
  items: Item[],
  language: "en" | "km",
  delivery = "",
): Goods[] {
  const found = new Map<string, Goods>();
  const split = (name: string) => name.match(/^(.+?)\s*,\s*([^,]+)$/);
  const sentences = (specs: string) => specs.split(/(?<=[.។])\s*(?=\D)/);
  items.forEach((item, n) => {
    const text = language === "km" && item.khmer ? item.khmer : item;
    const unit = plainUnit(text.unit);
    // A description that only repeats the name says nothing.
    const bare = (s: string) => s.toLowerCase().replace(/[\p{P}\s]/gu, "");
    const specs = bare(text.specs) === bare(text.name) ? "" : text.specs;
    const { quantity } = item;
    const place = split(item.name)?.[2];
    const parts = split(text.name);
    const line = { name: text.name, quantity, unit, specs, items: [item] };
    if (
      !parts ||
      !place ||
      !delivery.toLowerCase().includes(place.toLowerCase())
    ) {
      found.set(String(n), line);
      return;
    }
    const [, name, shown] = parts;
    const key = JSON.stringify([name, unit, specs.split(shown).join("")]);
    const same = found.get(key);
    const stop = { name: shown, quantity };
    if (!same) {
      found.set(key, { ...line, places: [stop] });
      return;
    }
    same.name = name;
    same.quantity =
      same.quantity === null || quantity === null
        ? null
        : same.quantity + quantity;
    // Sentences about one place are covered by the delivery line.
    const mine = sentences(specs);
    same.specs =
      sentences(same.specs)
        .filter((x) => mine.includes(x))
        .join(" ") || same.specs;
    same.places!.push(stop);
    same.items.push(item);
  });
  return [...found.values()].map((g) =>
    g.places?.length === 1 ? { ...g, places: undefined } : g,
  );
}
const wantedBy = (lead: Research["leads"][number], items: Item[]) =>
  [...new Set(lead.matches.map((m) => m.line))].map((n) => items[n - 1]);

// Says which items carry a logo. Once one does, the others say they do not, so
// the supplier never has to guess.
const priceLines = (list: Goods[], language: "en" | "km", logos: string[]) => {
  const marked = (g: Goods) => g.items.some((i) => logos.includes(i.name));
  const mixed = list.some(marked);
  return list.map(
    (g) =>
      "• " +
      g.name +
      (g.quantity === null
        ? ""
        : (language === "km" ? "៖ " : ": ") + g.quantity + " " + g.unit) +
      (g.items.some(soldInPairs)
        ? language === "km"
          ? " (តម្លៃក្នុងមួយគូ)"
          : " (price per pair)"
        : "") +
      (marked(g)
        ? language === "km"
          ? " (មានបោះពុម្ពឡូហ្គោ)"
          : " (with logo printing)"
        : mixed
          ? language === "km"
            ? " (គ្មានឡូហ្គោ)"
            : " (no logo)"
          : ""),
  );
};
const askPrice = {
  en: "Do you have this, or can you make it? How much is one? If you only have something similar, please send its photo and price.",
  km: "តើមាន ឬធ្វើបានទេបង? មួយតម្លៃប៉ុន្មាន? បើមានម៉ូដែលស្រដៀង សូមផ្ញើរូប និងតម្លៃមក។",
};
const onlyPrice = {
  en: "This is only a price check, not an order. Thank you!",
  km: "គ្រាន់តែសួរតម្លៃសិន មិនទាន់បញ្ជាទិញទេ។ អរគុណបង!",
};
// The first message: what, how many and how much. Shops did not read a longer
// one, so everything else waits until they give a price.
export function draftInquiry(
  lead: Research["leads"][number],
  items: Research["items"],
  language: "en" | "km" = "en",
  {
    logos = [],
    places,
    pictures = false,
  }: {
    // Names of the items to price with a logo.
    logos?: string[];
    // Every delivery place named in the request, to combine split lines.
    places?: string;
    // The owner sends pictures with this message.
    pictures?: boolean;
  } = {},
) {
  const km = language === "km";
  const list = goods(wantedBy(lead, items), language, places);
  const lines = priceLines(list, language, logos);
  return [
    km
      ? "សួស្តីបង! ខ្ញុំមកពី Keoyet សុំសួរតម្លៃជូនអ្នកទិញ៖"
      : `Hi ${lead.supplier}! This is Keoyet, asking prices for a buyer:`,
    ...list.flatMap((g, n) => [lines[n], g.specs].filter(Boolean)),
    // Buyers' photos are often of a similar product in another color.
    ...(pictures
      ? [km ? "រូបភាពបង្ហាញតែរាងប៉ុណ្ណោះ។" : "The photo only shows the shape."]
      : []),
    "",
    askPrice[language],
    onlyPrice[language],
  ].join("\n");
}
// The same question again, when no price has come back.
export const priceReminder = (
  list: Goods[],
  language: "en" | "km",
  answered: boolean,
  logos: string[] = [],
) =>
  [
    language === "km"
      ? answered
        ? "អរគុណបង! ខ្ញុំសុំសួរតម្លៃ៖"
        : "សួស្តីបង! ខ្ញុំសូមសួរម្តងទៀតអំពីតម្លៃ៖"
      : answered
        ? "Thank you for your reply! We would like a price for:"
        : "Hi! Following up on our price request for:",
    ...priceLines(list, language, logos),
    "",
    askPrice[language],
    onlyPrice[language],
  ].join("\n");
