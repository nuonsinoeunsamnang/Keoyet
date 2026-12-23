// The Sites gateway provides the authenticated visitor headers.
export function access(req: Request, owner?: string) {
  const id = req.headers.get("oai-authenticated-user-id");
  const email = req.headers.get("oai-authenticated-user-email");
  if (!id || !email) return 401;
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
