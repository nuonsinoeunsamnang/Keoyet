import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { researchJobs as jobs, updates } from "@/db/schema";
import { isPicture, mediaType } from "@/lib/files";
import { hasToken } from "@/lib/operator";
import {
  isBuyerEntry,
  modelKey,
  offer,
  proof,
  supplierKey,
  type Entry,
} from "@/lib/pilot";
import { readReply, saveReply } from "../reply";

const input = z
  .object({
    reference: z.string().regex(/^KY-[A-F0-9]{10}$/),
    // The item list these line numbers were read from.
    completed: z.string().datetime(),
    // The same reply always has the same id, so it is never saved twice.
    id: z.string().uuid(),
    supplier: z.string().trim().min(1).max(120),
    // Left out when only photos, proof or questions are added.
    reply: z.string().trim().min(1).max(3000).optional(),
    declined: z.boolean().default(false),
    offers: z
      .array(offer.omit({ item: true, unit: true, unchecked: true, out: true }))
      .max(20)
      .default([]),
    proofs: z
      .array(
        z.object({
          // Where it comes from: how, when, and what they said.
          said: z.string().trim().min(1).max(500),
          about: proof,
        }),
      )
      .max(20)
      .default([]),
  })
  .strict()
  .refine(
    (b) => b.reply || (b.proofs.length && !b.offers.length && !b.declined),
  )
  .refine((b) => !b.declined || !b.offers.length)
  .refine((b) => new Set(b.offers.map(modelKey)).size === b.offers.length)
  // Two prices for one item need a name each, to tell them apart.
  .refine((b) =>
    b.offers.every(
      (o) => o.model || b.offers.filter((x) => x.line === o.line).length === 1,
    ),
  );

// Claude saves what a supplier answered: the words, the original files and the
// price for each item. It can add a reply and nothing else, and the owner
// checks every price before a buyer can see it.
export async function POST(req: Request) {
  const response = (status: number) =>
    new Response(null, { status, headers: { "Cache-Control": "no-store" } });
  if (!(await hasToken(req, env.RESEARCH_TOKEN))) return response(401);
  const received = await readReply(req, "quote");
  const body = input.safeParse(received?.payload);
  if (!received || !body.success) return response(422);
  const { reference, completed, id, reply, declined, offers, proofs } =
    body.data;
  const db = getDb();
  const [[job], history] = await db.batch([
    db.select().from(jobs).where(eq(jobs.reference, reference)),
    db.select().from(updates).where(eq(updates.reference, reference)),
  ]);
  if (!job?.report || job.writeKey || job.completed !== completed)
    return response(409);
  // Only a supplier already on this request, under the name the desk uses.
  const key = supplierKey(body.data.supplier);
  const supplier = [
    ...job.report.leads.map((l) => l.supplier),
    ...history
      .filter((u) => !isBuyerEntry(u.entry))
      .map((u) => u.entry.supplier),
  ].find((name) => supplierKey(name) === key);
  const { items } = job.report;
  const names = received.files.map((f) => f.name);
  if (
    !supplier ||
    offers.some((o) => !items[o.line - 1]) ||
    proofs.some(
      ({ about: p }) =>
        !items[p.line - 1] ||
        (p.photo !== undefined && !isPicture(names[p.photo] ?? "")) ||
        (p.proof?.file !== undefined && !mediaType(names[p.proof.file] ?? "")),
    )
  )
    return response(422);
  const blank = { supplier, total: "", verified: false, next: "" };
  const entries: Entry[] = [
    ...(reply
      ? [
          {
            ...blank,
            stage: declined
              ? ("Declined" as const)
              : ("Needs details" as const),
            note: reply,
          },
        ]
      : []),
    ...offers.map((o): Entry => {
      const { name: item, unit } = items[o.line - 1];
      return {
        ...blank,
        stage: "Offer",
        note: "Price for " + item + ", read by Claude",
        offer: { ...o, item, unit, unchecked: true },
      };
    }),
    ...proofs.map(({ said, about }): Entry => ({
      ...blank,
      stage: "Proof",
      note: said,
      proof: about,
    })),
  ];
  const { status } = await saveReply(
    reference,
    entries.map((entry, n) => ({ id: n ? crypto.randomUUID() : id, entry })),
    received.files,
  );
  return response(status);
}
