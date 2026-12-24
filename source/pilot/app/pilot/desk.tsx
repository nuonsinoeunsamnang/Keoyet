"use client";
import { useEffect, useMemo, useState } from "react";
import {
  Inbox,
  LockKeyhole,
  Plus,
  Paperclip,
  RefreshCw,
  Search,
  CheckCircle2,
  ChevronDown,
} from "lucide-react";
import {
  current,
  matchesQuote,
  reviewed,
  buyerDraft,
  question,
  stages,
  type Entry,
  type Inquiry,
  type Update,
} from "@/lib/pilot";
import Catalog from "./catalog";
import ResearchPanel from "./research";
import { registrationBadge } from "@/lib/research";
import ShortlistPanel, { FileLinks } from "./shortlist";
import { shortlist, target } from "@/lib/shortlist";
import {
  buyerRecord,
  followUps,
  supplierMemory,
  type Known,
} from "@/lib/followup";
import type { Language } from "@/lib/outreach";
import {
  FollowUpPanel,
  LanguageChoice,
  MessageDraft,
  QuoteReady,
} from "./followup";
import { accepts, validateFiles } from "@/lib/request";
import { sample, examples } from "./sample";

type Data = { inbox: Inquiry[]; history: Update[]; voiceReady?: boolean };
const date = (s: string) =>
  new Date(s.includes("T") ? s : s.replace(" ", "T") + "Z").toLocaleString(
    "en-GB",
    {
      timeZone: "Asia/Phnom_Penh",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    },
  );
const usd = (v: string) =>
  v
    ? Number(v).toLocaleString("en-US", { style: "currency", currency: "USD" })
    : "Unconfirmed";
const blank: Entry = {
  supplier: "",
  stage: "Lead",
  note: "",
  total: "",
  verified: false,
  next: "",
};
const title = (r: Inquiry) =>
  r.description.trim() || r.files[0]?.name || r.reference;

