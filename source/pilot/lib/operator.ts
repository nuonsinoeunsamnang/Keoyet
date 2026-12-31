// worker.ts sets this after it verifies the sign-in, and strips any other copy.
export const ownerHeader = "x-keoyet-verified-email";
export function access(req: Request, owner?: string) {
  const email = req.headers.get(ownerHeader);
  if (!email) return 401;
  if (!owner || owner.trim().toLowerCase() !== email.trim().toLowerCase())
    return 403;
  if (
    req.method !== "GET" &&
    (req.headers.get("origin") !== new URL(req.url).origin ||
      !/^(?:application\/json$|multipart\/form-data;)/i.test(
        req.headers.get("content-type") ?? "",
      ))
  )
    return 403;
  return 200;
}

const digest = async (s: string) =>
  new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
  );
// Whether the caller holds the secret Claude's own jobs use.
export async function hasToken(req: Request, secret?: string) {
  const sent = req.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
  if (!secret || secret.length < 32 || !sent) return false;
  const [a, b] = await Promise.all([digest(secret), digest(sent)]);
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ (b[i] ?? 0);
  return diff === 0;
}
