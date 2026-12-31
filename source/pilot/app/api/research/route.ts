import { z } from "zod";
import { and, desc, eq, isNotNull, isNull, sql, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import {
  requests,
  researchCopies as copies,
  researchJobs as jobs,
  suppliers,
  updates,
  type PhotoRef,
} from "@/db/schema";
import { addResearch, job, lead, report, photo, registration } from "@/lib/research";
import { addToBook, known as knownSupplier } from "@/lib/book";
import { supplierKey } from "@/lib/pilot";
import { env } from "cloudflare:workers";
import { access, hasToken } from "@/lib/operator";

const ref = z.string().regex(/^KY-[A-F0-9]{10}$/);
const response = (status: number) =>
  new Response(null, { status, headers: { "Cache-Control": "no-store" } });
const isResearcher = (req: Request) => hasToken(req, env.RESEARCH_TOKEN);

// Store research photos content-addressed in private R2 so D1 holds only small metadata.
async function storePhotos(
  reference: string,
  photos: { line: number; label: string; data: string }[],
): Promise<PhotoRef[]> {
  return Promise.all(
    photos.map(async (p) => {
      const [header, raw] = p.data.split(",");
      const bytes = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0));
      const contentType = header.startsWith("data:image/png")
        ? "image/png"
        : "image/jpeg";
      const ext = contentType === "image/png" ? "png" : "jpg";
      const hash = Array.from(
        new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
      )
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
      const key = `research-photos/${reference}/${hash}.${ext}`;
      await env.BUCKET!.put(key, bytes, { httpMetadata: { contentType } });
      return { line: p.line, label: p.label, key, contentType };
    }),
  );
}

