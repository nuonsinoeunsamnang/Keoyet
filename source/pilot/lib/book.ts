import { z } from "zod";
import { phonePattern } from "./outreach.ts";
import { supplierKey } from "./pilot.ts";

const required = z.string().trim().min(1);
// One thing a supplier sells, as they told us or as we saw it.
const goods = z
  .object({
    item: required.max(180),
    khmer: required.max(180).optional(),
    // Shop types and kinds of goods, to browse by.
    categories: z.array(required.max(80)).min(1).max(6),
    // Other words a buyer might use, in either language.
    terms: z.array(required.max(100)).max(12).default([]),
    // They told us, we saw it listed, or they told us they do not sell it.
    how: z.enum(["said", "seen", "no"]),
    // How we know, and what sets it apart: model, size, what was unclear.
    note: required.max(400),
    // A price they gave us. An advertised one goes in the note.
    price: z
      .object({
        unitPrice: z.number().positive().finite(),
        currency: z.enum(["USD", "KHR"]),
        quantity: z.number().positive().finite().optional(),
        written: z.boolean(),
        on: z.string().date(),
      })
      .strict()
      .optional(),
  })
  .strict()
  // Only they can give a price.
  .refine((g) => !g.price || g.how === "said");
// A supplier we know outside any request in the desk.
export const known = z
  .object({
    supplier: required.max(120),
    phone: z.string().regex(phonePattern).nullable().default(null),
    telegram: z
      .string()
      .regex(/^@[a-z0-9_]{4,32}$/i)
      .nullable()
      .default(null),
    email: z.string().email().max(160).nullable().default(null),
    url: z
      .string()
      .url()
      .max(500)
      .regex(/^https:\/\//)
      .optional(),
    // When this was last seen to be true.
    seen: z.string().date(),
    sells: z.array(goods).min(1).max(40),
  })
  .strict();
export type KnownSupplier = z.infer<typeof known>;

const contacts = (s: KnownSupplier) =>
  [s.phone, s.telegram, s.email].flatMap((c) => c?.toLowerCase() ?? []);

// Add what we just learned to what we had. The newest word on an item wins, and
// nothing already known is dropped. Null when a contact belongs to another
// supplier, because that is probably the same shop under a second name.
export function addToBook(book: KnownSupplier[], found: KnownSupplier[]) {
  const all = new Map(book.map((s) => [supplierKey(s.supplier), s]));
  for (const s of found) {
    const key = supplierKey(s.supplier);
    const before = all.get(key);
    const taken = [...all].some(
      ([k, other]) =>
        k !== key && contacts(other).some((c) => contacts(s).includes(c)),
    );
    if (taken) return null;
    const names = new Set(s.sells.map((g) => supplierKey(g.item)));
    const next = {
      ...s,
      supplier: before?.supplier ?? s.supplier,
      phone: s.phone ?? before?.phone ?? null,
      telegram: s.telegram ?? before?.telegram ?? null,
      email: s.email ?? before?.email ?? null,
      url: s.url ?? before?.url,
      sells: [
        ...s.sells,
        ...(before?.sells ?? []).filter((g) => !names.has(supplierKey(g.item))),
      ],
    };
    // Too many items to keep them all.
    if (next.sells.length > 40) return null;
    all.set(key, next);
  }
  return found.map((s) => all.get(supplierKey(s.supplier))!);
}

const words = (s: string) =>
  supplierKey(s)
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean)
    .map((w) => (/^[a-z]{2,}[^s]s$/.test(w) ? w.slice(0, -1) : w))
    .join(" ");
// Whether two names mean the same goods: "water dispenser" and "Hot and cold
// water dispensers" do. One word is too loose, since "bottle" fits anything, and
// Khmer has no spaces to tell a word from part of one, so those must be equal.
export function sameGoods(a: string, b: string) {
  const [x, y] = [words(a), words(b)].sort((p, q) => p.length - q.length);
  if (!x) return false;
  return (
    x === y || (/^[a-z0-9]+( [a-z0-9]+)+$/.test(x) && ` ${y} `.includes(` ${x} `))
  );
}
// Every word of a search, in any order. Short words need the exact phrase, so
// "Shop C" does not find every shop with a C in it.
export function finds(text: string, query: string) {
  if (supplierKey(text).includes(supplierKey(query))) return true;
  const wanted = words(query).split(" ");
  const inside = words(text);
  return wanted.every((w) => w.length > 2 && inside.includes(w));
}
