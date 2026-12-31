import { env } from "cloudflare:workers";
import { desc, eq, getTableColumns, or, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { requests, updates, researchJobs as jobs } from "@/db/schema";
import { buyerView, fits, openPage } from "@/lib/buyer";
import { answer } from "@/lib/pilot";
import type { Research } from "@/lib/research";

const json = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
      "X-Content-Type-Options": "nosniff",
    },
  });

// The link is the only key. A wrong, replaced or switched-off one all look the
// same: nothing here.
async function find(req: Request) {
  const token = req.headers.get("x-page-key") ?? "";
  if (!/^[a-f0-9]{64}$/.test(token)) return;
  const db = getDb();
  const row = await db
    .select({ reference: updates.reference })
    .from(updates)
    .where(sql`json_extract(${updates.entry}, '$.page.token') = ${token}`)
    .get();
  if (!row) return;
  const mine = await db
    .select()
    .from(updates)
    .where(eq(updates.reference, row.reference))
    .orderBy(desc(updates.created));
  const open = openPage(row, mine);
  return open?.entry.page?.token === token ? open : undefined;
}

async function photoData(path = "") {
  const file = await env.BUCKET?.get("inquiries/" + path.split("/").pop());
  if (!file) return "";
  const bytes = Buffer.from(await file.arrayBuffer());
  return "data:image/jpeg;base64," + bytes.toString("base64");
}

export async function GET(req: Request) {
  const open = await find(req);
  if (!open) return json(null, 404);
  const db = getDb();
  const { submissionId: ignored, ...columns } = getTableColumns(requests);
  const [[row], history, photos] = await Promise.all([
    db
      .select({
        ...columns,
        // Pictures are the largest part, and this page does not use them.
        research: sql<string>`json_remove(${jobs.report}, '$.photos')`,
        checkedAt: jobs.completed,
        queued: sql<number>`case when ${jobs.writeKey} is null then 0 else 1 end`,
      })
      .from(requests)
      .leftJoin(jobs, eq(requests.reference, jobs.reference))
      .where(eq(requests.reference, open.reference)),
    // Only this request's updates, plus owner-wide Closed and Registration decisions.
    db
      .select()
      .from(updates)
      .where(
        or(
          eq(updates.reference, open.reference),
          sql`json_extract(${updates.entry}, '$.stage') in ('Closed', 'Registration')`,
        ),
      )
      .orderBy(desc(updates.created)),
    Promise.all((open.entry.files ?? []).map((f) => photoData(f.path))),
  ]);
  const research = JSON.parse(row.research ?? "null") as Research | null;
  return json(
    buyerView({ ...row, research }, history, (n) => photos[n] ?? "") ?? null,
  );
}

const input = z.object({ id: z.string().uuid(), answer }).strict();
export async function POST(req: Request) {
  if (
    req.headers.get("origin") !== new URL(req.url).origin ||
    req.headers.get("content-type") !== "application/json"
  )
    return json(null, 403);
  const text = await req.text();
  if (text.length > 60000) return json(null, 413);
  const open = await find(req);
  if (!open) return json(null, 404);
  let body;
  try {
    body = input.parse(JSON.parse(text));
  } catch {
    return json(null, 400);
  }
  // The questions changed while the buyer was reading. Show the new ones first.
  if (body.answer.page !== open.id) return json(null, 409);
  if (!fits(body.answer, open.entry.page!)) return json(null, 400);
  await getDb()
    .insert(updates)
    .values({
      id: body.id,
      reference: open.reference,
      entry: {
        supplier: "Buyer",
        stage: "Answer",
        answer: body.answer,
        note: "Sent from the buyer’s page.",
        total: "",
        next: "",
        verified: false,
      },
    })
    // A retry after a lost response must not save twice.
    .onConflictDoNothing();
  return json({ saved: true }, 201);
}
