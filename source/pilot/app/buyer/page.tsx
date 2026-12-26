import { useState } from "react";
import type { Answer, BuyerView } from "@/lib/buyer";
import type { Text } from "@/lib/shortlist";

const ui = {
  still: {
    en: "Do you still need these items?",
    km: "តើនៅតែត្រូវការទំនិញទាំងនេះទេ?",
  },
  yes: { en: "Yes, still needed", km: "នៅត្រូវការ" },
  no: {
    en: "Already bought, use my next request",
    km: "ទិញរួចហើយ សូមប្រើសំណើបន្ទាប់របស់ខ្ញុំ",
  },
  buyer: { en: "Your photo", km: "រូបភាពរបស់បង" },
  supplier: { en: "Supplier’s photo", km: "រូបភាពអ្នកផ្គត់ផ្គង់" },
  guess: { en: "Our guess", km: "ការសន្មតរបស់យើង" },
  assumed: {
    en: "We also assume. Tell us only if something is wrong.",
    km: "យើងក៏សន្មតថា។ សូមប្រាប់យើង តែបើមានអ្វីមិនត្រឹមត្រូវ។",
  },
  other: { en: "Anything else? (optional)", km: "មានអ្វីផ្សេងទៀតទេ? (មិនចាំបាច់)" },
  next: { en: "What do you need next?", km: "តើបងត្រូវការអ្វីបន្ទាប់?" },
  send: { en: "Send my answers", km: "ផ្ញើចម្លើយ" },
  rest: {
    en: "Send, and use your guesses for the rest",
    km: "ផ្ញើ ហើយប្រើការសន្មតសម្រាប់សំណួរដែលនៅសល់",
  },
  sending: { en: "Sending…", km: "កំពុងផ្ញើ…" },
  sent: {
    en: "Thank you, we have your answers. You can change them here and send again at any time.",
    km: "អរគុណបង! យើងបានទទួលចម្លើយហើយ។ បងអាចប្តូរ និងផ្ញើម្តងទៀតនៅទីនេះបានគ្រប់ពេល។",
  },
  failed: {
    en: "Not sent. Please check your connection and try again.",
    km: "មិនទាន់បានផ្ញើទេ។ សូមពិនិត្យអ៊ីនធឺណិត ហើយព្យាយាមម្តងទៀត។",
  },
  progress: { en: "Progress so far", km: "វឌ្ឍនភាពមកដល់ពេលនេះ" },
} satisfies Record<string, Text>;

function progressText(p: BuyerView["progress"][number]): Text {
  const count = (n: number, one: string, many: string) =>
    n + " " + (n === 1 ? one : many);
  if (p.prices)
    return {
      en: count(p.prices, "price ready", "prices ready"),
      km: "មានតម្លៃ " + p.prices,
    };
  if (p.asked)
    return {
      en: count(p.asked, "supplier asked", "suppliers asked"),
      km: "បានសួរអ្នកផ្គត់ផ្គង់ " + p.asked,
    };
  if (p.found)
    return {
      en: count(p.found, "supplier found", "suppliers found"),
      km: "រកឃើញអ្នកផ្គត់ផ្គង់ " + p.found,
    };
  return { en: "Looking for suppliers", km: "កំពុងស្វែងរក" };
}

type Picks = Record<number, { option: number; text: string }>;
type Draft = { needed?: boolean; picks: Picks; note: string };
const fromAnswer = (a?: Answer): Draft => ({
  needed: a?.needed,
  picks: Object.fromEntries(
    a?.picks.map(({ question, ...pick }) => [question, pick]) ?? [],
  ),
  note: a?.note ?? "",
});
// Unsent taps wait on this phone, so the buyer can stop and come back.
function saved(id: string): Draft | undefined {
  try {
    return JSON.parse(localStorage.getItem(id) ?? "null") ?? undefined;
  } catch {
    return undefined;
  }
}
function keep(id: string, draft?: Draft) {
  try {
    if (draft) localStorage.setItem(id, JSON.stringify(draft));
    else localStorage.removeItem(id);
  } catch {
    // Private browsing may refuse. The page still works.
  }
}

