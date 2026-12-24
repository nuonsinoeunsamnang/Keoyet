// Fetch a public model once, check it is the exact file we chose, and keep it
// in this browser. Nothing is sent to the host except the request itself.
const limit = 130000000;

async function verified(bytes, model) {
  const result = await crypto.subtle.digest("SHA-256", bytes);
  const digest = Array.from(new Uint8Array(result), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
  return digest === model.hash;
}
async function download(url, progress) {
  progress(0);
  const response = await fetch(url, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  if (!response.ok || !response.body) throw Error("Download unavailable.");
  const reader = response.body.getReader(),
    chunks = [];
  let size = 0,
    last = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw Error("Unexpected file.");
    }
    chunks.push(value);
    if (size - last >= 1000000) {
      last = size;
      progress(Math.floor(size / 1000000));
    }
  }
  return new Blob(chunks).arrayBuffer();
}
// `file` is a copy the owner downloaded by hand.
export async function loadModel(model, progress, file) {
  let cache;
  try {
    cache = await caches.open("keoyet-voices-v1");
    const hit = await cache.match(model.url);
    if (hit) {
      const bytes = await hit.arrayBuffer();
      if (await verified(bytes, model)) return bytes;
      await cache.delete(model.url);
    }
  } catch {
    /* Private browsing can disable cache storage. */
  }
  if (file?.size > limit) throw Error("Unexpected file.");
  const bytes = file
    ? await file.arrayBuffer()
    : await download(model.url, progress);
  if (!(await verified(bytes, model))) throw Error("Unexpected file.");
  try {
    await cache?.put(model.url, new Response(bytes));
  } catch {
    /* Still usable when storage is full. */
  }
  return bytes;
}
