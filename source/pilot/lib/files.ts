export type StoredFile = { name: string; bytes: number; path: string };
type Bucket = Pick<R2Bucket, "put" | "delete">;

const objectKey = (f: StoredFile) => "inquiries/" + f.path.split("/").pop();

// Trust the leading bytes, not the extension or the browser's content type.
export async function matchesType(f: File) {
  const b = new Uint8Array(await f.slice(0, 16).arrayBuffer());
  const starts = (...v: number[]) => v.every((x, i) => b[i] === x);
  const s = new TextDecoder().decode(b);
  switch (f.name.split(".").pop()?.toLowerCase()) {
    case "pdf":
      return s.startsWith("%PDF-");
    case "xlsx":
    case "docx":
      return starts(80, 75, 3, 4);
    case "jpg":
    case "jpeg":
      return starts(255, 216, 255);
    case "png":
      return starts(137, 80, 78, 71, 13, 10, 26, 10);
    case "webp":
      return s.startsWith("RIFF") && s.slice(8, 12) === "WEBP";
    case "csv":
      return !b.includes(0);
    default:
      return false;
  }
}

export async function removeFiles(bucket: Bucket, files: StoredFile[]) {
  if (files.length)
    await bucket.delete(files.map(objectKey)).catch(() => undefined);
}

// Save every file or none. Paths are unguessable and still need a permitted reader.
export async function storeFiles(bucket: Bucket, files: File[]) {
  const stored: StoredFile[] = [];
  try {
    for (const f of files) {
      const name = f.name.replace(/[\u0000-\u001f/\\]/g, "_");
      const key = (crypto.randomUUID() + crypto.randomUUID()).replaceAll(
        "-",
        "",
      );
      await bucket.put("inquiries/" + key, await f.arrayBuffer(), {
        httpMetadata: { contentType: "application/octet-stream" },
        customMetadata: { filename: encodeURIComponent(name) },
      });
      stored.push({ name, bytes: f.size, path: "/api/attachment/" + key });
    }
    return stored;
  } catch (error) {
    await removeFiles(bucket, stored);
    throw error;
  }
}
