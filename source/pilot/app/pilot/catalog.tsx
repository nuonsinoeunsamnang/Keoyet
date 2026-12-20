"use client";
import { useState } from "react";
import type { Inquiry, Update } from "@/lib/pilot";
import { catalog } from "@/lib/catalog";
export default function Catalog({
  inbox,
  history,
  open,
}: {
  inbox: Inquiry[];
  history: Update[];
  open: (reference: string) => void;
}) {
  const [query, search] = useState("");
  const [pricesOnly, restrict] = useState(false);
  const groups = catalog(inbox, history, query)
    .map((rows) =>
      rows.filter(
        (r) =>
          !pricesOnly ||
          (r.kind !== "Advertised" && r.perUnit != null) ||
          r.amount,
      ),
    )
    .filter((rows) => rows.length);
  return (
    <section className="catalog">
      <div className="bar">
        <h2>Supplier catalog · {groups.length}</h2>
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
        aria-label="Search supplier catalog"
        placeholder="Search shop, category, model or contact"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      <p>
        Check quantity, specifications, tax and delivery before using a past
        price. Public listings are unconfirmed.
      </p>
      {!groups.length && (
        <p>
          {pricesOnly
            ? "No matching quotes or payments. Use Replies to record a price."
            : "No matching suppliers."}
        </p>
      )}
      {groups.map((rows) => {
        const name = rows[0].supplier;
        const contacts = [
          ...new Set(
            rows.flatMap((r) => [r.email, r.telegram]).filter(Boolean),
          ),
        ];
        return (
          <details key={name}>
            <summary>
              <b>{name}</b>
              <span>
                {rows.length} {rows.length === 1 ? "record" : "records"}
              </span>
            </summary>
            {contacts.length > 0 && <p>{contacts.join(" · ")}</p>}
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
                    per {r.unit} · Qty {r.quantity}
                    {r.amount ? " · Order average" : ""}
                  </strong>
                )}
                {r.amount && <div>Full order · USD {r.amount}</div>}
                {r.specs && <small>{r.specs}</small>}
                <div className="brief">{r.detail}</div>
                {r.terms && <p>{r.terms}</p>}
                <div className="line">
                  {r.url && (
                    <a href={r.url} target="_blank" rel="noreferrer">
                      View source
                    </a>
                  )}
                  <button onClick={() => open(r.reference)}>
                    Open request {r.reference}
                  </button>
                </div>
              </article>
            ))}
          </details>
        );
      })}
    </section>
  );
}
