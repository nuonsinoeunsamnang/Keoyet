export type StoredFile = { name: string; bytes: number; path: string };
type Bucket = Pick<R2Bucket, "put" | "delete">;

// Pictures and sound the desk shows in place, by the end of the name.
const types: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  ogg: "audio/ogg",
  webm: "audio/webm",
};
export const mediaType = (name: string) =>
  types[name.split(".").pop()!.toLowerCase()];
export const isPicture = (name: string) =>
  !!mediaType(name)?.startsWith("image/");

const objectKey = (f: StoredFile) => "inquiries/" + f.path.split("/").pop();

// Windows and Linux programs, whatever the file is called.
export async function isProgram(f: File) {
  const b = new Uint8Array(await f.slice(0, 4).arrayBuffer());
  const starts = (...v: number[]) => v.every((x, i) => b[i] === x);
  return starts(77, 90) || starts(127, 69, 76, 70);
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
      // Long names keep their end, which holds the extension.
      const name = [...f.name.replace(/[\u0000-\u001f/\\]/g, "_")]
        .slice(-200)
        .join("");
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
