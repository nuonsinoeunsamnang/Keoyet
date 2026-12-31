import { env } from "cloudflare:workers";
import { and, desc, eq, getTableColumns, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import {
  requests,
  updates,
  researchCopies as copies,
  researchJobs as jobs,
  suppliers,
} from "@/db/schema";
import { speechReady, synthesize } from "@/lib/voice";
import { entry, matchesQuote } from "@/lib/pilot";
import { access } from "@/lib/operator";
import { hasEvidence } from "@/lib/shortlist";
import type { Research } from "@/lib/research";
import { readReply, saveReply } from "../reply";

const speech = env;
const json = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
      "X-Content-Type-Options": "nosniff",
    },
  });
const check = (req: Request) => access(req, env.PILOT_OWNER_EMAIL);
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
      .select({ report: jobs.report, photoKeys: jobs.photoKeys })
      .from(jobs)
      .where(
        and(
          eq(jobs.reference, params.get("ref") ?? ""),
          eq(jobs.completed, params.get("at") ?? ""),
        ),
      )
      .get();
    const refPhoto = row?.photoKeys?.[index];
    if (refPhoto) {
      const obj = await env.BUCKET?.get(refPhoto.key);
      if (!obj) return json(null, 404);
      return new Response(obj.body, {
        headers: {
          "Content-Type": refPhoto.contentType,
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
          "Cross-Origin-Resource-Policy": "same-origin",
        },
      });
    }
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
  if (params.has("versions"))
    return json(
      await db
        .select({
          id: copies.id,
          replaced: copies.replaced,
          suppliers: sql<number>`json_array_length(${copies.report}, '$.leads')`,
          items: sql<number>`json_array_length(${copies.report}, '$.items')`,
        })
        .from(copies)
        .where(eq(copies.reference, params.get("versions") ?? ""))
        .orderBy(desc(copies.id))
        .limit(30),
    );
  const { submissionId: ignored, ...columns } = getTableColumns(requests);
  const [inboxRows, history, book] = await db.batch([
    db
      .select({
        ...columns,
        // Strip base64 photo bytes in SQL for legacy inline rows; new rows use R2 photoKeys.
        research: sql<string | null>`case when json_type(${jobs.report}, '$.photos') = 'array' then json_set(${jobs.report}, '$.photos', (select json_group_array(json_object('line', json_extract(value, '$.line'), 'label', json_extract(value, '$.label'), 'data', '')) from json_each(${jobs.report}, '$.photos'))) else ${jobs.report} end`,
        photoKeys: jobs.photoKeys,
        checkedAt: jobs.completed,
        queued: sql`case when ${jobs.writeKey} is null then 0 else 1 end`,
      })
      .from(requests)
      .leftJoin(jobs, eq(requests.reference, jobs.reference))
      .orderBy(desc(requests.receivedAt), desc(requests.reference)),
    db.select().from(updates).orderBy(desc(updates.created), desc(updates.id)),
    db.select({ record: suppliers.record }).from(suppliers),
  ]);
  const inbox = inboxRows.map(({ photoKeys, ...row }) => {
    const parsed = JSON.parse(row.research ?? "null") as Research | null;
    if (parsed && photoKeys?.length) {
      parsed.photos = photoKeys.map((p) => ({
        line: p.line,
        label: p.label,
        data: "",
      }));
    }
    return { ...row, research: parsed };
  });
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
  return json({
    inbox,
    history,
    book: book.map((b) => b.record),
    voiceReady: speechReady(speech),
  });
}
const update = { id: z.string().uuid(), entry };
const input = z
  .object({
    reference: z.string().regex(/^KY-[A-F0-9]{10}$/),
    ...update,
    // Prices and papers from the same reply. All are saved, or none.
    also: z.array(z.object(update).strict()).max(20).default([]),
  })
  .strict();
export async function POST(req: Request) {
  const status = check(req);
  if (status !== 200) return json(null, status);
  const received = await readReply(req, "update");
  if (!received) return json(null, 400);
  const { payload, files } = received;
  if (new URL(req.url).searchParams.has("voice"))
    return synthesize(payload, speech);
  const body = input.safeParse(payload);
  if (!body.success) return json(null, 400);
  // Only the buyer's own page may record what the buyer answered.
  if ([body.data, ...body.data.also].some((u) => u.entry.answer))
    return json(null, 400);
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
  const { reference, also, ...main } = body.data;
  const all = [main, ...also];
  if (also.some((u) => u.entry.price)) return json(null, 400);
  // A certificate counts only when its file is on record.
  if (all.some((u) => u.entry.paper) && !files.length) {
    const history = await db
      .select()
      .from(updates)
      .where(eq(updates.reference, body.data.reference));
    if (!all.every((u) => hasEvidence(history, u.entry)))
      return json(null, 400);
  }
  const { status: result, saved } = await saveReply(reference, all, files);
  return json(saved, result);
}
