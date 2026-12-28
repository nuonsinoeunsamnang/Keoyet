"use client";
import { useRef, useState } from "react";
import { Paperclip } from "lucide-react";
import type { Entry, Inquiry, Update } from "@/lib/pilot";
import type { StoredFile } from "@/lib/files";
import type { Language } from "@/lib/outreach";
import { buyerRecord } from "@/lib/followup";
import {
  buyerDocument,
  money,
  priceSummary,
  shortlist,
  target,
} from "@/lib/shortlist";
import { LanguageChoice, MessageDraft } from "./followup";

export function FileLinks({
  files,
  label = "",
}: {
  files?: StoredFile[];
  label?: string;
}) {
  return files?.map((f, i) =>
    f.path ? (
      <a
        key={i}
        className="file"
        href={f.path}
        download
        referrerPolicy="no-referrer"
      >
        <Paperclip />
        {label}
        {f.name}
      </a>
    ) : (
      <small key={i}>
        {label}
        {f.name}
      </small>
    ),
  );
}

// Compare the prices, then send the buyer one document.
export default function BuyerPanel({
  request: r,
  history,
  save,
}: {
  request: Inquiry;
  // Every request, so a returning supplier can reuse saved papers.
  history: Update[];
  save: (
    entry: Pick<Entry, "supplier" | "stage" | "note" | "offer">,
  ) => Promise<void>;
}) {
  const [lang, choose] = useState<Language>(r.locale === "km" ? "km" : "en");
  const [busy, lock] = useState(false);
  const [message, notify] = useState("");
  const frame = useRef<HTMLIFrameElement>(null);
  const lines = shortlist(r, history);
  if (!lines.length)
    return <p>The comparison starts once this request has a list of items.</p>;
  if (r.queued)
    return (
      <p>The item list is being researched again. Prices return after that.</p>
    );
  const { lowest, unpriced, total, unchecked } = priceSummary(lines);
  const complete = lines.filter((l) => l.ready >= target).length;
  const email = buyerRecord(r, history, lang);
  const sent = history.find(
    (u) => u.reference === r.reference && u.entry.stage === "Shared",
  );
  async function log() {
    lock(true);
    try {
      await save({
        supplier: "Buyer",
        stage: "Shared",
        note:
          "Shortlist sent to the buyer · " +
          complete +
          " of " +
          lines.length +
          " items complete",
      });
      notify("Logged as sent.");
    } catch {
      notify("Save could not be confirmed. Reload before retrying.");
    } finally {
      lock(false);
    }
  }
  async function confirm(supplier: string, offer: NonNullable<Entry["offer"]>) {
    lock(true);
    try {
      const { unchecked: _, ...checked } = offer;
      await save({
        supplier,
        stage: "Offer",
        note: "Price for " + offer.item + ", checked against the original",
        offer: checked,
      });
      notify("Price checked: " + supplier + ".");
    } catch {
      notify("Save could not be confirmed. Reload before retrying.");
    } finally {
      lock(false);
    }
  }
  return (
    <div className="shortlist">
      <h3>
        {lines.length - unpriced.length} of {lines.length} items have a price
      </h3>
      <p>
        {total > 0 && (
          <>
            Lowest prices add up to <b>{money(total, "USD")}</b>, before
            checking differences, VAT and delivery.{" "}
          </>
        )}
        {complete} of {lines.length} items have {target} complete suppliers.
        {unchecked > 0 &&
          " " +
            unchecked +
            (unchecked === 1 ? " price needs" : " prices need") +
            " your check."}
      </p>
      {unpriced.length > 0 && (
        <p className="missing">No price yet: {unpriced.join(" · ")}</p>
      )}
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Supplier</th>
              <th>Unit price</th>
              <th>Delivery and payment</th>
              <th>Differences and gaps</th>
            </tr>
          </thead>
          {lines.map(({ item, rows, ready }, n) => (
            <tbody key={n}>
              <tr>
                <th colSpan={4} scope="rowgroup">
                  {item.name} · {item.quantity ?? "?"} {item.unit}{" "}
                  <em data-ok={ready >= target}>
                    {ready} of {target}
                  </em>
                </th>
              </tr>
              {rows.map(({ supplier, offer: o, gaps, share, files }) => (
                <tr key={supplier}>
                  <td>
                    <b>{supplier}</b>
                    {!share && <small>Hidden from the buyer</small>}
                    <FileLinks files={files} />
                  </td>
                  <td>
                    <b>{money(o.unitPrice, o.currency)}</b>{" "}
                    {rows.length > 1 &&
                      o.currency === "USD" &&
                      o.unitPrice === lowest[n] && (
                        <em data-ok="true">Lowest</em>
                      )}
                    <small>
                      {o.quantity} {o.unit} ·{" "}
                      {money(o.unitPrice * o.quantity, o.currency)}
                    </small>
                  </td>
                  <td>
                    {[o.delivery, o.payment].filter(Boolean).join(" · ") || "–"}
                  </td>
                  <td>
                    {o.differs && <b>{o.differs}</b>}
                    <small>
                      {gaps.map((g) => g.en).join(" · ") || "Nothing missing"}
                    </small>
                    {o.unchecked && (
                      <button
                        className="channel"
                        disabled={busy}
                        onClick={() => confirm(supplier, o)}
                      >
                        Price is right
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td colSpan={4}>No price yet</td>
                </tr>
              )}
            </tbody>
          ))}
        </table>
      </div>
      <small role="status">{message}</small>
      <div className="bar">
        <h3>What the buyer gets</h3>
        <div className="line">
          <LanguageChoice lang={lang} choose={choose} />
          <button
            className="action"
            onClick={() => frame.current?.contentWindow?.print()}
          >
            Print or save PDF
          </button>
        </div>
      </div>
      <iframe
        ref={frame}
        title="Buyer document"
        sandbox="allow-same-origin allow-modals"
        srcDoc={buyerDocument(r, history, lang)}
      />
      {email && (
        <details>
          <summary>Same prices as email text</summary>
          <MessageDraft
            key={email}
            label="Email to the buyer"
            text={email}
            lang={lang}
          />
        </details>
      )}
      <div className="line sent">
        <button className="channel" disabled={busy} onClick={log}>
          I sent it to the buyer
        </button>
        <small>
          {message ||
            (sent
              ? "Last sent " +
                new Date(sent.created).toLocaleDateString("en-GB", {
                  timeZone: "Asia/Phnom_Penh",
                  day: "numeric",
                  month: "short",
                })
              : "Nothing is sent automatically.")}
        </small>
      </div>
    </div>
  );
}