// Waiting jobs, plus what earlier searches learned about suppliers. Buyer names,
// contacts and organizations stay out: research does not need them.
export async function GET(req: Request) {
  if (!(await isResearcher(req))) return response(401);
  const db = getDb();
  const [waiting, past, globalDecisions, recentHistory, book] = await db.batch([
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
    // Keep owner-wide Closed and Registration decisions regardless of how many newer updates exist.
    db
      .select({
        reference: updates.reference,
        created: updates.created,
        entry: updates.entry,
      })
      .from(updates)
      .where(
        sql`json_extract(${updates.entry}, '$.stage') in ('Closed', 'Registration')`,
      )
      .orderBy(desc(updates.created)),
    db
      .select({
        reference: updates.reference,
        created: updates.created,
        entry: updates.entry,
      })
      .from(updates)
      .where(
        sql`json_extract(${updates.entry}, '$.stage') in ('Price record', 'Offer', 'Proof', 'Paper', 'Declined', 'Fit')`,
      )
      .orderBy(desc(updates.created))
      .limit(500),
    db.select({ record: suppliers.record }).from(suppliers),
  ]);
  const history = [...globalDecisions, ...recentHistory].sort((a, b) =>
    a.created < b.created ? 1 : a.created > b.created ? -1 : 0,
  );
  return Response.json(
    {
      jobs: waiting,
      book: book.map((b) => b.record),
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
        ...(e.stage === "Proof" && { reference, proof: e.proof }),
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
  // Save suppliers known from outside any request. It adds and updates, and
  // never removes one.
  if (body?.book !== undefined) {
    if (!(await isResearcher(req))) return response(401);
    const input = z.array(knownSupplier).min(1).max(80).safeParse(body.book);
    if (!input.success) return response(422);
    const db = getDb();
    const rows = await db.select().from(suppliers);
    const changed = addToBook(
      rows.map((r) => r.record),
      input.data,
    );
    if (!changed) return response(422);
    const updated = new Date().toISOString();
    const [first, ...rest] = changed.map((record) =>
      db
        .insert(suppliers)
        .values({ key: supplierKey(record.supplier), record, updated })
        .onConflictDoUpdate({
          target: suppliers.key,
          set: { record, updated },
        }),
    );
    await db.batch([first, ...rest]);
    return response(204);
  }
  const parsed = ref.safeParse(body?.reference);
  if (!parsed.success) return response(400);
  const reference = parsed.data;
  const db = getDb();
  // Enrol a submission received before the queue existed. No caller can
  // choose a key. Upgrade a legacy result once, preserving the original until saved.
  if (body.prepare === true) {
    if (!(await isResearcher(req))) return response(401);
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
  // Add suppliers, register checks or item jobs to finished research, changing nothing
  // else. It needs no one-use key, so only the research job may call it.
  if (body.registrations ?? body.leads ?? body.needs) {
    if (!(await isResearcher(req))) return response(401);
    const input = z
      .object({
        completed: z.string().datetime(),
        registrations: z
          .array(z.object({ supplier: z.string(), registration }).strict())
          .max(80)
          .default([]),
        leads: z.array(lead).max(80).default([]),
        needs: z
          .array(z.object({ line: z.number().int().positive(), job }).strict())
          .max(100)
          .default([]),
      })
      .refine((b) => b.registrations.length + b.leads.length + b.needs.length)
      .safeParse(body);
    if (!input.success) return response(422);
    const { completed, registrations, leads, needs } = input.data;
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
    const found = new Map(needs.map((n) => [n.line, n.job]));
    if (needs.some((n) => !row.value!.items[n.line - 1])) return response(422);
    const value = {
      ...row.value,
      items: row.value.items.map((i, n) => ({
        ...i,
        job: found.get(n + 1) ?? i.job,
      })),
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
    const saved = await change(
      { report: value },
      and(
        finished,
        // Refuse if another write changed the report since it was read.
        sql`json_extract(${jobs.report}, '$.leads') = ${JSON.stringify(row.value.leads)}`,
        sql`json_extract(${jobs.report}, '$.items') = ${JSON.stringify(row.value.items)}`,
      ),
    );
    return response(saved ? 204 : 409);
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
      .select({ value: jobs.report, photoKeys: jobs.photoKeys })
      .from(jobs)
      .where(guard)
      .get();
    if (!row?.value || row.value.photos?.length || row.photoKeys?.length)
      return response(403);
    const photos = input.data.photos;
    const value = {
      photoLines: photos.map((p) => p.line),
      ...row.value,
      photos,
    };
    if (!report.safeParse(value).success) return response(422);
    const photoKeys = env.BUCKET
      ? await storePhotos(reference, photos)
      : null;
    const stored = photoKeys ? { ...value, photos: undefined } : value;
    const saved = await change(
      { report: stored, photoKeys, writeKey: null },
      guard,
    );
    return response(saved ? 204 : 403);
  }
  const data = report.safeParse(body.report);
  if (!data.success) return response(422);
  const mine = and(eq(jobs.reference, reference), eq(jobs.writeKey, key));
  const before = await db
    .select({ value: jobs.report, photoKeys: jobs.photoKeys })
    .from(jobs)
    .where(mine)
    .get();
  if (!before) return response(403);
  const value = before.value ? addResearch(before.value, data.data) : data.data;
  if (!value) return response(422);
  let photoKeys = before.photoKeys ?? null;
  let stored = value;
  if (env.BUCKET) {
    const incoming = value.photos ?? [];
    if (incoming.length) {
      const uploaded = await storePhotos(reference, incoming);
      const replaced = new Set(uploaded.map((p) => p.line));
      photoKeys = [
        ...(before.photoKeys ?? []).filter((p) => !replaced.has(p.line)),
        ...uploaded,
      ];
    }
    if (photoKeys?.length) {
      stored = {
        ...value,
        photos: undefined,
        photoLines: photoKeys.map((p) => p.line),
      };
    }
  } else if (value.photos?.length) {
    stored = { ...value, photoLines: value.photos.map((p) => p.line) };
  }
  const saved = await change(
    {
      report: stored,
      photoKeys: photoKeys?.length ? photoKeys : null,
      completed: new Date().toISOString(),
      writeKey: null,
    },
    mine,
  );
  return response(saved ? 204 : 403);
}

// Every change to a report goes through here, so the version it replaces is
// always kept.
async function change(
  values: Partial<typeof jobs.$inferInsert>,
  where: SQL | undefined,
) {
  const db = getDb();
  const [, saved] = await db.batch([
    db.insert(copies).select(
      db
        .select({
          id: sql<number>`NULL`.as("id"),
          reference: jobs.reference,
          replaced: sql<string>`strftime('%Y-%m-%dT%H:%M:%fZ','now')`.as(
            "replaced",
          ),
          report: jobs.report,
          photoKeys: jobs.photoKeys,
        })
        .from(jobs)
        .where(and(where, isNotNull(jobs.report))),
    ),
    db.update(jobs).set(values).where(where).returning({ ref: jobs.reference }),
  ]);
  return saved.length > 0;
}

// The owner can correct line items without retyping a buyer's request. The
// suppliers stay, and the next research adds to them. Only what described the
// old wording goes: its translation, search terms and picture.
export async function PATCH(req: Request) {
  const status = access(req, env.PILOT_OWNER_EMAIL);
  if (status !== 200) return response(status);
  const data = await req.json().catch(() => null);
  // Bring back an earlier version. The one it replaces is kept too.
  const back = z
    .object({ reference: ref, restore: z.number().int().positive() })
    .strict()
    .safeParse(data);
  if (back.success) {
    const { reference, restore } = back.data;
    const copy = await getDb()
      .select({ report: copies.report, photoKeys: copies.photoKeys })
      .from(copies)
      .where(and(eq(copies.id, restore), eq(copies.reference, reference)))
      .get();
    if (!copy) return response(404);
    const saved = await change(
      { report: copy.report, photoKeys: copy.photoKeys, writeKey: null },
      eq(jobs.reference, reference),
    );
    return response(saved ? 204 : 409);
  }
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
    .safeParse(data);
  if (!body.success) return response(400);
  const { reference, items, completed } = body.data;
  const db = getDb();
  const ready = and(
    eq(jobs.reference, reference),
    eq(jobs.completed, completed),
    isNull(jobs.writeKey),
  );
  const current = await db
    .select({ value: jobs.report, photoKeys: jobs.photoKeys })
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
      job: undefined,
      correctedAt: new Date().toISOString(),
    }),
  }));
  const keptKeys = current.photoKeys?.filter((p) => !reworded(p.line - 1));
  const saved = await change(
    {
      report: {
        ...value,
        items: edited,
        photos: value.photos?.filter((p) => !reworded(p.line - 1)),
        ...(keptKeys && { photoLines: keptKeys.map((p) => p.line) }),
      },
      photoKeys: keptKeys?.length ? keptKeys : null,
      writeKey: crypto.randomUUID(),
    },
    ready,
  );
  return response(saved ? 204 : 409);
}
