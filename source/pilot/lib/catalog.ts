import { finds, type KnownSupplier } from "./book.ts";
import { isBuyerEntry, type Inquiry, type Update } from "./pilot.ts";

export type RecordLine = {
  supplier: string;
  // Empty for a supplier known from outside the desk's requests.
  reference: string;
  date: string;
  kind: string;
  item: string;
  detail: string;
  terms: string;
  url?: string;
  email?: string;
  telegram?: string;
  phone?: string;
  amount?: string;
  unit?: string;
  quantity?: number;
  currency?: string;
  tags: string[];
  categories?: string[];
  perUnit?: number;
  specs?: string;
  checked?: boolean;
  market?: string;
  id?: string;
  logged?: string;
};
const normalize = (s: string) =>
  s.normalize("NFKC").toLowerCase().trim().replace(/\s+/gu, " ");
export function catalog(
  inbox: Inquiry[],
  history: Update[],
  query = "",
  book: KnownSupplier[] = [],
) {
  const groups = new Map<string, RecordLine[]>();
  const add = (row: RecordLine) => {
    const key = normalize(row.supplier);
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  };
  for (const { sells, supplier, seen, url, ...s } of book)
    for (const g of sells)
      add({
        reference: "",
        supplier,
        phone: s.phone ?? undefined,
        telegram: s.telegram ?? undefined,
        email: s.email ?? undefined,
        url,
        date: g.price?.on ?? seen,
        kind: g.price
          ? g.price.written
            ? "Typed price"
            : "Spoken price"
          : { said: "Says yes", seen: "Public listing", no: "Says no" }[g.how],
        item: g.item,
        detail: g.note,
        terms: "",
        tags: [g.khmer ?? "", ...g.terms, ...g.categories],
        categories: g.categories,
        perUnit: g.price?.unitPrice,
        currency: g.price?.currency,
        quantity: g.price?.quantity,
      });
  for (const request of inbox) {
    if (/^test only\b/im.test(request.description.trim())) continue;
    const r = request.research;
    const reference = request.reference;
    // Owner edits are scoped to the request. Never route an inquiry to a
    // similarly named supplier in another request.
    const logs = history.filter((h) => h.reference === reference);
    const contactFor = (supplier: string) =>
      logs.find((h) => h.entry.contact && h.entry.supplier === supplier);
    for (const lead of r?.leads ?? []) {
      const contact = contactFor(lead.supplier)?.entry.contact ?? lead;
      for (const match of lead.matches) {
        const item = r?.items[match.line - 1];
        if (!item) continue;
        add({
          reference,
          supplier: lead.supplier,
          kind: match.basis === "shop" ? "Shop lead" : "Public listing",
          email: contact.email ?? undefined,
          telegram: contact.telegram ?? undefined,
          phone: contact.phone ?? undefined,
          date: request.checkedAt ?? request.receivedAt,
          item: item.name,
          url: match.url,
          detail: match.listing,
          terms: match.check,
          tags: [
            item.khmer?.name ?? "",
            ...item.terms,
            ...(item.categories ?? []),
          ],
          categories: item.categories,
        });
      }
    }
    for (const u of logs) {
      const e = u.entry,
        p = e.price,
        o = e.offer;
      if (
        isBuyerEntry(e) ||
        [
          "Registration",
          "Paper",
          "Reuse",
          "Match",
          "Logo",
          "Closed",
          "Fit",
        ].includes(e.stage)
      )
        continue;
      if (o) {
        add({
          reference,
          supplier: e.supplier,
          date: u.created,
          kind: o.written ? "Quoted" : "Unconfirmed offer",
          item: o.item,
          id: u.id,
          logged: u.created,
          detail: e.note,
          terms: [o.model, "VAT: " + o.vat, o.delivery, o.payment]
            .filter(Boolean)
            .join(" · "),
          tags: [],
          currency: o.currency,
          quantity: o.quantity,
          unit: o.unit,
          perUnit: o.unitPrice,
        });
        continue;
      }
      const verified =
        e.stage === "For review" && e.verified && Number(e.total) > 0;
      // Never infer an item price from a bundle, a changed request, or an ad.
      const fresh =
        !request.queued &&
        request.checkedAt &&
        Date.parse(u.created) >= Date.parse(request.checkedAt);
      const line = fresh && r?.items.length === 1 ? r.items[0] : null;
      const name =
        line?.name ??
        (fresh && r?.items.length
          ? "Full order · " + r.items.length + " items"
          : "Order");
      const qty = line?.quantity ?? undefined;
      add({
        reference,
        supplier: e.supplier,
        ...(e.contact && contactFor(e.supplier) === u
          ? {
              email: e.contact.email ?? undefined,
              telegram: e.contact.telegram ?? undefined,
              phone: e.contact.phone ?? undefined,
            }
          : {}),
        date: p?.date ?? u.created,
        kind: p?.kind ?? (verified ? "Reviewed quote" : e.stage),
        item: p?.item ?? name,
        market: p?.market,
        checked: p?.confirmed,
        id: u.id,
        logged: u.created,
        detail: e.note,
        terms: p?.terms ?? e.terms ?? "",
        tags: p ? [] : (line?.terms ?? []),
        specs: p?.specs ?? line?.specs,
        amount: p ? undefined : verified ? e.total : undefined,
        currency: p?.currency ?? "USD",
        quantity: p?.quantity ?? qty,
        unit: p?.unit ?? line?.unit,
        perUnit:
          p?.unitPrice ?? (verified && qty ? Number(e.total) / qty : undefined),
      });
    }
  }
  return [...groups.values()]
    .map((rows) => rows.sort((a, b) => b.date.localeCompare(a.date)))
    .map((rows) =>
      rows.filter((row) => {
        const haystack = [
          row.supplier,
          row.item,
          row.kind,
          row.detail,
          row.terms,
          row.specs,
          row.market,
          row.email,
          row.telegram,
          row.phone,
          ...row.tags,
        ].join(" ");
        return finds(haystack, query);
      }),
    )
    .filter((rows) => rows.length)
    .sort((a, b) => b[0].date.localeCompare(a[0].date));
}

