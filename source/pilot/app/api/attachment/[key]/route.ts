import { env } from "cloudflare:workers";
import { and, eq } from "drizzle-orm";
import { access } from "@/lib/operator";
import { getDb } from "@/db";
import { requests, researchJobs } from "@/db/schema";

// A copied URL alone never grants access. A pending job can read only its own files.
async function canRead(req: Request, key: string) {
  if (
    access(
      req,
      (env as Cloudflare.Env & { PILOT_OWNER_EMAIL?: string })
        .PILOT_OWNER_EMAIL,
    ) === 200
  )
    return true;
  const reference = req.headers.get("X-Research-Reference");
  const token = req.headers.get("X-Research-Key");
  if (
    !reference ||
    !/^KY-[A-F0-9]{10}$/.test(reference) ||
    !token ||
    token.length !== 36
  )
    return false;
  const row = await getDb()
    .select({ files: requests.files })
    .from(requests)
    .innerJoin(researchJobs, eq(requests.reference, researchJobs.reference))
    .where(
      and(eq(requests.reference, reference), eq(researchJobs.writeKey, token)),
    )
    .get();
  return row?.files.some((f) => f.path === "/api/attachment/" + key) ?? false;
}
export async function GET(
  req: Request,
  ctx: { params: Promise<{ key: string }> },
) {
  const { key } = await ctx.params;
  const missing = () =>
    new Response("", { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!/^[0-9a-f]{64}$/.test(key) || !env.BUCKET) return missing();
  if (!(await canRead(req, key))) return missing();
  const file = await env.BUCKET.get("inquiries/" + key);
  if (!file) return missing();
  return new Response(file.body as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex, nofollow",
      "Content-Disposition":
        "attachment; filename*=UTF-8''" +
        (file.customMetadata?.filename || "file"),
    },
  });
}
