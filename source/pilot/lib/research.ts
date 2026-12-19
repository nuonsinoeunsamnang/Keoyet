import { z } from "zod";

const required = z.string().trim().min(1);
const item = z
  .object({
    name: required.max(180),
    quantity: z.number().positive().finite().nullable(),
    unit: required.max(50),
    specs: required.max(1400),
    evidence: required.max(180),
    terms: z.array(required.max(180)).min(1).max(8),
  })
  .strict();
const link = z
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
const lead = z
  .object({
    supplier: required.max(120),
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
            check: required.max(400),
          })
          .strict(),
      )
      .min(1)
      .max(100),
  })
  .strict();
export const report = z
  .object({
    items: z.array(item).max(100),
    leads: z.array(lead).max(80),
    questions: z.array(required.max(300)).max(15),
  })
  .strict()
  .superRefine((r, ctx) => {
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
export function summary(i: Research["items"][number]) {
  return [i.quantity ?? "Quantity unknown", i.unit, "·", i.name].join(" ");
}
export function draftInquiry(
  lead: Research["leads"][number],
  items: Research["items"],
) {
  const lines = [...new Set(lead.matches.map((m) => m.line))].map((n) => {
    const i = items[n - 1];
    return summary(i) + " — " + i.specs;
  });
  const checks = [...new Set(lead.matches.map((m) => m.check))];
  return [
    "Hi " + lead.supplier + ", could you quote the following?",
    ...lines,
    "",
    ...checks,
    "Please confirm availability, your best unit price for the full quantity, VAT, delivery charges, lead time, warranty and payment terms. This is a price inquiry only. Thank you!",
  ].join("\n");
}