// The buyer sees this, and the owner sees the same thing before sharing it.
export default function BuyerPage({
  view,
  send,
}: {
  view: BuyerView;
  send?: (answer: Answer) => Promise<void>;
}) {
  const [lang, choose] = useState(view.locale);
  const [unsent] = useState(() => (send ? saved(view.id) : undefined));
  const [draft, put] = useState(unsent ?? fromAnswer(view.answer));
  const [state, set] = useState<"" | "sending" | "sent" | "failed">(
    view.answer && !unsent ? "sent" : "",
  );
  const { needed, picks, note } = draft;
  const t = (text: Text) => text[lang];
  function edit(change: Partial<Draft>) {
    const next = { ...draft, ...change };
    put(next);
    set("");
    if (send) keep(view.id, next);
  }
  const pick = (n: number, option: number, text = "") =>
    edit({ picks: { ...picks, [n]: { option, text } } });
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!send || state === "sending") return;
    set("sending");
    try {
      await send({
        needed: needed !== false,
        picks: Object.entries(needed === false ? {} : picks).map(
          ([n, chosen]) => ({ question: Number(n), ...chosen }),
        ),
        note,
      });
      keep(view.id);
      set("sent");
    } catch {
      set("failed");
    }
  }
  const all =
    needed === false || Object.keys(picks).length === view.questions.length;
  return (
    <main className="buyer" lang={lang}>
      <div className="top">
        <img src="/logo.svg" alt="Keoyet" height="28" />
        <div role="group" aria-label="ភាសា / Language">
          {(["km", "en"] as const).map((code) => (
            <button
              key={code}
              type="button"
              lang={code}
              aria-pressed={code === lang}
              onClick={() => choose(code)}
            >
              {code === "km" ? "ខ្មែរ" : "English"}
            </button>
          ))}
        </div>
      </div>
      <h1>{t(view.title)}</h1>
      <p>{t(view.intro)}</p>
      <form onSubmit={submit}>
        <fieldset className="card">
          <legend>{t(ui.still)}</legend>
          {([true, false] as const).map((value) => (
            <label key={String(value)} className="option">
              <input
                type="radio"
                name="needed"
                checked={needed === value}
                onChange={() => edit({ needed: value })}
              />
              <span>{t(value ? ui.yes : ui.no)}</span>
            </label>
          ))}
        </fieldset>
        {needed !== false &&
          view.questions.map((q, n) => (
            <fieldset key={n} className="card">
              <legend>
                <small>
                  {n + 1}. {t(q.name)}
                </small>
                {t(q.ask)}
              </legend>
              {!!q.photos.length && (
                <div className="photos">
                  {q.photos.map((x, i) => (
                    <figure key={i}>
                      <img src={x.src} alt="" />
                      <figcaption>{t(ui[x.from])}</figcaption>
                    </figure>
                  ))}
                </div>
              )}
              <p>{t(q.why)}</p>
              {q.options.map((o, i) => (
                <label key={i} className="option">
                  <input
                    type="radio"
                    name={"q" + n}
                    checked={picks[n]?.option === i}
                    onChange={() => pick(n, i)}
                  />
                  <span>
                    {t(o.label)}
                    {i === 0 && <em>{t(ui.guess)}</em>}
                  </span>
                </label>
              ))}
              {q.options.map(
                (o, i) =>
                  o.prompt &&
                  picks[n]?.option === i && (
                    <label key={i}>
                      {t(o.prompt)}
                      <textarea
                        maxLength={500}
                        rows={2}
                        value={picks[n].text}
                        onChange={(e) => pick(n, i, e.target.value)}
                      />
                    </label>
                  ),
              )}
            </fieldset>
          ))}
        {needed !== false && !!view.assumed.length && (
          <div className="card">
            <b>{t(ui.assumed)}</b>
            <ul className="assumed">
              {view.assumed.map((x) => (
                <li key={x.en}>{t(x)}</li>
              ))}
            </ul>
          </div>
        )}
        <label>
          {t(needed === false ? ui.next : ui.other)}
          <textarea
            maxLength={1000}
            rows={2}
            value={note}
            onChange={(e) => edit({ note: e.target.value })}
          />
        </label>
        <button className="send" disabled={!send || state === "sending"}>
          {t(state === "sending" ? ui.sending : all ? ui.send : ui.rest)}
        </button>
        <p role="status" data-state={state}>
          {state === "sent"
            ? t(ui.sent)
            : state === "failed"
              ? t(ui.failed)
              : ""}
        </p>
      </form>
      {!!view.progress.length && (
        <section>
          <h2>{t(ui.progress)}</h2>
          <ul className="progress">
            {view.progress.map((p, n) => (
              <li key={n}>
                <span>
                  {t(p.name)}
                  {p.quantity ? " (" + p.quantity + ")" : ""}
                </span>
                <b data-ready={!!p.prices}>{t(progressText(p))}</b>
              </li>
            ))}
          </ul>
        </section>
      )}
      <footer>{t(view.footer)}</footer>
    </main>
  );
}
