import { z } from "zod";
import type { Entry } from "./pilot";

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
  return [i.quantity ?? "Quantity unknown", i.unit, "·", i.name].join(" ");
}
const askPapers = {
  en: "Is your business registered, with this year's patent tax certificate? If so, please send the registration number and photos of the certificates with the QR codes visible.",
  km: "តើអាជីវកម្មរបស់អ្នកបានចុះបញ្ជី និងមានប៉ាតង់ឆ្នាំនេះទេ? បើមាន សូមផ្ញើលេខចុះបញ្ជី និងរូបថតវិញ្ញាបនបត្រ ដែលឃើញ QR កូដច្បាស់។",
};
// Ask about registration and payment before specifications, so neither side
// prices an order the buyer cannot place.
export function firstInquiry(
  lead: Research["leads"][number],
  items: Research["items"],
  language: "en" | "km" = "en",
) {
  const km = language === "km";
  const names = [...new Set(lead.matches.map((m) => m.line))].map((n) => {
    const i = items[n - 1];
    return "• " + (km && i.khmer ? i.khmer.name : i.name);
  });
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
export function draftInquiry(
  lead: Research["leads"][number],
  items: Research["items"],
  language: "en" | "km" = "en",
  brief?: Entry["brief"],
  // Ask for the certificates too, so one message can bring a complete quote.
  papers = false,
) {
  const km = language === "km";
  const logo = (name: string) =>
    brief?.items.some((x) => x.item === name && x.artwork === "Have it")
      ? km
        ? " (បោះពុម្ពឡូហ្គោ យើងមានឯកសាររចនា)"
        : " (with logo printing, artwork available)"
      : "";
  const lines = [...new Set(lead.matches.map((m) => m.line))].map((n) => {
    const i = items[n - 1];
    if (km && i.khmer)
      return [
        i.quantity ?? "មិនទាន់កំណត់ចំនួន",
        i.khmer.unit,
        "·",
        i.khmer.name,
        "—",
        i.khmer.specs + logo(i.name),
      ].join(" ");
    return summary(i) + " — " + i.specs + logo(i.name);
  });
  const terms = brief
    ? (
        [
          ["Deliver to", "ទីកន្លែងដឹកជញ្ជូន", brief.delivery],
          ["Needed by", "ត្រូវការត្រឹម", brief.neededBy],
          ["Payment", "ការទូទាត់", brief.payment],
          ["Invoice to", "ចេញវិក្កយបត្រជូន", brief.invoice],
        ] as const
      )
        .filter(([, , value]) => value)
        .map(([en, kh, value]) => (km ? kh : en) + ": " + value)
    : [];
  if (terms.length) terms.push("");
  const checks = [
    ...new Set(
      lead.matches.map((m) => (km && m.checkKm ? m.checkKm : m.check)),
    ),
  ].filter(Boolean);
  if (papers) checks.push(askPapers[language]);
  if (km)
    return [
      "សួស្តី " + lead.supplier + " សូមជួយផ្តល់សម្រង់តម្លៃសម្រាប់ទំនិញខាងក្រោម៖",
      ...lines,
      "",
      ...terms,
      ...checks,
      "សូមបញ្ជាក់ចំនួនដែលមានក្នុងស្តុក តម្លៃល្អបំផុតក្នុងមួយឯកតាសម្រាប់ចំនួនសរុបនេះ ថាតើតម្លៃរួមបញ្ចូលអាករលើតម្លៃបន្ថែម (VAT) ឬទេ ថ្លៃនិងរយៈពេលដឹកជញ្ជូន ការធានា និងលក្ខខណ្ឌទូទាត់ប្រាក់។ នេះគ្រាន់តែជាការសាកសួរតម្លៃប៉ុណ្ណោះ។ សូមអរគុណ!",
    ].join("\n");
  return [
    "Hi " + lead.supplier + ", could you quote the following?",
    ...lines,
    "",
    ...terms,
    ...checks,
    "Please confirm availability, your best unit price for the full quantity, VAT, delivery charges, lead time, warranty and payment terms. This is a price inquiry only. Thank you!",
  ].join("\n");
}
