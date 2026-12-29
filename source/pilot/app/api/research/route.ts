import { z } from "zod";
import { and, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { requests, researchJobs as jobs, updates } from "@/db/schema";
import { addResearch, lead, report, photo, registration } from "@/lib/research";
import { supplierKey } from "@/lib/pilot";
import { env } from "cloudflare:workers";
import { access, hasToken } from "@/lib/operator";

const ref = z.string().regex(/^KY-[A-F0-9]{10}$/);
const response = (status: number) =>
  new Response(null, { status, headers: { "Cache-Control": "no-store" } });
const isResearcher = (req: Request) => hasToken(req, env.RESEARCH_TOKEN);

// Waiting jobs, plus what earlier searches learned about suppliers. Buyer names,
// contacts and organizations stay out: research does not need them.
export async function GET(req: Request) {
  if (!(await isResearcher(req))) return response(401);
  const db = getDb();
  const [waiting, past, history] = await db.batch([
    db
      .select({
        reference: jobs.reference,
        write_key: jobs.writeKey,
        completed: jobs.completed,
        report: jobs.report,
        description: requests.description,
        delivery: requests.delivery,
        neededBy: requests.neededBy,
        locale: requests.locale,
        files: requests.files,
      })
      .from(jobs)
      .innerJoin(requests, eq(requests.reference, jobs.reference))
      .where(isNotNull(jobs.writeKey))
      .orderBy(requests.receivedAt),
    db
      .select({
        reference: jobs.reference,
        completed: jobs.completed,
        items: sql<string>`json_extract(${jobs.report}, '$.items')`,
        leads: sql<string>`json_extract(${jobs.report}, '$.leads')`,
      })
      .from(jobs)
      .where(and(isNotNull(jobs.completed), isNull(jobs.writeKey)))
      .orderBy(desc(jobs.completed))
      .limit(50),
    db
      .select({
        reference: updates.reference,
        created: updates.created,
        entry: updates.entry,
      })
      .from(updates)
      .where(
        sql`json_extract(${updates.entry}, '$.stage') in ('Price record', 'Offer', 'Paper', 'Declined', 'Closed', 'Fit', 'Registration')`,
      )
      .orderBy(desc(updates.created))
      .limit(500),
  ]);
  return Response.json(
    {
      jobs: waiting,
      past: past.map((p) => ({
        reference: p.reference,
        completed: p.completed,
        items: JSON.parse(p.items ?? "[]"),
        leads: JSON.parse(p.leads ?? "[]"),
      })),
      suppliers: history.map(({ reference, created, entry: e }) => ({
        created,
        supplier: e.supplier,
        stage: e.stage,
        price: e.price,
        offer: e.offer,
        paper: e.paper,
        closed: e.closed,
        registration: e.registration,
        ...(e.stage === "Offer" && { reference }),
        ...(e.stage === "Fit" && {
          reference,
          fit: e.fit,
          reason: e.reason,
          items: e.items,
        }),
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
// Posting never returns records or keys. The scheduled writer
// gets the one-use key for each request from GET above.
export async function POST(req: Request) {
  if (req.headers.get("content-type") !== "application/json")
    return response(415);
  if (Number(req.headers.get("content-length")) > 200000) return response(413);
  const text = await req.text();
  if (text.length > 200000) return response(413);
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return response(400);
  }
  const parsed = ref.safeParse(body?.reference);
  if (!parsed.success) return response(400);
  const reference = parsed.data;
  const db = getDb();
  // Enrol a submission received before the queue existed. No caller can
  // choose a key. Upgrade a legacy result once, preserving the original until saved.
  if (body.prepare === true) {
    if (!z.string().uuid().safeParse(body.submissionId).success)
      return response(400);
    const found = await db
      .select({ ref: requests.reference })
      .from(requests)
      .where(
        and(
          eq(requests.reference, reference),
          eq(requests.submissionId, body.submissionId),
        ),
      )
      .get();
    if (found) {
      await db
        .insert(jobs)
        .values({ reference, writeKey: crypto.randomUUID() })
        .onConflictDoNothing();
      if (z.string().datetime().safeParse(body.upgradeFrom).success) {
        await db
          .update(jobs)
          .set({ writeKey: crypto.randomUUID() })
          .where(
            and(
              eq(jobs.reference, reference),
              eq(jobs.completed, body.upgradeFrom),
              isNull(jobs.writeKey),
              sql`json_extract(${jobs.report}, '$.version') IS NULL AND json_extract(${jobs.report}, '$.photoLines') IS NULL`,
            ),
          );
      }
    }
    return response(204);
  }
  // Add new suppliers or register checks to finished research, changing nothing
  // else. It needs no one-use key, so only the research job may call it.
  if (body.registrations !== undefined || body.leads !== undefined) {
    if (!(await isResearcher(req))) return response(401);
    const input = z
      .object({
        completed: z.string().datetime(),
        registrations: z
          .array(z.object({ supplier: z.string(), registration }).strict())
          .max(80)
          .default([]),
        leads: z.array(lead).max(80).default([]),
      })
      .refine((b) => b.registrations.length + b.leads.length > 0)
      .safeParse(body);
    if (!input.success) return response(422);
    const { completed, registrations, leads } = input.data;
    const finished = and(
      eq(jobs.reference, reference),
      eq(jobs.completed, completed),
      isNull(jobs.writeKey),
    );
    const row = await db
      .select({ value: jobs.report })
      .from(jobs)
      .where(finished)
      .get();
    if (!row?.value) return response(409);
    const checks = new Map(
      registrations.map((r) => [r.supplier, r.registration]),
    );
    const known = new Set(row.value.leads.map((l) => l.supplier));
    if ([...checks.keys()].some((s) => !known.has(s))) return response(422);
    const value = {
      ...row.value,
      leads: [
        ...row.value.leads.map((l) => ({
          ...l,
          registration: checks.get(l.supplier) ?? l.registration,
        })),
        ...leads,
      ],
    };
    if (leads.length) {
      // The report refuses a supplier it already has, by name or contact.
      if (!report.safeParse(value).success) return response(422);
      // So does one the owner added by hand under another name.
      const byHand = await db
        .select({ entry: updates.entry })
        .from(updates)
        .where(
          and(
            eq(updates.reference, reference),
            sql`json_extract(${updates.entry}, '$.contact') IS NOT NULL`,
          ),
        );
      const taken = byHand.some(({ entry: e }) =>
        leads.some(
          (l) =>
            supplierKey(l.supplier) !== supplierKey(e.supplier) &&
            (["phone", "telegram", "email"] as const).some(
              (k) =>
                l[k] && l[k].toLowerCase() === e.contact?.[k]?.toLowerCase(),
            ),
        ),
      );
      if (taken) return response(422);
    }
    const saved = await db
      .update(jobs)
      .set({ report: value })
      .where(
        and(
          finished,
          // Refuse if another write changed the suppliers since they were read.
          sql`json_extract(${jobs.report}, '$.leads') = ${JSON.stringify(row.value.leads)}`,
        ),
      )
      .returning({ ref: jobs.reference });
    return response(saved.length ? 204 : 409);
  }
  // The hosting gateway owns Authorization. Bind the private one-time
  // credential to this submission in the same JSON envelope as the result.
  const key = body.write_key;
  if (!z.string().uuid().safeParse(key).success) return response(401);
  // An old completed request may need only its pictures populated. The
  // server retains the complete report and quote timestamp, even when the
  // research tool only has a truncated view. Consume the same one-use key.
  if (body.photoFor !== undefined) {
    const input = z
      .object({
        photoFor: z.string().datetime(),
        photos: z.array(photo).max(24),
      })
      .safeParse(body);
    if (!input.success) return response(422);
    const guard = and(
      eq(jobs.reference, reference),
      eq(jobs.writeKey, key),
      eq(jobs.completed, input.data.photoFor),
      sql`json_extract(${jobs.report}, '$.version') IS NULL AND json_extract(${jobs.report}, '$.photoLines') IS NULL`,
    );
    const row = await db
      .select({ value: jobs.report })
      .from(jobs)
      .where(guard)
      .get();
    if (!row?.value || row.value.photos?.length) return response(403);
    const photos = input.data.photos;
    const value = {
      photoLines: photos.map((p) => p.line),
      ...row.value,
      photos,
    };
    if (!report.safeParse(value).success) return response(422);
    const saved = await db
      .update(jobs)
      .set({ report: value, writeKey: null })
      .where(guard)
      .returning({ ref: jobs.reference });
    return response(saved.length ? 204 : 403);
  }
  const data = report.safeParse(body.report);
  if (!data.success) return response(422);
  const mine = and(eq(jobs.reference, reference), eq(jobs.writeKey, key));
  const before = await db
    .select({ value: jobs.report })
    .from(jobs)
    .where(mine)
    .get();
  if (!before) return response(403);
  const value = before.value ? addResearch(before.value, data.data) : data.data;
  if (!value) return response(422);
  const saved = await db
    .update(jobs)
    .set({
      report: {
        ...value,
        photoLines: value.photos?.map((p) => p.line),
      },
      completed: new Date().toISOString(),
      writeKey: null,
    })
    .where(mine)
    .returning({ ref: jobs.reference });
  return response(saved.length ? 204 : 403);
}

// The owner can correct line items without retyping a buyer's request. The
// suppliers stay, and the next research adds to them. Only what described the
// old wording goes: its translation, search terms and picture.
export async function PATCH(req: Request) {
  const status = access(req, env.PILOT_OWNER_EMAIL);
  if (status !== 200) return response(status);
  const body = z
    .object({
      reference: ref,
      completed: z.string().datetime(),
      items: z
        .array(
          z.object({
            name: z.string().trim().min(1).max(180),
            quantity: z.number().positive().finite().nullable(),
            unit: z.string().trim().min(1).max(50),
            specs: z.string().trim().min(1).max(1400),
          }),
        )
        .min(1)
        .max(100),
    })
    .safeParse(await req.json().catch(() => null));
  if (!body.success) return response(400);
  const { reference, items, completed } = body.data;
  const db = getDb();
  const ready = and(
    eq(jobs.reference, reference),
    eq(jobs.completed, completed),
    isNull(jobs.writeKey),
  );
  const current = await db
    .select({ value: jobs.report })
    .from(jobs)
    .where(ready)
    .get();
  if (!current?.value || current.value.items.length !== items.length)
    return response(409);
  const value = current.value;
  const reworded = (n: number) =>
    (["name", "unit", "specs"] as const).some(
      (k) => value.items[n]?.[k] !== items[n]?.[k],
    );
  const edited = value.items.map((item, n) => ({
    ...item,
    ...items[n],
    ...(reworded(n) && {
      terms: [items[n].name],
      khmer: undefined,
      categories: undefined,
      correctedAt: new Date().toISOString(),
    }),
  }));
  const result = await db
    .update(jobs)
    .set({
      report: {
        ...value,
        items: edited,
        photos: value.photos?.filter((p) => !reworded(p.line - 1)),
      },
      writeKey: crypto.randomUUID(),
    })
    .where(ready)
    .returning({ ref: jobs.reference });
  return response(result.length ? 204 : 409);
}
