"use client";
import { useEffect, useMemo, useState } from "react";
import { Inbox, LockKeyhole, Paperclip } from "lucide-react";
import type { KnownSupplier } from "@/lib/book";
import type { Inquiry, Update } from "@/lib/pilot";
import {
  deskSuppliers,
  isOff,
  readiness,
  supplierMemory,
  type Known,
} from "@/lib/followup";
import { latestAnswer } from "@/lib/buyer";
import { shortlist, target } from "@/lib/shortlist";
import Catalog from "./catalog";
import { QuoteReady } from "./followup";
import ItemsPanel from "./research";
import { sample, examples } from "./sample";
import SharePage from "./share";
import BuyerPanel from "./shortlist";
import SuppliersPanel, { type Save } from "./suppliers";

type Data = {
  inbox: Inquiry[];
  history: Update[];
  book?: KnownSupplier[];
  voiceReady?: boolean;
};
// A save can return several records from one reply.
type Saved = Update & { also?: Update[] };
const date = (s: string) =>
  new Date(s.includes("T") ? s : s.replace(" ", "T") + "Z").toLocaleString(
    "en-GB",
    { timeZone: "Asia/Phnom_Penh", day: "numeric", month: "short" },
  );
const isTest = (r: Inquiry) => /test only/i.test(r.description);
const blank = { total: "", verified: false, next: "" };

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
          pick(
            (id) =>
              id ||
              (next.inbox.find((r) => !isTest(r)) ?? next.inbox[0])
                ?.reference ||
              "",
          );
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
  const known = useMemo(
    () => supplierMemory(data.inbox, data.history, Date.now(), data.book),
    [data],
  );
  const demo = state === "demo",
    inside = state === "live" || demo;
  const row = data.inbox.find((r) => r.reference === selected) ?? data.inbox[0];
  const update = (added: Update[]) => {
    put((d) => ({
      ...d,
      history: [
        ...added,
        ...d.history.filter((h) => !added.some((a) => a.id === h.id)),
      ],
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
            {directory ? (
              <h1>All suppliers</h1>
            ) : (
              row && (
                <select
                  aria-label="Request"
                  value={row.reference}
                  onChange={(e) => pick(e.target.value)}
                >
                  {[false, true].map((test) => {
                    const some = data.inbox.filter((r) => isTest(r) === test);
                    return (
                      some.length > 0 && (
                        <optgroup
                          key={String(test)}
                          label={test ? "Tests" : "Requests"}
                        >
                          {some.map((r) => (
                            <option key={r.reference} value={r.reference}>
                              {r.organization || r.name} · {date(r.receivedAt)}
                              {!r.research && " · New"}
                            </option>
                          ))}
                        </optgroup>
                      )
                    );
                  })}
                </select>
              )
            )}
            <button onClick={() => toggle(!directory)}>
              {directory ? "Back to request" : "All suppliers"}
            </button>
            {demo ? (
              <small>Practice only · Changes reset on reload</small>
            ) : (
              stale && (
                <button onClick={() => refresh((r) => r + 1)}>
                  Not up to date · Retry
                </button>
              )
            )}
          </div>
          {directory && (
            <Catalog
              {...data}
              known={known}
              demo={demo}
              open={(ref) => {
                pick(ref);
                toggle(false);
              }}
            />
          )}
          <div hidden={directory}>
            {row ? (
              <Case
                key={row.reference}
                r={row}
                history={data.history}
                known={known}
                voiceReady={!!data.voiceReady}
                demo={demo}
                update={update}
              />
            ) : (
              <section>
                <h2>Waiting for your first request</h2>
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
  history,
  known,
  voiceReady,
  demo,
  update,
}: {
  r: Inquiry;
  // Every request, so earlier suppliers and their papers come back.
  history: Update[];
  known: Map<string, Known>;
  voiceReady: boolean;
  demo: boolean;
  update: (added: Update[]) => void;
}) {
  const mine = history.filter((h) => h.reference === r.reference);
  const { gaps } = readiness(r, mine);
  const suppliers = deskSuppliers(r, history, known);
  const lines = shortlist(r, history);
  const waiting = suppliers.filter((s) =>
    ["Your turn", "Follow up now"].includes(s.state),
  ).length;
  const [view, show] = useState(suppliers.length ? "Suppliers" : "Request");
  const steps = [
    ["Request", gaps.length ? gaps.length + " still open" : ""],
    [
      "Suppliers",
      waiting
        ? waiting + " need you"
        : suppliers.filter((s) => !isOff(s)).length + " found",
    ],
    [
      "Buyer",
      (latestAnswer(r, mine) ? "Answered · " : "") +
        (lines.length
          ? lines.filter((l) => l.ready >= target).length +
            " of " +
            lines.length +
            " items ready"
          : ""),
    ],
  ];
  const save: Save = async (entries, files = []) => {
    const [first, ...also] = entries.map((e) => ({
      id: crypto.randomUUID(),
      entry: { ...blank, ...e },
    }));
    if (demo) {
      const stored = files.map((f) => ({
        name: f.name,
        bytes: f.size,
        path: "",
      }));
      const created = new Date().toISOString();
      update(
        [first, ...also].map((u) => ({
          ...u,
          reference: r.reference,
          created,
          entry:
            files.length && (u === first || u.entry.paper)
              ? { ...u.entry, files: stored }
              : u.entry,
        })),
      );
      return;
    }
    const body = JSON.stringify({ reference: r.reference, ...first, also });
    const form = new FormData();
    form.set("update", body);
    for (const f of files) form.append("file", f);
    const res = await fetch("/api/pilot", {
      method: "POST",
      // The browser sets the multipart boundary itself.
      headers: files.length ? {} : { "Content-Type": "application/json" },
      body: files.length ? form : body,
    });
    if (!res.ok) throw Error();
    const { also: rest = [], ...main }: Saved = await res.json();
    update([main, ...rest]);
  };
  return (
    <section>
      <nav aria-label="Steps">
        {steps.map(([label, detail], n) => (
          <button
            key={label}
            aria-pressed={view === label}
            onClick={() => show(label)}
          >
            <b>
              {n + 1}. {label}
            </b>
            <small>{detail}</small>
          </button>
        ))}
      </nav>
      {view === "Request" && (
        <>
          <h2>{r.organization || r.name}</h2>
          <p>
            {[
              r.organization && r.name,
              r.contact,
              r.delivery || "Location pending",
              r.neededBy && "Due " + r.neededBy,
              r.reference,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <QuoteReady
            request={r}
            history={mine}
            save={(brief) =>
              save([
                {
                  supplier: "Buyer",
                  stage: "Brief",
                  brief,
                  note: "Quote details updated.",
                },
              ])
            }
          />
          <ItemsPanel request={r} />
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
        </>
      )}
      {/* Stays mounted so a half-typed reply survives a look at the request. */}
      <div hidden={view !== "Suppliers"}>
        <SuppliersPanel
          request={r}
          history={history}
          known={known}
          voiceReady={voiceReady}
          demo={demo}
          save={save}
        />
      </div>
      {view === "Buyer" && (
        <>
          <SharePage request={r} history={history} save={save} />
          <BuyerPanel request={r} history={history} save={(e) => save([e])} />
        </>
      )}
    </section>
  );
}
