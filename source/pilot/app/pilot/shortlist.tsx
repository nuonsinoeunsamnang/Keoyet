"use client";
import { useRef, useState } from "react";
import { Paperclip } from "lucide-react";
import {
  paperKinds,
  paperStatuses,
  supplierKey,
  type Entry,
  type Inquiry,
  type Update,
} from "@/lib/pilot";
import type { StoredFile } from "@/lib/files";
import { accepts, validateFiles } from "@/lib/request";
import {
  buyerDocument,
  hasEvidence,
  money,
  paperHistory,
  papers,
  paperStatus,
  shortlist,
  target,
  today,
} from "@/lib/shortlist";

type Draft = Pick<Entry, "supplier" | "stage" | "note"> & Partial<Entry>;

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

export default function ShortlistPanel({
  request: r,
  history: everything,
  save,
}: {
  request: Inquiry;
  // Every request, so a returning supplier can reuse saved papers.
  history: Update[];
  save: (entry: Draft, files?: File[]) => Promise<void>;
}) {
  const [form, open] = useState<{
    kind: "Paper" | "Offer";
    supplier: string;
  }>();
  const [lang, choose] = useState<"en" | "km">(r.locale === "km" ? "km" : "en");
  const [busy, lock] = useState(false);
  const [message, notify] = useState("");
  const frame = useRef<HTMLIFrameElement>(null);
  const history = everything.filter((h) => h.reference === r.reference);
  const lines = shortlist(r, everything);
  const complete = lines.filter((l) => l.ready >= target).length;
  // Leads plus anyone the operator logged by hand, once each.
  const suppliers = [
    ...new Map(
      [
        ...(r.research?.leads.map((l) => l.supplier) ?? []),
        ...history
          .filter((h) => !["Shared", "Brief"].includes(h.entry.stage))
          .map((h) => h.entry.supplier),
      ]
        .reverse()
        .map((name) => [supplierKey(name), name]),
    ).values(),
  ].reverse();

  async function run(entry: Draft, files: File[], done: string) {
    lock(true);
    notify("");
    try {
      await save(entry, files);
      open(undefined);
      notify(done);
    } catch {
      notify("Save could not be confirmed. Check the history before retrying.");
    } finally {
      lock(false);
    }
  }
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form || busy) return;
    const fields = new FormData(event.currentTarget);
    const text = (name: string) => String(fields.get(name) ?? "").trim();
    const files = fields
      .getAll("file")
      .filter((f): f is File => f instanceof File && f.size > 0);
    if (validateFiles(files)) {
      notify("Attach up to 3 PDF, Office or photo files, 10 MB in total.");
      return;
    }
    if (form.kind === "Paper") {
      const status = text("status") as (typeof paperStatuses)[number];
      const kind = text("kind") as (typeof paperKinds)[number];
      const entry: Draft = {
        supplier: form.supplier,
        stage: "Paper",
        note: text("note") || kind + " · " + status,
        paper: {
          kind,
          status,
          year: text("year") ? Number(text("year")) : undefined,
          ...(status === "Checked"
            ? { checkedOn: text("checkedOn"), method: text("method") }
            : {}),
        },
      };
      if (!files.length && !hasEvidence(history, entry as Entry)) {
        notify("Attach the certificate file or photo.");
        return;
      }
      run(entry, files, "Paper saved.");
      return;
    }
    const line = Number(text("line"));
    const item = r.research!.items[line - 1];
    run(
      {
        supplier: form.supplier,
        stage: "Offer",
        note: text("note") || "Offer for " + item.name,
        offer: {
          line,
          item: item.name,
          unit: item.unit,
          quantity: Number(text("quantity")),
          unitPrice: Number(text("unitPrice")),
          currency: text("currency") as "USD" | "KHR",
          vat: text("vat") as NonNullable<Entry["offer"]>["vat"],
          delivery: text("delivery"),
          payment: text("payment"),
          validUntil: text("validUntil") || undefined,
          written: fields.has("written"),
        },
      },
      files,
      "Offer saved.",
    );
  }

  if (!lines.length)
    return <p>The shortlist starts once this request has a list of items.</p>;
  return (
    <div className="shortlist">
      <div className="bar">
        <h3>
          {complete} of {lines.length} items have {target} complete suppliers
        </h3>
      </div>
      {r.queued ? (
        <p>
          The item list is being researched again. Offers return after that.
        </p>
      ) : (
        lines.map(({ item, rows, ready }, n) => (
          <article key={n}>
            <div className="line">
              <b>{item.name}</b>
              <em data-ok={ready >= target}>
                {ready} of {target} ready
              </em>
            </div>
            {rows.map((row) => (
              <div className="row" key={row.supplier}>
                <div className="line">
                  <span>{row.supplier}</span>
                  <b>
                    {money(row.offer.unitPrice, row.offer.currency)} /{" "}
                    {row.offer.unit}
                  </b>
                </div>
                <small>
                  {row.ready
                    ? "Complete"
                    : row.gaps.map((g) => g.en).join(" · ")}
                  {!row.share && " · Hidden from the buyer"}
                </small>
              </div>
            ))}
            {!rows.length && <small>No offers yet.</small>}
          </article>
        ))
      )}
      <div className="bar">
        <h3>Suppliers</h3>
      </div>
      {!form && <div role="status">{message}</div>}
      {!suppliers.length && <p>Add a supplier in Replies first.</p>}
      {suppliers.map((supplier) => {
        const held = papers(
          paperHistory(r.reference, everything, supplier),
          supplier,
        );
        // Papers saved for the same name in another request, not yet counted.
        const reusable = papers(everything, supplier).filter(
          (p) =>
            p.files.length &&
            !held.find((h) => h.kind === p.kind)?.files.length,
        );
        return (
          <article key={supplier}>
            <b>{supplier}</b>
            <div className="line" style={{ margin: "10px 0" }}>
              {held.map(({ kind, paper }) => {
                // A sample invoice is useful but never required.
                if (kind === "Sample invoice" && !paper) return null;
                const state = paperStatus(kind, paper, today());
                return (
                  <em key={kind} data-ok={state.ok}>
                    {state.label.en}
                  </em>
                );
              })}
            </div>
            {held.map(({ kind, files }) => (
              <FileLinks key={kind} files={files} label={kind + " · "} />
            ))}
            {reusable.length > 0 && (
              <p>
                Papers saved from an earlier request:{" "}
                {reusable.map((p) => p.kind).join(", ")}.{" "}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    run(
                      {
                        supplier,
                        stage: "Reuse",
                        note: "Same business, and it agrees to reuse its papers.",
                      },
                      [],
                      "Saved papers now count here.",
                    )
                  }
                >
                  Same business and it agrees · Use them
                </button>
              </p>
            )}
            {form?.supplier === supplier ? (
              <form onSubmit={submit} key={form.kind}>
                {form.kind === "Paper" ? (
                  <PaperFields />
                ) : (
                  <OfferFields request={r} />
                )}
                <label>
                  File or photo
                  <input type="file" name="file" multiple accept={accepts} />
                </label>
                <label>
                  Private note
                  <input name="note" maxLength={3000} />
                </label>
                <div role="status">{message}</div>
                <div className="buttons">
                  <button className="action" disabled={busy}>
                    {busy ? "Saving…" : "Save"}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => open(undefined)}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <div className="line">
                {(["Paper", "Offer"] as const).map((kind) => (
                  <button
                    key={kind}
                    className="channel"
                    disabled={busy || (kind === "Offer" && !!r.queued)}
                    onClick={() => {
                      notify("");
                      open({ kind, supplier });
                    }}
                  >
                    Add {kind.toLowerCase()}
                  </button>
                ))}
              </div>
            )}
          </article>
        );
      })}
      <div className="bar">
        <h3>Buyer document</h3>
        <div className="line">
          <div className="choose-lang" role="group" aria-label="Language">
            {(["en", "km"] as const).map((code) => (
              <button
                key={code}
                lang={code}
                aria-pressed={lang === code}
                onClick={() => choose(code)}
              >
                {code === "km" ? "ខ្មែរ" : "English"}
              </button>
            ))}
          </div>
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
        srcDoc={buyerDocument(r, everything, lang)}
      />
      <div className="line" style={{ marginTop: 12 }}>
        <button
          className="channel"
          disabled={busy}
          onClick={() =>
            run(
              {
                supplier: "Buyer",
                stage: "Shared",
                note:
                  "Shortlist sent to the buyer · " +
                  complete +
                  " of " +
                  lines.length +
                  " items complete",
              },
              [],
              "Logged as sent.",
            )
          }
        >
          I sent it · Log
        </button>
        <small>Nothing is sent automatically.</small>
      </div>
    </div>
  );
}

