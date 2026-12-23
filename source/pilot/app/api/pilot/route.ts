import { env } from "cloudflare:workers";
import { and, desc, eq, getTableColumns, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { requests, updates, researchJobs as jobs } from "@/db/schema";
import { speechReady, synthesize } from "@/lib/voice";
import { entry, matchesQuote } from "@/lib/pilot";
import { access } from "@/lib/operator";
import { byteLimit, validateFiles } from "@/lib/request";
import { matchesType, removeFiles, storeFiles } from "@/lib/files";
import { hasEvidence } from "@/lib/shortlist";

const speech = env as Cloudflare.Env & Parameters<typeof speechReady>[0];
export const dynamic = "force-dynamic";
const json = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
      "X-Content-Type-Options": "nosniff",
    },
  });
const check = (req: Request) =>
  access(
    req,
    (env as Cloudflare.Env & { PILOT_OWNER_EMAIL?: string }).PILOT_OWNER_EMAIL,
  );
export async function GET(req: Request) {
  const status = check(req);
  if (status !== 200) return json(null, status);
  const db = getDb();
  const params = new URL(req.url).searchParams;
  if (params.has("photo")) {
    const index = Number(params.get("photo"));
    if (!Number.isInteger(index) || index < 0 || index >= 24)
      return json(null, 400);
    const row = await db
      .select({ report: jobs.report })
      .from(jobs)
      .where(
        and(
          eq(jobs.reference, params.get("ref") ?? ""),
          eq(jobs.completed, params.get("at") ?? ""),
        ),
      )
      .get();
    const photo = row?.report?.photos?.[index];
    if (!photo) return json(null, 404);
    const [header, raw] = photo.data.split(",");
    return new Response(
      Uint8Array.from(atob(raw), (c) => c.charCodeAt(0)),
      {
        headers: {
          "Content-Type": header.startsWith("data:image/png")
            ? "image/png"
            : "image/jpeg",
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
          "Cross-Origin-Resource-Policy": "same-origin",
        },
      },
    );
  }
  const { submissionId: ignored, ...columns } = getTableColumns(requests);
  const [inbox, history] = await db.batch([
    db
      .select({
        ...columns,
        research: jobs.report,
        checkedAt: jobs.completed,
        queued: sql`case when ${jobs.writeKey} is null then 0 else 1 end`,
      })
      .from(requests)
      .leftJoin(jobs, eq(requests.reference, jobs.reference))
      .orderBy(desc(requests.receivedAt), desc(requests.reference)),
    db.select().from(updates).orderBy(desc(updates.created), desc(updates.id)),
  ]);
  // Avoid sending image bytes on every background refresh.
  for (const row of inbox) {
    row.research?.photos?.forEach((photo, index) => {
      photo.data =
        "/api/pilot?" +
        new URLSearchParams({
          photo: String(index),
          ref: row.reference,
          at: row.checkedAt ?? "",
        });
    });
  }
  return json({ inbox, history, voiceReady: speechReady(speech) });
}
const input = z
  .object({
    reference: z.string().regex(/^KY-[A-F0-9]{10}$/),
    id: z.string().uuid(),
    entry,
  })
  .strict();
// An update is JSON, or a form with the same JSON plus the supplier's files.
async function read(req: Request) {
  if (!req.headers.get("content-type")?.startsWith("multipart/"))
    return { payload: await req.json().catch(() => null), files: [] };
  if (Number(req.headers.get("content-length")) > byteLimit + 90000)
    return null;
  try {
    const form = await req.formData();
    const files = form
      .getAll("file")
      .filter((f): f is File => typeof f !== "string");
    if (
      validateFiles(files) ||
      !(await Promise.all(files.map(matchesType))).every(Boolean)
    )
      return null;
    return { payload: JSON.parse(String(form.get("update"))), files };
  } catch {
    return null;
  }
}
export async function POST(req: Request) {
  const status = check(req);
  if (status !== 200) return json(null, status);
  const received = await read(req);
  if (!received) return json(null, 400);
  const { payload, files } = received;
  if (new URL(req.url).searchParams.has("voice"))
    return synthesize(payload, speech);
  const body = input.safeParse(payload);
  if (!body.success) return json(null, 400);
  const db = getDb();
  const row = await db
    .select({ ref: requests.reference })
    .from(requests)
    .where(eq(requests.reference, body.data.reference))
    .get();
  if (!row) return json(null, 404);
  const quoteId = body.data.entry.price?.quoteId;
  if (quoteId) {
    const quote = await db
      .select({ entry: updates.entry })
      .from(updates)
      .where(
        and(
          eq(updates.id, quoteId),
          eq(updates.reference, body.data.reference),
        ),
      )
      .get();
    if (!quote || !matchesQuote(quote.entry, body.data.entry))
      return json(null, 400);
  }
  // A certificate counts only when its file is on record.
  if (body.data.entry.paper && !files.length) {
    const history = await db
      .select()
      .from(updates)
      .where(eq(updates.reference, body.data.reference));
    if (!hasEvidence(history, body.data.entry)) return json(null, 400);
  }
  const find = () =>
    db.select().from(updates).where(eq(updates.id, body.data.id)).get();
  if (!files.length) {
    const [written] = await db
      .insert(updates)
      .values(body.data)
      .onConflictDoNothing()
      .returning();
    return written ? json(written, 201) : json(null, 409);
  }
  if (!env.BUCKET) return json(null, 503);
  if (await find()) return json(null, 409);
  const stored = await storeFiles(env.BUCKET, files).catch(() => null);
  if (!stored) return json(null, 503);
  try {
    const [written] = await db
      .insert(updates)
      .values({ ...body.data, entry: { ...body.data.entry, files: stored } })
      .onConflictDoNothing()
      .returning();
    if (written) return json(written, 201);
    await removeFiles(env.BUCKET, stored);
    return json(null, 409);
  } catch {
    // The row may exist even when the response was lost. Keep its files then.
    const saved = await find().catch(() => null);
    if (saved?.entry.files?.[0]?.path === stored[0].path)
      return json(saved, 201);
    if (saved !== null) await removeFiles(env.BUCKET, stored);
    return json(null, 503);
  }
}
