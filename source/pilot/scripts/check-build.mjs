// Build the shared UI and handlers without the hosting framework. This router
// is only for isolated Miniflare tests. Production needs a verified identity gateway.
import { execFileSync } from "node:child_process";
import { build } from "esbuild";
import { rmSync } from "node:fs";
import { resolve } from "node:path";
rmSync("dist", { recursive: true, force: true });
execFileSync(
  process.execPath,
  ["lib/speech/assets.mjs", "dist/client/voice-v1"],
  { stdio: "inherit" },
);
const shared = {
  bundle: true,
  alias: { "@": resolve(".") },
  format: "esm",
  jsx: "automatic",
};
await build({
  ...shared,
  entryPoints: ["app/pilot/desk.tsx"],
  outfile: "dist/client/desk.js",
  minify: true,
});
await build({
  ...shared,
  platform: "neutral",
  mainFields: ["module", "main"],
  external: ["cloudflare:workers"],
  outfile: "dist/server/index.js",
  stdin: {
    resolveDir: process.cwd(),
    contents: `
    import * as pilot from "./app/api/pilot/route.ts";
    import * as requests from "./app/api/requests/route.ts";
    import * as research from "./app/api/research/route.ts";
    import * as file from "./app/api/attachment/[key]/route.ts";
    export default {fetch(req){
      const path=new URL(req.url).pathname;
      const match=path.match(/^\\/api\\/attachment\\/([a-f0-9]{64})$/);
      if(match && req.method==="GET") return file.GET(req,{params:Promise.resolve({key:match[1]})});
      const route={"/api/pilot":pilot,"/api/requests":requests,"/api/research":research}[path];
      return route?.[req.method]?.(req) ?? new Response(null,{status:404});
    }};
  `,
  },
});