export default function Desk({
  login,
  logout,
}: {
  login: string;
  logout: string;
}) {
  const [state, set] = useState("loading"),
    [data, put] = useState<Data>({ inbox: [], history: [] });
  const [selected, pick] = useState(""),
    [filter, search] = useState(""),
    [retry, refresh] = useState(0);
  const [directory, toggle] = useState(false);
  const [stale, warn] = useState(false);
  useEffect(() => {
    if (new URLSearchParams(location.search).get("demo") === "1") {
      put({ inbox: [sample], history: examples });
      set("demo");
      return;
    }
    let active = true,
      busy = false;
    async function sync() {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const res = await fetch("/api/pilot", { cache: "no-store" });
        if (!active) return;
        if (res.status === 401 || res.status === 403) {
          put({ inbox: [], history: [] });
          set(res.status === 401 ? "login" : "denied");
          return;
        }
        if (!res.ok) throw Error();
        const next: Data = await res.json();
        if (active) {
          pick((id) => id || next.inbox[0]?.reference || "");
          put(next);
          set("live");
          warn(false);
        }
      } catch {
        if (active) {
          warn(true);
          set((s) => (s === "live" ? s : "error"));
        }
      } finally {
        busy = false;
      }
    }
    sync();
    const timer = setInterval(sync, 15000);
    document.addEventListener("visibilitychange", sync);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [retry]);
  const known = useMemo(() => supplierMemory(data.inbox, data.history), [data]);
  const demo = state === "demo",
    inside = state === "live" || demo;
  const visible = data.inbox.filter((r) =>
    [
      r.reference,
      title(r),
      ...(r.research?.items.flatMap((i) => [
        i.khmer?.name,
        ...(i.categories ?? []),
      ]) ?? []),
      r.name,
      r.organization,
      r.contact,
      ...r.files.map((f) => f.name),
      ...(r.research?.items.map((i) =>
        [i.name, i.specs, ...i.terms].join(" "),
      ) ?? []),
      ...(r.research?.leads.map((l) => l.supplier) ?? []),
    ]
      .join(" ")
      .toLowerCase()
      .includes(filter.trim().toLowerCase()),
  );
  const row = visible.find((r) => r.reference === selected) || visible[0];
  const records = data.history.filter((h) => h.reference === row?.reference);
  const update = (item: Update) => {
    put((d) => ({
      ...d,
      history: [item, ...d.history.filter((h) => h.id !== item.id)],
    }));
    if (!demo) refresh((r) => r + 1);
  };
  return (
    <div className="kyops">
      <header>
        <div>
          <img src="/favicon.svg" width="32" height="32" alt="" />
          Keoyet <span>Supplier desk</span>
        </div>
        {demo ? (
          <a href="/pilot">Open private inbox</a>
        ) : state === "live" || state === "denied" ? (
          <a href={logout} target="_top">
            Sign out
          </a>
        ) : (
          <LockKeyhole />
        )}
      </header>
      {!inside ? (
        <main className="gate">
          <div className="stamp">
            <Inbox />
          </div>
          <h1>Request inbox</h1>
          {state === "loading" ? (
            <p>Checking access…</p>
          ) : state === "denied" ? (
            <p>
              This inbox is private. Sign out and use the email address that
              owns Keoyet.
            </p>
          ) : state === "error" ? (
            <>
              <p>Couldn’t load requests.</p>
              <button className="action" onClick={() => refresh((r) => r + 1)}>
                Retry
              </button>
            </>
          ) : (
            <>
              <p>
                Sign in with the email address that owns Keoyet to review
                requests and supplier replies.
              </p>
              <a className="action" href={login} target="_top">
                Sign in
              </a>
            </>
          )}
          <a href="/pilot?demo=1">Try the 40-dispenser example</a>
        </main>
      ) : (
        <main className="frame">
          <div className="toolbar">
            <h1>{directory ? "Supplier catalog" : "Request inbox"}</h1>
            <button className="action" onClick={() => toggle(!directory)}>
              {directory ? "Request inbox" : "Supplier catalog"}
            </button>
            {demo ? (
              <strong>Practice only · Changes reset on reload</strong>
            ) : (
              <button onClick={() => refresh((r) => r + 1)}>
                <RefreshCw />
                {stale ? "Refresh failed · Retry" : "Refresh"}
              </button>
            )}
          </div>
          {directory && (
            <Catalog
              {...data}
              known={known}
              demo={demo}
              open={(ref) => {
                search("");
                pick(ref);
                toggle(false);
              }}
            />
          )}
          <div className="panels" hidden={directory}>
            <aside>
              <label className="find">
                <Search />
                <input
                  aria-label="Search requests"
                  placeholder="Search requests"
                  value={filter}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
              <div className="list">
                {visible.map((r) => (
                  <button
                    key={r.reference}
                    aria-pressed={r === row}
                    onClick={() => pick(r.reference)}
                  >
                    <small>
                      {r.reference} · {date(r.receivedAt)}
                    </small>
                    <b>{r.organization || r.name}</b>
                    <span>
                      {r.research?.items.map((i) => i.name).join(" · ") ||
                        title(r)}
                    </span>
                    <small>
                      {r.delivery || "Location pending"}
                      {r.neededBy && " · Due " + r.neededBy}
                    </small>
                    <em>
                      {/test only/i.test(r.description)
                        ? "Test"
                        : reviewed(r, data.history).length
                          ? "Quotes ready"
                          : data.history.some(
                                (h) => h.reference === r.reference,
                              )
                            ? "In progress"
                            : r.queued
                              ? "Research queued"
                              : r.research
                                ? "Researched"
                                : "New"}
                    </em>
                  </button>
                ))}
              </div>
              {!visible.length && (
                <p>{filter ? "No matching requests" : "No requests yet"}</p>
              )}
            </aside>
            {row ? (
              <Case
                key={row.reference}
                r={row}
                items={records}
                everything={data.history}
                known={known}
                voiceReady={!!data.voiceReady}
                demo={demo}
                update={update}
              />
            ) : (
              <section>
                <h2>
                  {filter
                    ? "Try a different search"
                    : "Waiting for your first request"}
                </h2>
                <p>New requests from keoyet.com will appear here.</p>
              </section>
            )}
          </div>
        </main>
      )}
    </div>
  );
}

