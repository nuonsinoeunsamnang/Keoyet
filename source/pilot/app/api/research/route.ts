import { z } from "zod";
import { and, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { requests, researchJobs as jobs } from "@/db/schema";
import { report, photo } from "@/lib/research";
import { env } from "cloudflare:workers";
import { access } from "@/lib/operator";

const ref = z.string().regex(/^KY-[A-F0-9]{10}$/);
const response = (status: number) =>
  new Response(null, { status, headers: { "Cache-Control": "no-store" } });
// This route never returns records or keys. The scheduled writer reads the
// per-request key via the owner's private Sites database connection.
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
  const saved = await db
    .update(jobs)
    .set({
      report: {
        ...data.data,
        photoLines: data.data.photos?.map((p) => p.line),
      },
      completed: new Date().toISOString(),
      writeKey: null,
    })
    .where(and(eq(jobs.reference, reference), eq(jobs.writeKey, key)))
    .returning({ ref: jobs.reference });
  return response(saved.length ? 204 : 403);
}

// The owner can correct line items without retyping a buyer's request.
// Invalidate old matches when specifications change.
export async function PATCH(req: Request) {
  const status = access(
    req,
    (env as Cloudflare.Env & { PILOT_OWNER_EMAIL?: string }).PILOT_OWNER_EMAIL,
  );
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
  const edited = value.items.map((item, n) => ({
    ...item,
    ...items[n],
    terms: [items[n].name],
    khmer: undefined,
    categories: undefined,
  }));
  const result = await db
    .update(jobs)
    .set({
      report: { items: edited, leads: [], questions: [] },
      writeKey: crypto.randomUUID(),
    })
    .where(ready)
    .returning({ ref: jobs.reference });
  return response(result.length ? 204 : 409);
}
