import { z } from "zod";
export const stages = [
  "Lead",
  "Waiting for reply",
  "Needs details",
  "Payment conflict",
  "For review",
  "Declined",
] as const;
export const entry = z
  .object({
    supplier: z.string().trim().min(1).max(120),
    stage: z.enum(stages),
    note: z.string().trim().min(1).max(3000),
    total: z
      .string()
      .trim()
      .regex(/^(?:[0-9]{1,10}(?:\.[0-9]{1,2})?)?$/),
    next: z.string().trim().max(800),
    verified: z.boolean(),
  })
  .strict()
  .refine(
    (e) => e.stage !== "For review" || (e.verified && Number(e.total) > 0),
  );
export type Entry = z.infer<typeof entry>;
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
export function current(updates: Update[]) {
  const seen = new Set<string>();
  return updates.filter(({ entry: e }) => {
    const key = e.supplier.toLowerCase().replace(/\s+/g, " ");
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
    case "Lead":
      return "Can you supply the requested items and quote your best price for the full quantity?";
    case "Waiting for reply":
      return "Have you had a chance to check the request and confirm availability?";
    case "For review":
      return "Check the written offer against the original request before sharing it.";
    case "Declined":
      return "Find another supplier for the uncovered items.";
  }
}
