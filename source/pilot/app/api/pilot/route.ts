import { env } from "cloudflare:workers";
import { desc, eq, getTableColumns, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { requests, updates, researchJobs as jobs } from "@/db/schema";
import { entry } from "@/lib/pilot";
import { access } from "@/lib/operator";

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
  return json({ inbox, history });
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
  const body = input.safeParse(await req.json().catch(() => null));
  if (!body.success) return json(null, 400);
  const db = getDb();
  const row = await db
    .select({ ref: requests.reference })
    .from(requests)
    .where(eq(requests.reference, body.data.reference))
    .get();
  if (!row) return json(null, 404);
  const [written] = await db
    .insert(updates)
    .values(body.data)
    .onConflictDoNothing()
    .returning();
  if (!written) return json(null, 409);
  return json(written, 201);
}
