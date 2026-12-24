import { z } from "zod";
import type { Entry } from "./pilot";
import { phonePattern } from "./outreach.ts";

const required = z.string().trim().min(1);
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
    basis: z.array(z.enum(["phone", "email", "address", "number"])).max(4),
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
const lead = z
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
    leads: z.array(lead).max(80),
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
    const identities = new Set<string>();
    if (!r.items.length && !r.questions.length)
      ctx.addIssue({ code: "custom", message: "Explain missing items" });
    for (const l of r.leads) {
      const keys = [
        l.supplier.toLowerCase().replace(/[\p{P}\s]/gu, ""),
        l.telegram?.toLowerCase(),
        l.email?.toLowerCase(),
        l.phone,
      ].filter(Boolean) as string[];
      for (const key of keys) {
        if (identities.has(key))
          ctx.addIssue({
            code: "custom",
            message: "Combine duplicate suppliers",
          });
        identities.add(key);
      }
      for (const m of l.matches)
        if (m.line > r.items.length)
          ctx.addIssue({ code: "custom", message: "Unknown item" });
    }
  });
export type Research = z.infer<typeof report>;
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
  return (
    r.name +
    (r.status === "confirmed"
      ? " · Same " + r.basis.join(", ")
      : " · Similar name only. Ask the supplier to confirm")
  );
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
const askPapers = {
  en: "Is your business registered, with this year's patent tax certificate? If so, please send the registration number and photos of the certificates with the QR codes visible.",
  km: "តើអាជីវកម្មរបស់អ្នកបានចុះបញ្ជី និងមានប៉ាតង់ឆ្នាំនេះទេ? បើមាន សូមផ្ញើលេខចុះបញ្ជី និងរូបថតវិញ្ញាបនបត្រ ដែលឃើញ QR កូដច្បាស់។",
};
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

