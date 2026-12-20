import { env } from "cloudflare:workers";
import { and, desc, eq, getTableColumns, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { requests, updates, researchJobs as jobs } from "@/db/schema";
import { speechReady, synthesize } from "@/lib/voice";
import { entry, matchesQuote } from "@/lib/pilot";
import { access } from "@/lib/operator";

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
export async function POST(req: Request) {
  const status = check(req);
  if (status !== 200) return json(null, status);
  const payload = await req.json().catch(() => null);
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
  const [written] = await db
    .insert(updates)
    .values(body.data)
    .onConflictDoNothing()
    .returning();
  if (!written) return json(null, 409);
  return json(written, 201);
}