function Case({
  r,
  items,
  everything,
  known,
  voiceReady,
  demo,
  update,
}: {
  r: Inquiry;
  items: Update[];
  everything: Update[];
  known: Map<string, Known>;
  voiceReady: boolean;
  demo: boolean;
  update: (item: Update) => void;
}) {
  const [draft, edit] = useState<Entry | null>(null),
    [busy, lock] = useState(false),
    [message, notify] = useState("");
  const offers = current(items),
    ready = reviewed(r, items);
  const [view, show] = useState("Items");
  const preview = buyerDraft(r, items);
  const [lang, choose] = useState<Language>(r.locale === "km" ? "km" : "en");
  const record = buyerRecord(r, everything, lang);
  const due = followUps(r, everything).filter(
    (f) => f.state === "Follow up now" || f.state === "Your turn",
  ).length;
  const sentTo = (supplier: string, sent: NonNullable<Entry["sent"]>) =>
    persist({
      ...blank,
      supplier,
      stage: "Outreach",
      sent,
      note:
        sent.channel +
        " inquiry sent in " +
        (sent.language === "km" ? "Khmer" : "English") +
        " · Confirmed by operator.",
    });
  const tabs = [
    ["Items", r.research?.items.length],
    ["Suppliers", r.research?.leads.length],
    ["Replies", offers.length],
    ["Follow-up", due],
    [
      "Shortlist",
      shortlist(r, everything).filter((i) => i.ready >= target).length,
    ],
    ["Buyer email", ready.length],
  ] as const;
  const [sourceQuote, linkQuote] = useState<Update>();
  function start(e: Entry, source?: Update) {
    linkQuote(source);
    notify("");
    show("Replies");
    edit({ ...e, files: undefined, note: "", verified: false, terms: "" });
  }
  async function persist(entry: Entry, files: File[] = []) {
    const item = { id: crypto.randomUUID(), reference: r.reference, entry };
    if (demo)
      update({
        ...item,
        entry: files.length
          ? {
              ...entry,
              files: files.map((f) => ({
                name: f.name,
                bytes: f.size,
                path: "",
              })),
            }
          : entry,
        created: new Date().toISOString(),
      });
    else {
      const form = new FormData();
      form.set("update", JSON.stringify(item));
      for (const f of files) form.append("file", f);
      const res = await fetch("/api/pilot", {
        method: "POST",
        // The browser sets the multipart boundary itself.
        headers: files.length ? {} : { "Content-Type": "application/json" },
        body: files.length ? form : JSON.stringify(item),
      });
      if (!res.ok) throw Error();
      update(await res.json());
    }
  }
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || busy) return;
    lock(true);
    notify("");
    try {
      const fields = new FormData(event.currentTarget);
      const field = (name: string) => String(fields.get(name) ?? "").trim();
      const price: Entry["price"] =
        draft.stage === "Price record"
          ? {
              kind: field("kind") as "Quoted" | "Paid" | "Advertised",
              item: field("item"),
              specs: field("specs"),
              currency: field("currency") as "USD" | "KHR",
              unitPrice: Number(field("unitPrice")),
              unit: field("unit"),
              date: field("day"),
              quantity: Number(field("qty")),
              terms: field("conditions"),
              market: field("market"),
              confirmed: fields.has("confirmed") ? true : undefined,
            }
          : undefined;
      if (
        !draft.supplier.trim() ||
        !draft.note.trim() ||
        (price && (!price.item || !price.unit || !price.terms))
      ) {
        notify("Add a supplier, source and price details.");
        return;
      }
      if (price?.confirmed && (!price.market || !price.specs)) {
        notify("Add specifications and delivery area to compare this price.");
        return;
      }
      const files = fields
        .getAll("file")
        .filter((f): f is File => f instanceof File && f.size > 0);
      if (validateFiles(files)) {
        notify("Attach up to 3 PDF, Office or photo files, 10 MB in total.");
        return;
      }
      const record = {
        ...draft,
        price,
        total: price ? "" : draft.total,
        supplier: draft.supplier.trim(),
        note: draft.note.trim(),
      };
      if (sourceQuote && price && matchesQuote(sourceQuote.entry, record))
        price.quoteId = sourceQuote.id;
      await persist(record, files);
      edit(null);
      notify(
        price
          ? sourceQuote && !price.quoteId
            ? "Saved separately. The supplier, item, terms or date differ from the quote."
            : "Saved to the supplier catalog."
          : demo
            ? "Practice update added."
            : "Update saved.",
      );
    } catch {
      notify(
        "Save could not be confirmed. Check the timeline before retrying.",
      );
    } finally {
      lock(false);
    }
  }
  return (
    <section>
      <small>
        {r.reference} · {date(r.receivedAt)} Phnom Penh time
      </small>
      <h2>{r.organization || r.name}</h2>
      <p>
        {r.organization && r.name + " · "}
        {r.contact}
      </p>
      <p>
        {r.delivery || "Location pending"}
        {r.neededBy && " · Due " + r.neededBy}
      </p>
      <nav aria-label="Request sections">
        {tabs.map(([label, n]) => (
          <button
            key={label}
            aria-pressed={view === label}
            onClick={() => show(label)}
          >
            {label}
            {n ? " · " + n : ""}
          </button>
        ))}
      </nav>
      <div hidden={view !== "Items"}>
        <details open={!r.research?.items.length}>
          <summary>Original request · {r.files.length} files</summary>
          <div className="brief">
            {r.description || "See the attached specifications."}
          </div>
          {r.files.map(
            (f) =>
              /^\/api\/attachment\/[a-f0-9]{64}$/.test(f.path) && (
                <a
                  key={f.path}
                  className="file"
                  href={f.path}
                  download
                  referrerPolicy="no-referrer"
                >
                  <Paperclip />
                  {f.name}
                </a>
              ),
          )}
        </details>
      </div>
      {view === "Items" && (
        <QuoteReady
          request={r}
          history={items}
          save={(brief) =>
            persist({
              ...blank,
              supplier: "Buyer",
              stage: "Brief",
              brief,
              note: "Quote details updated.",
            })
          }
        />
      )}
      {view === "Follow-up" && (
        <FollowUpPanel
          request={r}
          history={everything}
          demo={demo}
          onSent={sentTo}
        />
      )}
      <div hidden={view !== "Items" && view !== "Suppliers"}>
        <ResearchPanel
          view={view}
          request={r}
          onLog={(supplier, price) =>
            start({
              ...blank,
              supplier,
              stage: price ? "Price record" : "Needs details",
            })
          }
          history={items}
          voiceReady={voiceReady}
          onContact={(supplier, contact, note) =>
            persist({ ...blank, stage: "Contact", supplier, contact, note })
          }
          everything={everything}
          known={known}
          onRegistration={(supplier, registration, note) =>
            persist({
              ...blank,
              stage: "Registration",
              supplier,
              registration,
              note,
            })
          }
          onSent={sentTo}
          editing={!!draft}
        />
      </div>
      {view === "Shortlist" && (
        <ShortlistPanel
          request={r}
          history={everything}
          save={(entry, files) => persist({ ...blank, ...entry }, files)}
        />
      )}
      <div hidden={view !== "Buyer email"} className="buyer">
        <h3>Quote comparison</h3>
        {record && (
          <>
            <p>Written offers from registered suppliers, item by item.</p>
            <LanguageChoice lang={lang} choose={choose} />
            <MessageDraft
              key={record}
              label="Buyer record draft"
              text={record}
              lang={lang}
            />
          </>
        )}
        {!preview ? (
          !record && (
            <p>
              Save a written offer in Shortlist, or a verified full-order quote
              in Replies, to prepare an email. After item changes, check the
              quotes again.
            </p>
          )
        ) : (
          <>
            <p>
              Full-order quotes: {ready.length} of {offers.length} suppliers
              included. Check delivery, taxes, warranty and payment terms before
              sharing.
            </p>
            <MessageDraft
              key={preview}
              label="Buyer email draft"
              text={preview}
            />
          </>
        )}
      </div>
      <div hidden={view !== "Replies"}>
        <div className="bar">
          <h3>
            Supplier log <span>{offers.length}</span>
          </h3>
          {!draft && (
            <div className="line">
              <button
                onClick={() => start({ ...blank, stage: "Price record" })}
              >
                Record price
              </button>
              <button className="action" onClick={() => start(blank)}>
                <Plus />
                Add supplier
              </button>
            </div>
          )}
        </div>
        {draft && (
          <form onSubmit={save}>
            <div className="pair">
              <label>
                Supplier
                <input
                  required
                  maxLength={120}
                  value={draft.supplier}
                  onChange={(e) => edit({ ...draft, supplier: e.target.value })}
                />
              </label>
              <label>
                Status
                <div className="select">
                  <select
                    value={draft.stage}
                    onChange={(e) =>
                      edit({
                        ...draft,
                        stage: e.target.value as Entry["stage"],
                        verified: false,
                      })
                    }
                  >
                    {stages.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                  <ChevronDown />
                </div>
              </label>
            </div>
            <label>
              {draft.stage === "Price record"
                ? "Evidence · Message, quotation or receipt reference"
                : "Source or supplier reply"}
              <textarea
                required
                rows={3}
                maxLength={3000}
                value={draft.note}
                onChange={(e) => edit({ ...draft, note: e.target.value })}
              />
            </label>
            {draft.stage === "Price record" ? (
              <PriceFields request={r} original={draft.price} />
            ) : (
              <label>
                Full order total in USD
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max="9999999999.99"
                  required={draft.stage === "For review"}
                  placeholder="Leave blank if unknown"
                  value={draft.total}
                  onChange={(e) => edit({ ...draft, total: e.target.value })}
                />
              </label>
            )}
            {draft.stage === "For review" && (
              <label>
                Terms for the buyer
                <textarea
                  required
                  maxLength={500}
                  value={draft.terms || ""}
                  placeholder="Delivery, VAT, warranty, payment and quote validity"
                  onChange={(e) => edit({ ...draft, terms: e.target.value })}
                />
              </label>
            )}
            {draft.stage === "For review" && (
              <label className="check">
                <input
                  type="checkbox"
                  required
                  checked={draft.verified}
                  onChange={(e) =>
                    edit({ ...draft, verified: e.target.checked })
                  }
                />
                I checked written evidence for specs, full stock, warranty,
                delivery, taxes and payment terms.
              </label>
            )}
            <label>
              Original reply, quotation or photo
              <input type="file" name="file" multiple accept={accepts} />
            </label>
            {draft.stage !== "Price record" && (
              <label>
                Next step or draft question
                <textarea
                  rows={2}
                  maxLength={800}
                  value={draft.next}
                  placeholder={question({ ...draft, next: "" })}
                  onChange={(e) => edit({ ...draft, next: e.target.value })}
                />
              </label>
            )}
            <div className="buttons">
              <button className="action" disabled={busy}>
                {busy ? "Saving…" : "Save update"}
              </button>
              <button type="button" disabled={busy} onClick={() => edit(null)}>
                Cancel
              </button>
            </div>
          </form>
        )}
        <div role="status">{message}</div>
        {!offers.length ? (
          <p>Log a supplier reply to start tracking the first conversation.</p>
        ) : (
          <>
            <p>
              {ready.length} of {offers.length} ready for review. Follow-ups
              stay here until you send them yourself.
            </p>
            {offers.map(({ entry: e, id }) => (
              <article key={id}>
                <div className="line">
                  <b>{e.supplier}</b>
                  <em data-state={e.stage}>
                    {e.stage === "For review" && <CheckCircle2 />}
                    {e.stage}
                  </em>
                  <b>{usd(e.total)}</b>
                </div>
                <div className="brief">{e.note}</div>
                <FileLinks files={e.files} />
                <p>
                  <strong>Next</strong> · {question(e)}
                </p>
                {!draft && (
                  <div className="line">
                    <button onClick={() => start(e)}>Log update</button>
                    <button
                      onClick={() =>
                        start({
                          ...blank,
                          supplier: e.supplier,
                          stage: "Price record",
                        })
                      }
                    >
                      Record price
                    </button>
                  </div>
                )}
              </article>
            ))}
          </>
        )}
        {items.length > 0 && (
          <details open={!offers.length}>
            <summary>Activity history ({items.length})</summary>
            {items.map((event) => {
              const { entry: e, id, created } = event;
              const original =
                e.price?.quoteId &&
                items.find((item) => item.id === e.price?.quoteId)?.entry.price;
              return (
                <div className="log" key={id}>
                  <small>
                    {date(created)} · {e.supplier} · {e.stage} ·{" "}
                    {e.price
                      ? [
                          e.price.kind,
                          e.price.currency,
                          e.price.unitPrice,
                          e.price.item,
                        ].join(" · ")
                      : e.registration
                        ? registrationBadge[e.registration.status]
                        : usd(e.total)}
                  </small>
                  <div>{e.note}</div>
                  <FileLinks files={e.files} />
                  {e.contact && (
                    <small>
                      {[e.contact.email, e.contact.telegram]
                        .filter(Boolean)
                        .join(" · ") || "Contact cleared"}
                    </small>
                  )}
                  {original && e.price && (
                    <small>
                      Original quote · {original.date} · {original.currency}{" "}
                      {original.unitPrice} each · Paid {e.price.unitPrice} each
                    </small>
                  )}
                  {e.next && <p>{e.next}</p>}
                  {e.price?.kind === "Quoted" && !draft && (
                    <button
                      onClick={() =>
                        start(
                          {
                            ...blank,
                            supplier: e.supplier,
                            stage: "Price record",
                            price: e.price,
                          },
                          event,
                        )
                      }
                    >
                      Record payment for this quote
                    </button>
                  )}
                </div>
              );
            })}
          </details>
        )}
      </div>
    </section>
  );
}