// How sure we are that they sell it: a price, their word, a listing, then a guess
// from the type of shop. A no comes last.
export const certainty = (rows: RecordLine[]) =>
  Math.max(
    ...rows.map((r) =>
      r.perUnit != null
        ? 4
        : r.kind === "Says yes"
          ? 3
          : r.kind === "Public listing"
            ? 2
            : ["Says no", "Declined"].includes(r.kind)
              ? 0
              : 1,
    ),
  );

// Compare explicit, evidence-checked unit prices only. No averages derived from
// order totals. Keep each supplier's latest price for identical buying terms.
export function benchmarks(rows: RecordLine[], now = Date.now()) {
  const today = Date.parse(
    new Date(now + 7 * 3600000).toISOString().slice(0, 10),
  );
  const buckets = new Map<string, Map<string, RecordLine>>();
  for (const r of rows) {
    const age = (today - Date.parse(r.date)) / 86400000;
    if (
      !r.checked ||
      (r.kind !== "Quoted" && r.kind !== "Paid") ||
      !r.specs ||
      !r.market ||
      !r.terms ||
      !r.quantity ||
      !r.unit ||
      !r.currency ||
      !r.perUnit ||
      !Number.isFinite(age) ||
      age < 0 ||
      age >= 90 ||
      ["unknown", "pending", "tbd", "?", "n/a"].some((word) =>
        [r.specs!, r.market!, r.terms].some(
          (value) => normalize(value) === word,
        ),
      )
    )
      continue;
    const key = JSON.stringify([
      r.kind,
      r.currency,
      r.quantity,
      ...[r.item, r.specs, r.unit, r.market, r.terms].map(normalize),
    ]);
    const bySupplier = buckets.get(key) ?? new Map<string, RecordLine>();
    const supplier = normalize(r.supplier);
    const previous = bySupplier.get(supplier);
    if (
      !previous ||
      r.date > previous.date ||
      (r.date === previous.date && (r.logged ?? "") > (previous.logged ?? ""))
    )
      bySupplier.set(supplier, r);
    buckets.set(key, bySupplier);
  }
  return [...buckets.entries()]
    .map(([key, bySupplier]) => {
      const samples = [...bySupplier.values()].sort(
        (a, b) => a.perUnit! - b.perUnit!,
      );
      const n = samples.length,
        mid = Math.floor(n / 2);
      const median =
        n < 3
          ? null
          : n % 2
            ? samples[mid].perUnit!
            : samples[mid - 1].perUnit! / 2 + samples[mid].perUnit! / 2;
      return { key, samples, median };
    })
    .sort((a, b) => b.samples.length - a.samples.length);
}
