"use client";
import { useRef, useState } from "react";
import { Paperclip } from "lucide-react";
import {
  modelKey,
  supplierKey,
  type Entry,
  type Inquiry,
  type Update,
} from "@/lib/pilot";
import { isPicture, mediaType, type StoredFile } from "@/lib/files";
import type { Language } from "@/lib/outreach";
import { buyerRecord, followUpMessage, followUps } from "@/lib/followup";
import {
  buyerDocument,
  buyerOptions,
  money,
  priceSummary,
  readFacts,
  shortlist,
  target,
  trail,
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

// A small picture that opens large in place.
function Picture({ src, label }: { src: string; label: string }) {
  const large = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        className="picture"
        aria-label={"Enlarge: " + label}
        onClick={() => large.current?.showModal()}
      >
        <img loading="lazy" src={src} alt={label} />
      </button>
      <dialog ref={large} onClick={() => large.current?.close()}>
        <img loading="lazy" src={src} alt={label} />
        <button type="button" className="channel">
          Close
        </button>
      </dialog>
    </>
  );
}

// See it or hear it here. Anything else is a link to the file.
function Media({ file, label }: { file: StoredFile; label: string }) {
  if (!file.path || !mediaType(file.name)) return <FileLinks files={[file]} />;
  return isPicture(file.name) ? (
    <Picture src={file.path} label={label} />
  ) : (
    <audio controls preload="none" src={file.path} aria-label={label} />
  );
}

// One message for everything this supplier has not told us yet.
function Rest({
  request: r,
  history,
  supplier,
}: {
  request: Inquiry;
  history: Update[];
  supplier: string;
}) {
  const [lang, choose] = useState<Language>("km");
  const f = followUps(r, history).find(
    (x) => supplierKey(x.supplier) === supplierKey(supplier),
  );
  const text = f ? followUpMessage(f, lang) : "";
  return (
    <>
      <LanguageChoice lang={lang} choose={choose} />
      <MessageDraft
        key={text}
        label={"Message to " + supplier}
        text={text}
        lang={lang}
      />
    </>
  );
}

