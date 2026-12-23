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
