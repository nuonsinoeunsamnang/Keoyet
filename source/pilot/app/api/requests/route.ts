import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { requests, researchJobs } from "@/db/schema";
import {
  byteLimit,
  localDate,
  validContact,
  validateFiles,
} from "@/lib/request";
import {
  matchesType,
  removeFiles,
  storeFiles,
  type StoredFile,
} from "@/lib/files";

const input = z.object({
  submissionId: z.string().uuid(),
  name: z.string().trim().min(1).max(120),
  contact: z.string().trim().max(180).refine(validContact),
  locale: z.enum(["en", "km"]),
  organization: z.string().trim().max(160),
  description: z.string().trim().max(5000),
  delivery: z.string().trim().max(240),
  neededBy: z
    .string()
    .refine(
      (v) =>
        !v ||
        (/^\d{4}-\d{2}-\d{2}$/.test(v) &&
          v >= localDate() &&
          !isNaN(Date.parse(v)) &&
          new Date(v).toISOString().startsWith(v)),
    ),
});

const fail = (error: string, status = 400) =>
  Response.json({ error }, { status });
const ok = (reference: string) =>
  Response.json({ reference }, { headers: { "Cache-Control": "no-store" } });
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const fromPages =
    origin === "https://keoyet.com" || origin === "https://www.keoyet.com";
  if (!fromPages && request.headers.get("sec-fetch-site") === "cross-site")
    return fail("origin", 403);
  const response = await acceptRequest(request);
  if (fromPages) {
    response.headers.set("Access-Control-Allow-Origin", origin);
    response.headers.append("Vary", "Origin");
  }
  return response;
}

async function acceptRequest(request: Request) {
  const type = request.headers.get("content-type") || "";
  if (!type.toLowerCase().startsWith("multipart/form-data"))
    return fail("type", 415);
  const len = Number(request.headers.get("content-length") || 0);
  if (len > byteLimit + 90000) return fail("tooLarge", 413);
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("invalid");
  }
  if (form.get("website")) return fail("invalid");
  const parsed = input.safeParse(Object.fromEntries(form.entries()));
  if (!parsed.success) return fail("invalid");
  const spec = parsed.data;
  const files = form
    .getAll("attachment")
    .filter((f): f is File => typeof f !== "string");
  const problem = validateFiles(files);
  if (problem) return fail(problem);
  if (!spec.description && !files.length) return fail("description");
  if (!(await Promise.all(files.map(matchesType))).every(Boolean))
    return fail("badFile");
  if (!env.DB || (files.length && !env.BUCKET)) return fail("unavailable", 503);
  const db = getDb();
  const lookup = () =>
    db
      .select({ reference: requests.reference })
      .from(requests)
      .where(eq(requests.submissionId, spec.submissionId))
      .get();
  const previous = await lookup();
  if (previous) return ok(previous.reference);
  const reference =
    "KY-" + crypto.randomUUID().replaceAll("-", "").slice(0, 10).toUpperCase();
  let uploaded: StoredFile[] = [];
  try {
    // These private retrieval paths exist only in the owner's database. They
    // are never returned in the receipt or derived from a public reference.
    if (files.length) uploaded = await storeFiles(env.BUCKET!, files);
    const write = db
      .insert(requests)
      .values({ ...spec, reference, files: uploaded });
    if (/^test only\b/im.test(spec.description.trim())) await write;
    else
      await db.batch([
        write,
        db
          .insert(researchJobs)
          .values({ reference, writeKey: crypto.randomUUID() }),
      ]);
    return ok(reference);
  } catch {
    const saved = await lookup().catch(() => undefined);
    if (saved?.reference === reference) return ok(reference);
    if (uploaded.length) await removeFiles(env.BUCKET!, uploaded);
    return saved ? ok(saved.reference) : fail("unavailable", 503);
  }
}
