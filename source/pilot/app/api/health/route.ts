import { env } from "cloudflare:workers";
import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { requests, researchJobs as jobs } from "@/db/schema";

const errorCode = (err: unknown) => {
  if (!err || typeof err !== "object") return "unknown";
  const e = err as { code?: unknown; name?: unknown; cause?: { code?: unknown } };
  const raw = e.cause?.code ?? e.code ?? e.name;
  return typeof raw === "string" && /^[A-Za-z0-9_.:-]{1,48}$/.test(raw)
    ? raw
    : "unknown";
};

// Public liveness check: reports only pass/fail and which part failed, never
// buyer names, counts, references or error messages.
export async function GET() {
  const failed: ("database" | "storage" | "stale_job")[] = [];
  if (!env.DB) {
    failed.push("database");
  } else {
    try {
      // Only new (never completed) jobs compare against received_at, so owner
      // re-queues of older requests do not raise false alarms.
      const stale = await getDb()
        .select({ ok: sql<number>`1` })
        .from(jobs)
        .innerJoin(requests, eq(requests.reference, jobs.reference))
        .where(
          and(
            isNotNull(jobs.writeKey),
            isNull(jobs.completed),
            sql`${requests.receivedAt} <= datetime('now', '-2 hours')`,
          ),
        )
        .limit(1)
        .get();
      if (stale) failed.push("stale_job");
    } catch (err) {
      failed.push("database");
      console.error(
        JSON.stringify({
          event: "health_check_failed",
          component: "database",
          code: errorCode(err),
        }),
      );
    }
  }
  if (!env.BUCKET) {
    failed.push("storage");
  } else {
    try {
      await env.BUCKET.head("__health_probe__");
    } catch (err) {
      failed.push("storage");
      console.error(
        JSON.stringify({
          event: "health_check_failed",
          component: "storage",
          code: errorCode(err),
        }),
      );
    }
  }
  return Response.json(
    { ok: failed.length === 0, failed },
    {
      status: failed.length === 0 ? 200 : 503,
      headers: {
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "X-Robots-Tag": "noindex",
      },
    },
  );
}
