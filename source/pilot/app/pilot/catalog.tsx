"use client";
import { useState } from "react";
import { closure, supplierKey, type Inquiry, type Update } from "@/lib/pilot";
import { memoryText, type Known } from "@/lib/followup";
import type { KnownSupplier } from "@/lib/book";
import { benchmarks, catalog, certainty } from "@/lib/catalog";
import { ContactButtons } from "./contact";
const fmt = (v: number) =>
  v.toLocaleString("en-US", { maximumFractionDigits: 6 });
export default function Catalog({
  inbox,
  history,
  book,
  known,
  open,
  demo,
}: {
  inbox: Inquiry[];
  book?: KnownSupplier[];
  demo: boolean;
  history: Update[];
  known: Map<string, Known>;
  open: (reference: string) => void;
}) {
  const [query, search] = useState("");
  const [pricesOnly, restrict] = useState(false);
  const [category, choose] = useState("");
  const all = catalog(inbox, history, "", book);
  const visible = query ? catalog(inbox, history, query, book) : all;
  // English names only: the Khmer ones repeat them, and search finds both.
  const categories = [
    ...new Set(all.flat().flatMap((r) => r.categories ?? [])),
  ]
    .filter((c) => /^[ -~]+$/.test(c))
    .sort();
  const visibleIds = new Set(visible.flat().map((row) => row.id));
  const contactsByName = new Map(
    all.flatMap((rows) => {
      const contacts = [
        ...new Set(
          rows
            .flatMap((r) => [r.phone, r.telegram, r.email])
            .filter((v): v is string => !!v),
        ),
      ];
      return rows.map((r) => [r.supplier, contacts] as const);
    }),
  );
  const comparisons = benchmarks(all.flat()).filter(
    (group) =>
      !query.trim() ||
      group.samples.some((sample) => visibleIds.has(sample.id)),
  );
  const groups = visible
    .map((rows) =>
      rows.filter(
        (r) =>
          (!category || r.categories?.includes(category)) &&
          (!pricesOnly ||
            (r.kind !== "Advertised" && r.perUnit != null) ||
            r.amount),
      ),
    )
    .filter((rows) => rows.length)
    // The surest first, then the newest.
    .sort((a, b) => certainty(b) - certainty(a));
  return (
    <section className="catalog">
      <div className="bar">
        <h2>{groups.length} suppliers</h2>
        <label className="check">
          <input
            type="checkbox"
            checked={pricesOnly}
            onChange={(e) => restrict(e.target.checked)}
          />{" "}
          Quotes and payments only
        </label>
      </div>
      <input
        type="search"
        aria-label="Search all suppliers"
        placeholder="What do you need? Try water dispenser"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      {categories.length > 0 && (
        <select
          aria-label="Category"
          value={category}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      )}
      {comparisons.length > 0 && (
        <div className="comparisons">
          <h3>Negotiation benchmarks</h3>
          <small>
            Last 90 days · Latest checked unit price per supplier, with tax and
            delivery. Only identical specifications, quantity, location,
            currency and terms are grouped.
          </small>
          {comparisons.map(({ key, samples, median }) => {
            const first = samples[0],
              n = samples.length;
            return (
              <details key={key}>
                <summary>
                  <b>
                    {first.kind} · {first.item} · {first.quantity} {first.unit}{" "}
                    · {first.market}
                  </b>
                  <span>
                    {n} {n === 1 ? "supplier" : "suppliers"}
                  </span>
                  <strong>
                    {median === null
                      ? 3 - n + " more needed"
                      : "Median " +
                        first.currency +
                        " " +
                        fmt(median) +
                        " per " +
                        first.unit}
                  </strong>
                </summary>
                <p>
                  {first.specs} · {first.terms}
                </p>
                {median !== null && (
                  <p>
                    Range · {first.currency} {fmt(first.perUnit!)} –{" "}
                    {fmt(samples[n - 1].perUnit!)} per {first.unit}
                  </p>
                )}
                {samples.map((row) => (
                  <div className="line" key={row.supplier}>
                    <b>{row.supplier}</b> · {row.currency} {fmt(row.perUnit!)} ·{" "}
                    {row.date}
                    <button onClick={() => open(row.reference)}>
                      Open request
                    </button>
                  </div>
                ))}
              </details>
            );
          })}
        </div>
      )}
      {!groups.length && (
        <p>
          {pricesOnly
            ? "No matching quotes or payments. "
            : "No matching suppliers."}
        </p>
      )}
      {groups.map((rows) => {
        const name = rows[0].supplier;
        const contacts = contactsByName.get(name) ?? [];
        const price = rows.find((r) => r.perUnit != null);
        return (
          <details key={name}>
            <summary>
              <b>
                {name}
                {closure(history, name) && " · Closed"}
                <small>
                  {[...new Set(rows.map((r) => r.item))].slice(0, 3).join(" · ")}
                  {price &&
                    " · " +
                      price.currency +
                      " " +
                      fmt(price.perUnit!) +
                      " each, " +
                      price.date.slice(0, 10)}
                </small>
              </b>
              <span>{contacts[0] ?? "No contact yet"}</span>
            </summary>
            <p>{memoryText(known.get(supplierKey(name)))}</p>
            {contacts.length > 0 && (
              <div className="line">
                {contacts.map((value) => (
                  <ContactButtons
                    key={value}
                    demo={demo}
                    contact={
                      value.startsWith("+")
                        ? { phone: value }
                        : value.startsWith("@")
                          ? { telegram: value }
                          : { email: value }
                    }
                  />
                ))}
              </div>
            )}
            {rows.map((r, n) => (
              <article key={n}>
                <div className="line">
                  <em>{r.kind}</em>
                  <small>{r.date.slice(0, 10)}</small>
                  <b>{r.item}</b>
                </div>
                {r.perUnit != null && (
                  <strong>
                    {r.currency}{" "}
                    {r.perUnit.toLocaleString("en-US", {
                      maximumFractionDigits: 4,
                    })}{" "}
                    each{r.quantity ? " · " + r.quantity + " " + (r.unit ?? "units") : ""}
                    {r.amount ? " · Order average" : ""}
                  </strong>
                )}
                {r.amount && <div>Full order · USD {r.amount}</div>}
                {r.specs && <small>{r.specs}</small>}
                {r.market && (
                  <small>
                    {r.market} {r.checked ? "· Evidence checked" : ""}
                  </small>
                )}
                <div className="brief">{r.detail}</div>
                {r.terms && <p>{r.terms}</p>}
                <div className="line">
                  {r.url && (
                    <a href={r.url} target="_blank" rel="noreferrer">
                      View source
                    </a>
                  )}
                  {r.reference && (
                    <button onClick={() => open(r.reference)}>
                      Open request {r.reference}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </details>
        );
      })}
    </section>
  );
}