// Ask about registration and payment before specifications, so neither side
// prices an order the buyer cannot place.
export function firstInquiry(
  lead: Research["leads"][number],
  items: Research["items"],
  language: "en" | "km" = "en",
  delivery = "",
) {
  const km = language === "km";
  const names = goods(wantedBy(lead, items), language, delivery).map(
    (g) => "• " + g.name,
  );
  if (km)
    return [
      "សួស្តី " + lead.supplier + "! យើងកំពុងស្វែងរកអ្នកផ្គត់ផ្គង់សម្រាប់៖",
      ...names,
      "",
      "មុនពេលផ្ញើលក្ខណៈលម្អិត សូមជួយបញ្ជាក់៖",
      "1. តើអ្នកមានទំនិញទាំងនេះទេ?",
      "2. " + askPapers.km,
      "3. តើអ្នកបានចុះបញ្ជីអាករលើតម្លៃបន្ថែម (VAT) ទេ?",
      "4. តើអ្នកអាចទទួលការទូទាត់ក្រោយពេលដឹកជញ្ជូនបានទេ? បើបាន ប៉ុន្មានថ្ងៃ?",
      "សូមអរគុណ!",
    ].join("\n");
  return [
    "Hi " + lead.supplier + "! We are looking for a supplier for:",
    ...names,
    "",
    "Before we send the details, could you confirm:",
    "1. Do you carry these items?",
    "2. " + askPapers.en,
    "3. Are you registered for VAT?",
    "4. Can you accept payment after delivery, and within how many days?",
    "Thank you!",
  ].join("\n");
}
// One message that can bring back a complete quote: what, how many and where,
// then numbered questions the supplier can answer one by one.
export function draftInquiry(
  lead: Research["leads"][number],
  items: Research["items"],
  language: "en" | "km" = "en",
  {
    brief,
    places = brief?.delivery,
    papers = false,
    replyBy,
    pictures = false,
  }: {
    brief?: Entry["brief"];
    // Every delivery place named in the request, to combine split lines.
    places?: string;
    // Ask for the certificates in the same message.
    papers?: boolean;
    replyBy?: Date;
    // The owner sends pictures with this message.
    pictures?: boolean;
  } = {},
) {
  const km = language === "km";
  const say = (en: string, kh: string) => (km ? kh : en);
  const list = goods(wantedBy(lead, items), language, places);
  const lines = list.flatMap((g) => [
    "• " +
      g.name +
      say(": ", "៖ ") +
      (g.quantity === null
        ? say("quantity to be confirmed", "មិនទាន់កំណត់ចំនួន")
        : (g.places ? say("", "សរុប ") : "") +
          g.quantity +
          " " +
          g.unit +
          (g.places ? say(" in total", "") : "")),
    ...(g.specs ? [g.specs] : []),
    ...(g.items.some(soldInPairs)
      ? [say("Please give the price per pair.", "សូមផ្តល់តម្លៃក្នុងមួយគូ។")]
      : []),
    ...(brief?.items.some(
      (x) =>
        x.artwork === "Have it" && g.items.some(({ name }) => name === x.item),
    )
      ? [
          say(
            "With logo printing. We have the artwork.",
            "មានបោះពុម្ពឡូហ្គោ។ យើងមានឯកសាររចនា។",
          ),
        ]
      : []),
    ...(g.places
      ? [
          say("Deliver to: ", "ដឹកជញ្ជូនទៅ៖ ") +
            g.places
              .map((p) => [p.name, p.quantity ?? "?"].join(" "))
              .join(" · "),
        ]
      : []),
  ]);
  const terms = (
    [
      [
        say("Deliver to", "ទីកន្លែងដឹកជញ្ជូន"),
        // Already listed with the quantities when every product is split.
        list.every((g) => g.places) ? "" : brief?.delivery,
      ],
      [say("Needed by", "ត្រូវការត្រឹម"), brief?.neededBy],
      [say("Payment", "ការទូទាត់"), brief?.payment],
      [say("Invoice to", "ចេញវិក្កយបត្រជូន"), brief?.invoice],
    ] as const
  ).flatMap(([label, value]) =>
    value ? [label + say(": ", "៖ ") + value] : [],
  );
  // One question about each product is enough, even when it has three lines.
  const checks = list.flatMap((g) => {
    const match = lead.matches.find((m) => g.items.includes(items[m.line - 1]));
    return match ? [(km && match.checkKm) || match.check] : [];
  });
  const split = list.some((g) => g.places);
  const asks = [
    say(
      "Your best unit price for the full quantity. Is VAT included?",
      "តម្លៃល្អបំផុតក្នុងមួយឯកតា សម្រាប់ចំនួនសរុប។ តើរួមបញ្ចូល VAT ឬទេ?",
    ),
    split
      ? say(
          "The delivery cost to each place, separate from the unit price.",
          "ថ្លៃដឹកជញ្ជូនទៅកន្លែងនីមួយៗ ដោយឡែកពីតម្លៃទំនិញ។",
        )
      : say("The delivery cost.", "ថ្លៃដឹកជញ្ជូន។"),
    say("How many days until delivery?", "តើត្រូវការប៉ុន្មានថ្ងៃ ទើបដឹកជញ្ជូនដល់?"),
    say(
      "Your payment terms, warranty, and how long this price is valid.",
      "លក្ខខណ្ឌទូទាត់ប្រាក់ ការធានា និងរយៈពេលដែលតម្លៃនេះមានសុពលភាព។",
    ),
    ...new Set(checks.filter(Boolean)),
    ...(papers ? [askPapers[language]] : []),
  ];
  const date = replyBy?.toLocaleDateString(km ? "km-KH-u-nu-latn" : "en-GB", {
    timeZone: "Asia/Phnom_Penh",
    day: "numeric",
    month: "long",
  });
  return [
    say(
      `Hi ${lead.supplier}! This is Keoyet. We are collecting quotes for a buyer. Could you quote:`,
      `សួស្តី ${lead.supplier}! យើងមកពី Keoyet។ យើងកំពុងប្រមូលសម្រង់តម្លៃសម្រាប់អ្នកទិញ។ សូមជួយផ្តល់តម្លៃសម្រាប់៖`,
    ),
    lines.join("\n"),
    pictures &&
      say(
        "The pictures show the shape. Color and pattern can differ unless stated above.",
        "រូបភាពបង្ហាញតែរាងប៉ុណ្ណោះ។ ពណ៌ និងលំនាំអាចខុសគ្នាបាន លើកលែងតែមានបញ្ជាក់ខាងលើ។",
      ),
    terms.join("\n"),
    [
      say(
        "Please reply by text, photo or voice message with:",
        "សូមឆ្លើយតបជាសារ រូបភាព ឬសារជាសំឡេង អំពីចំណុចទាំងនេះ៖",
      ),
      ...asks.map((a, n) => n + 1 + ". " + a),
    ].join("\n"),
    [
      say(
        "We compare several suppliers, so please send your best price first.",
        "យើងប្រៀបធៀបអ្នកផ្គត់ផ្គង់ច្រើន ដូច្នេះសូមផ្តល់តម្លៃល្អបំផុតតាំងពីដំបូង។",
      ),
      list.length > 1 &&
        say(
          "Is it cheaper if the buyer takes all the items from you?",
          "បើអ្នកទិញយកទំនិញទាំងអស់ពីអ្នក តើអាចចុះតម្លៃបានទេ?",
        ),
      say(
        "If you do not have exactly this, or something similar costs less, please quote that too and tell us the difference.",
        "បើមិនមានដូចនេះពិតប្រាកដ ឬមានរបស់ស្រដៀងគ្នាដែលថោកជាង សូមផ្តល់តម្លៃរបស់នោះផង ហើយប្រាប់យើងពីអ្វីដែលខុសគ្នា។",
      ),
    ]
      .filter(Boolean)
      .join(" "),
    [
      date && say(`Please reply by ${date}.`, `សូមឆ្លើយតបត្រឹមថ្ងៃទី ${date}។`),
      say(
        "If you cannot supply this, please let us know. This is a price request, not an order. Thank you!",
        "បើអ្នកមិនអាចផ្គត់ផ្គង់បាន សូមប្រាប់យើងផង។ នេះគ្រាន់តែជាការសួរតម្លៃ មិនមែនជាការបញ្ជាទិញទេ។ សូមអរគុណ!",
      ),
    ]
      .filter(Boolean)
      .join(" "),
  ]
    .filter(Boolean)
    .join("\n\n");
}