const when = (s: string) =>
  new Date(s).toLocaleString("en-GB", {
    timeZone: "Asia/Phnom_Penh",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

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
  const [suggesting, suggest] = useState("");
  const [asking, ask] = useState("");
  const frame = useRef<HTMLIFrameElement>(null);
  const lines = shortlist(r, history);
  if (!lines.length)
    return <p>The comparison starts once this request has a list of items.</p>;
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
  async function change(
    supplier: string,
    offer: NonNullable<Entry["offer"]>,
    what: string,
  ) {
    lock(true);
    try {
      await save({
        supplier,
        stage: "Offer",
        note: "Price for " + offer.item + ", " + what,
        offer,
      });
      suggest("");
      notify([supplier, offer.model, what].filter(Boolean).join(" · "));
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
        {complete} of {lines.length} items have complete prices from {target}{" "}
        suppliers.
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
              <th>Photo</th>
              <th>Supplier and type</th>
              <th>Price and proof</th>
              <th>Still open</th>
            </tr>
          </thead>
          {lines.map(({ item, rows, noPrice, ready }, n) => {
            const codes = new Map(
              buyerOptions(rows, n).map((x) => [
                x.supplier + modelKey(x.offer),
                x.code,
              ]),
            );
            return (
              <tbody key={n}>
                <tr>
                  <th colSpan={4} scope="rowgroup">
                    {r.research?.photos
                      ?.filter((p) => p.line === n + 1)
                      .slice(0, 1)
                      .map((p) => (
                        <div key={p.label} className="wanted">
                          <Picture src={p.data} label={p.label} />
                          <small>What the buyer asked for</small>
                        </div>
                      ))}
                    {item.name} · {item.quantity ?? "?"} {item.unit}{" "}
                    <em data-ok={ready >= target}>
                      {ready} of {target} suppliers
                    </em>
                    {item.job && <small>For: {item.job.goal.en}</small>}
                  </th>
                </tr>
                {rows.map((x) => {
                  const { supplier, offer: o, gaps, share } = x;
                  const id = supplier + modelKey(o);
                  return (
                    <tr key={id} data-out={o.out}>
                      <td>
                        {x.photo ? (
                          <Media file={x.photo} label={o.model ?? o.item} />
                        ) : (
                          <small className="blank">No photo yet</small>
                        )}
                      </td>
                      <td>
                        <b>{supplier}</b>
                        {o.model && <b className="model">{o.model}</b>}
                        {x.needs.map(({ name, why, found }) => (
                          <small key={name.en} title={why.en}>
                            {found ? (found.ok ? "✓ " : "✗ ") : "? "}
                            {name.en}: {found?.because.en ?? "not known yet"}
                          </small>
                        ))}
                        {readFacts(o.facts).map((f) => (
                          <small key={f.name}>
                            {f.name}: {f.value}
                          </small>
                        ))}
                        {o.differs && <p>{o.differs}</p>}
                        {o.pick && <small>We suggest this: {o.pick}</small>}
                        <small>
                          {share
                            ? "Buyer sees it as " + codes.get(id)
                            : o.out
                              ? "You left this out"
                              : "Hidden from the buyer"}
                        </small>
                      </td>
                      <td>
                        <b>{money(o.unitPrice, o.currency)}</b>{" "}
                        {rows.length > 1 &&
                          !o.out &&
                          o.currency === "USD" &&
                          o.unitPrice === lowest[n] && (
                            <em data-ok="true">Lowest</em>
                          )}
                        <small>
                          {o.quantity} {o.unit} ·{" "}
                          {money(o.unitPrice * o.quantity, o.currency)}
                        </small>
                        <small>
                          {[o.delivery, o.payment].filter(Boolean).join(" · ")}
                        </small>
                        <div className="proof">
                          {x.proof ? (
                            <>
                              <small>
                                {x.proof.said}
                                {!x.proof.file &&
                                  " No recording or screenshot saved."}
                              </small>
                              {x.proof.file && (
                                <Media
                                  file={x.proof.file}
                                  label={"Proof of " + (o.model ?? o.item)}
                                />
                              )}
                            </>
                          ) : (
                            <small>
                              {x.files.length
                                ? "What they last sent:"
                                : "No recording or screenshot saved"}
                            </small>
                          )}
                          {!x.proof &&
                            x.files.map((f, i) => (
                              <Media key={i} file={f} label={f.name} />
                            ))}
                        </div>
                        <details>
                          <summary>How we got this price</summary>
                          <ol>
                            {trail(r, history, x).map((t, i) => (
                              <li key={i}>
                                <small>{when(t.on)}</small>
                                {t.text}
                                {t.files.map((f, j) => (
                                  <Media key={j} file={f} label={f.name} />
                                ))}
                              </li>
                            ))}
                          </ol>
                        </details>
                      </td>
                      <td>
                        <small>
                          {gaps.map((g) => g.en).join(" · ") ||
                            "Nothing missing"}
                        </small>
                        <div className="line">
                          {o.unchecked && !o.out && (
                            <button
                              className="channel"
                              disabled={busy}
                              onClick={() =>
                                change(
                                  supplier,
                                  { ...o, unchecked: undefined },
                                  "checked against the original",
                                )
                              }
                            >
                              Price is right
                            </button>
                          )}
                          {!o.out && (!x.photo || gaps.some((g) => g.ask)) && (
                            <button
                              className="channel"
                              aria-expanded={asking === id}
                              onClick={() => ask(asking === id ? "" : id)}
                            >
                              Ask for the rest
                            </button>
                          )}
                          {rows.length > 1 && !o.out && !o.pick && (
                            <button
                              className="channel"
                              disabled={busy}
                              onClick={() =>
                                suggest(suggesting === id ? "" : id)
                              }
                            >
                              Suggest this one
                            </button>
                          )}
                          {(rows.length > 1 || o.out) && (
                            <button
                              className="channel"
                              disabled={busy}
                              onClick={() =>
                                change(
                                  supplier,
                                  { ...o, out: o.out ? undefined : true },
                                  o.out ? "put back" : "left out",
                                )
                              }
                            >
                              {o.out ? "Put back" : "Leave out"}
                            </button>
                          )}
                        </div>
                        {asking === id && (
                          <Rest
                            request={r}
                            history={history}
                            supplier={supplier}
                          />
                        )}
                        {suggesting === id && (
                          <form
                            className="line"
                            onSubmit={(e) => {
                              e.preventDefault();
                              const why = String(
                                new FormData(e.currentTarget).get("why"),
                              ).trim();
                              if (why)
                                change(
                                  supplier,
                                  { ...o, pick: why },
                                  "suggested",
                                );
                            }}
                          >
                            <input
                              name="why"
                              required
                              maxLength={160}
                              aria-label="Why you suggest it"
                              placeholder="Why, in a few words. The buyer sees this."
                            />
                            <button className="channel" disabled={busy}>
                              Save
                            </button>
                          </form>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {noPrice.map(({ supplier, note, photos, read }) => (
                  <tr key={supplier}>
                    <td>
                      {photos.map((f, i) => (
                        <Media
                          key={i}
                          file={f}
                          label={item.name + " from " + supplier}
                        />
                      ))}
                    </td>
                    <td>
                      <b>{supplier}</b>
                      {read?.map((m) => (
                        <small key={m.need}>
                          {m.ok ? "✓ " : "✗ "}
                          {m.need}: {m.because.en}
                        </small>
                      ))}
                      <p>{note}</p>
                      <small>Hidden from the buyer</small>
                    </td>
                    <td>
                      <b>Price not given yet</b>
                    </td>
                    <td>
                      <button
                        className="channel"
                        aria-expanded={asking === supplier + n}
                        onClick={() =>
                          ask(asking === supplier + n ? "" : supplier + n)
                        }
                      >
                        Ask for the price
                      </button>
                      {asking === supplier + n && (
                        <Rest
                          request={r}
                          history={history}
                          supplier={supplier}
                        />
                      )}
                    </td>
                  </tr>
                ))}
                {!rows.length && !noPrice.length && (
                  <tr>
                    <td colSpan={4}>No price yet</td>
                  </tr>
                )}
              </tbody>
            );
          })}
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
