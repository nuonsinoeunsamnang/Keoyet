import { env } from "cloudflare:workers";
// A secret 244-bit capability per attachment. Do not expose a public listing
// or a lookup by request reference. Always serve as a download, never inline.
export async function GET(
  _: Request,
  ctx: { params: Promise<{ key: string }> },
) {
  const { key } = await ctx.params;
  const missing = () =>
    new Response("", { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!/^[0-9a-f]{64}$/.test(key) || !env.BUCKET) return missing();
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
