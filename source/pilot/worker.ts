// The whole back end: public intake, the buyer's private page, the owner's private API and research access.
import { createRemoteJWKSet, jwtVerify } from "jose";
import * as attachment from "./app/api/attachment/[key]/route";
import * as buyer from "./app/api/buyer/route";
import * as health from "./app/api/health/route";
import * as pilot from "./app/api/pilot/route";
import * as quotes from "./app/api/quotes/route";
import * as requests from "./app/api/requests/route";
import * as research from "./app/api/research/route";
import { ownerHeader } from "./lib/operator";

type Handler = (req: Request) => Promise<Response>;
const routes: Record<string, Partial<Record<string, Handler>>> = {
  "/api/buyer": buyer,
  "/api/health": health,
  "/api/pilot": pilot,
  "/api/quotes": quotes,
  "/api/requests": requests,
  "/api/research": research,
};
let keys: ReturnType<typeof createRemoteJWKSet> | undefined;

// Cloudflare Access signs the visitor in at /pilot and sets this cookie.
async function signedInEmail(req: Request, env: Cloudflare.Env) {
  const token =
    req.headers.get("cf-access-jwt-assertion") ??
    req.headers.get("cookie")?.match(/(?:^|;\s*)CF_Authorization=([^;]+)/)?.[1];
  if (!token || !env.TEAM_DOMAIN || !env.ACCESS_AUD) return null;
  keys ??= createRemoteJWKSet(
    new URL(env.TEAM_DOMAIN + "/cdn-cgi/access/certs"),
  );
  try {
    const { payload } = await jwtVerify(token, keys, {
      issuer: env.TEAM_DOMAIN,
      audience: env.ACCESS_AUD,
      algorithms: ["RS256"],
    });
    return typeof payload.email === "string" ? payload.email : null;
  } catch {
    return null;
  }
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    const key = pathname.match(/^\/api\/attachment\/([a-f0-9]{64})$/)?.[1];
    const handler = key
      ? request.method === "GET" &&
        ((req: Request) =>
          attachment.GET(req, { params: Promise.resolve({ key }) }))
      : routes[pathname]?.[request.method];
    if (!handler) return new Response(null, { status: 404 });
    // Public routes that need no sign-in. Buyer and health share the higher rate.
    const limiter =
      pathname === "/api/requests"
        ? env.INTAKE_LIMIT
        : pathname === "/api/buyer" || pathname === "/api/health"
          ? env.BUYER_LIMIT ?? env.INTAKE_LIMIT
          : undefined;
    if (limiter) {
      const ip =
        pathname + (request.headers.get("cf-connecting-ip") ?? "unknown");
      if (!(await limiter.limit({ key: ip })).success)
        return new Response(null, { status: 429 });
    }
    // Only a verified sign-in may set this header. Drop any copy a caller sent.
    const headers = new Headers(request.headers);
    headers.delete(ownerHeader);
    const email = await signedInEmail(request, env);
    if (email) headers.set(ownerHeader, email);
    return handler(new Request(request, { headers }));
  },
} satisfies ExportedHandler<Cloudflare.Env>;