function PaperFields() {
  const [kind, setKind] = useState<string>("Registration");
  const [status, setStatus] = useState<string>("Received");
  const held = status === "Received" || status === "Checked";
  return (
    <>
      <div className="pair">
        <label>
          Paper
          <select
            name="kind"
            value={kind}
            onChange={(e) => setKind(e.target.value)}
          >
            {paperKinds.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select
            name="status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            {paperStatuses.map((s) => (
              <option key={s} value={s}>
                {s === "None" ? "Supplier has none" : s}
              </option>
            ))}
          </select>
        </label>
      </div>
      {kind === "Patent tax" && held && (
        <label>
          Certificate year
          <input
            required
            name="year"
            type="number"
            min={2020}
            max={2100}
            defaultValue={today().slice(0, 4)}
          />
        </label>
      )}
      {status === "Checked" && (
        <div className="pair">
          <label>
            Checked on
            <input
              required
              name="checkedOn"
              type="date"
              max={today()}
              defaultValue={today()}
            />
          </label>
          <label>
            How it was checked (the buyer sees this)
            <input
              required
              name="method"
              maxLength={120}
              placeholder="e.g. GDT Check & Track app"
            />
          </label>
        </div>
      )}
    </>
  );
}

function OfferFields({ request: r }: { request: Inquiry }) {
  const items = r.research!.items;
  const [line, setLine] = useState(1);
  return (
    <>
      <label>
        Item
        <select
          name="line"
          value={line}
          onChange={(e) => setLine(Number(e.target.value))}
        >
          {items.map((i, n) => (
            <option key={n} value={n + 1}>
              {n + 1}. {i.name}
            </option>
          ))}
        </select>
      </label>
      <div className="pair">
        <label>
          Quantity available ({items[line - 1].unit})
          <input
            key={line}
            required
            name="quantity"
            type="number"
            step="any"
            min="0.000001"
            defaultValue={items[line - 1].quantity ?? ""}
          />
        </label>
        <label>
          Unit price
          <input
            required
            name="unitPrice"
            type="number"
            step="any"
            min="0.000001"
          />
        </label>
        <label>
          Currency
          <select name="currency">
            <option>USD</option>
            <option>KHR</option>
          </select>
        </label>
        <label>
          VAT
          <select name="vat" defaultValue="Unknown">
            <option>Unknown</option>
            <option>Included</option>
            <option>Not included</option>
            <option>Not charged</option>
          </select>
        </label>
        <label>
          Delivery
          <input
            name="delivery"
            maxLength={240}
            placeholder="Time, place and cost"
          />
        </label>
        <label>
          Payment terms
          <input
            name="payment"
            maxLength={240}
            placeholder="e.g. 30 days after delivery"
          />
        </label>
        <label>
          Valid until
          <input name="validUntil" type="date" />
        </label>
      </div>
      <label className="check">
        <input type="checkbox" name="written" />I have this offer in writing.
      </label>
    </>
  );
}