function PriceFields({
  request,
  original,
}: {
  request: Inquiry;
  original?: Entry["price"];
}) {
  const [kind, setKind] = useState(original ? "Paid" : "Quoted");
  const [compare, enable] = useState(false);
  const items = request.research?.items ?? [];
  const [index, select] = useState(original ? -2 : items.length === 1 ? 0 : -1);
  const line =
    index === -2 && original
      ? { ...original, name: original.item }
      : items[index];
  const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  return (
    <>
      <p>
        Private history only. Add the listing, quote or receipt reference above.
        This record will not change the buyer email.
        {original &&
          " The payment links to the original quote when the supplier, product, quantity, currency and terms match."}
      </p>
      <div className="pair">
        <label>
          Price type
          <select
            name="kind"
            value={kind}
            onChange={(e) => {
              setKind(e.target.value);
              enable(false);
            }}
          >
            <option>Quoted</option>
            <option>Paid</option>
            <option>Advertised</option>
          </select>
        </label>
        <label>
          Price date
          <input
            required
            type="date"
            name="day"
            max={today}
            defaultValue={today}
          />
        </label>
      </div>
      {items.length > 0 && (
        <label>
          Use request details
          <select
            value={index}
            onChange={(e) => select(Number(e.target.value))}
          >
            {original && <option value={-2}>Use original quote</option>}
            <option value={-1}>Enter another item</option>
            {items.map((i, n) => (
              <option key={n} value={n}>
                {i.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="pair" key={index}>
        <label>
          Product or model
          <input
            required
            name="item"
            maxLength={180}
            defaultValue={line?.name}
          />
        </label>
        <label>
          Specifications
          <input
            name="specs"
            required={compare}
            maxLength={1400}
            defaultValue={line?.specs}
          />
        </label>
        <label>
          Quantity at this price
          <input
            required
            name="qty"
            type="number"
            step="any"
            min="0.000001"
            defaultValue={line?.quantity ?? ""}
          />
        </label>
        <label>
          Unit
          <input
            required
            name="unit"
            maxLength={50}
            defaultValue={line?.unit}
          />
        </label>
      </div>
      <div className="pair">
        <label>
          {kind === "Paid" ? "Actual unit price paid" : "Unit price"}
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
          <select name="currency" defaultValue={original?.currency}>
            <option>USD</option>
            <option>KHR</option>
          </select>
        </label>
      </div>
      <label>
        Delivery city or province
        <input
          name="market"
          maxLength={120}
          required={compare}
          defaultValue={original?.market}
          placeholder="e.g. Siem Reap"
        />
      </label>
      <label>
        Terms
        <textarea
          required
          name="conditions"
          defaultValue={original?.terms}
          maxLength={500}
          placeholder="VAT, delivery, payment, warranty or unknown"
        />
      </label>
      {kind !== "Advertised" && (
        <>
          <label className="check">
            <input
              type="checkbox"
              name="confirmed"
              checked={compare}
              onChange={(e) => enable(e.target.checked)}
            />
            {kind === "Paid"
              ? "I checked proof of full payment and the actual unit cost including tax and delivery."
              : "I checked a written quote for this exact item and quantity including tax and delivery."}
          </label>
          <small>
            Only checked prices enter comparisons. Use consistent terms, e.g.
            “Pay on delivery, 12-month warranty”. Leave unchecked for partial or
            uncertain prices.
          </small>
        </>
      )}
    </>
  );
}
