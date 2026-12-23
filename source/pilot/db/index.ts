import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "./schema";

export function getDb() {
  if (!env.DB) {
    throw new Error(
      "The D1 binding DB is missing. See scripts/deploy.mjs."
    );
  }

  return drizzle(env.DB, { schema });
}
