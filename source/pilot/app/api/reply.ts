// How a supplier's reply is read and saved, whoever sends it.
import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { updates } from "@/db/schema";
import {
  isProgram,
  removeFiles,
  storeFiles,
  type StoredFile,
} from "@/lib/files";
import type { Entry } from "@/lib/pilot";
import { byteLimit, validateFiles } from "@/lib/request";

// JSON, or a form with the same JSON in one field plus the supplier's files.
export async function readReply(req: Request, field: string) {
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
      (await Promise.all(files.map(isProgram))).some(Boolean)
    )
      return null;
    return { payload: JSON.parse(String(form.get(field))), files };
  } catch {
    return null;
  }
}

// One statement, so a reply is never half saved. Files belong to the first
// entry, which holds the reply, and to each certificate and proof in it.
export async function saveReply(
  reference: string,
  all: { id: string; entry: Entry }[],
  files: File[],
) {
  const db = getDb();
  const [main] = all;
  const find = () =>
    db.select().from(updates).where(eq(updates.id, main.id)).get();
  const write = async (stored?: StoredFile[]) => {
    const [first, ...rest] = all.map((u) =>
      db
        .insert(updates)
        .values({
          reference,
          id: u.id,
          entry:
            stored && (u === main || u.entry.paper || u.entry.proof)
              ? { ...u.entry, files: stored }
              : u.entry,
        })
        .returning(),
    );
    // Batch single-row inserts so replies stay atomic past D1's 100-parameter statement limit.
    const rows = (await db.batch([first, ...rest])).flat();
    const saved = rows.find((x) => x.id === main.id)!;
    return all.length > 1
      ? { ...saved, also: rows.filter((x) => x !== saved) }
      : saved;
  };
  const result = (status: number, saved: unknown = null) => ({ status, saved });
  if (await find()) return result(409);
  if (!files.length)
    return write().then(
      (saved) => result(201, saved),
      async () => result((await find()) ? 409 : 503),
    );
  if (!env.BUCKET) return result(503);
  const stored = await storeFiles(env.BUCKET, files).catch(() => null);
  if (!stored) return result(503);
  try {
    return result(201, await write(stored));
  } catch {
    // The row may exist even when the response was lost. Keep its files then.
    const saved = await find().catch(() => null);
    if (saved?.entry.files?.[0]?.path === stored[0].path)
      return result(201, saved);
    if (saved !== null) await removeFiles(env.BUCKET, stored);
    return result(503);
  }
}
