import { env } from "cloudflare:workers";
import { and, eq } from "drizzle-orm";
import { access } from "@/lib/operator";
import { getDb } from "@/db";
import { mediaType } from "@/lib/files";
import { requests, researchJobs } from "@/db/schema";

// A copied URL alone never grants access. A pending job can read only its own files.
async function canRead(req: Request, key: string) {
  if (access(req, env.PILOT_OWNER_EMAIL) === 200) return true;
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
  // Safari plays sound only from a server that can send a part of the file.
  const wanted = /^bytes=(\d{1,10})-(\d{0,10})$/.exec(
    req.headers.get("range") ?? "",
  );
  const from = Number(wanted?.[1] ?? 0);
  const size = wanted && (await env.BUCKET.head("inquiries/" + key))?.size;
  const last = size
    ? Math.min(Number(wanted[2] || size - 1), size - 1)
    : undefined;
  const part = size && last !== undefined && from <= last;
  const file = await env.BUCKET.get(
    "inquiries/" + key,
    part ? { range: { offset: from, length: last - from + 1 } } : undefined,
  );
  if (!file) return missing();
  const name = file.customMetadata?.filename || "file";
  return new Response(file.body as unknown as BodyInit, {
    status: part ? 206 : 200,
    headers: {
      "Accept-Ranges": "bytes",
      ...(part && {
        "Content-Range": "bytes " + from + "-" + last + "/" + size,
      }),
      // Only pictures and sound get a type, so nothing else can open as a page.
      "Content-Type": mediaType(name) ?? "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex, nofollow",
      "Content-Disposition":
        "attachment; filename*=UTF-8''" + name,
    },
  });
}
