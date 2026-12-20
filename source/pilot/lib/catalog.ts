import type { Inquiry, Update } from "./pilot";

export type RecordLine = {
  supplier: string;
  reference: string;
  date: string;
  kind: string;
  item: string;
  detail: string;
  terms: string;
  url?: string;
  email?: string;
  telegram?: string;
  amount?: string;
  unit?: string;
  quantity?: number;
  currency?: string;
  tags: string[];
  perUnit?: number;
  specs?: string;
};
const normalize = (s: string) =>
  s.normalize("NFKC").toLowerCase().trim().replace(/\s+/gu, " ");
export function catalog(inbox: Inquiry[], history: Update[], query = "") {
  const groups = new Map<string, RecordLine[]>();
  const add = (row: RecordLine) => {
    const key = normalize(row.supplier);
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  };
  for (const request of inbox) {
    if (/^test only\b/im.test(request.description.trim())) continue;
    const r = request.research;
    const reference = request.reference;
    for (const lead of r?.leads ?? []) {
      for (const match of lead.matches) {
        const item = r?.items[match.line - 1];
        if (!item) continue;
        add({
          reference,
          supplier: lead.supplier,
          kind: match.basis === "shop" ? "Shop lead" : "Public listing",
          email: lead.email ?? undefined,
          telegram: lead.telegram ?? undefined,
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
        });
      }
    }
    for (const u of history.filter((h) => h.reference === reference)) {
      const e = u.entry,
        p = e.price;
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
        date: p?.date ?? u.created,
        kind: p?.kind ?? (verified ? "Reviewed quote" : e.stage),
        item: p?.item ?? name,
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
  const tokens = normalize(query).split(" ");
  return [...groups.values()]
    .map((rows) => rows.sort((a, b) => b.date.localeCompare(a.date)))
    .map((rows) =>
      rows.filter((row) => {
        const haystack = normalize(
          [
            row.supplier,
            row.item,
            row.kind,
            row.detail,
            row.terms,
            row.specs,
            row.email,
            row.telegram,
            ...row.tags,
          ].join(" "),
        );
        return tokens.every((t) => haystack.includes(t));
      }),
    )
    .filter((rows) => rows.length)
    .sort((a, b) => b[0].date.localeCompare(a[0].date));
}
