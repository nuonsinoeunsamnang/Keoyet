import {
  closure,
  correctionFor,
  misfit,
  modelKey,
  current,
  stages,
  paperKinds,
  supplierKey,
  type Entry,
  type Inquiry,
  type Update,
} from "./pilot.ts";
import type { StoredFile } from "./files.ts";
import { plainUnit, soldInPairs, type Research } from "./research.ts";

export type Kind = (typeof paperKinds)[number];
type Paper = NonNullable<Entry["paper"]>;
export type Text = { en: string; km: string };
// What is missing, and how to ask the supplier for it. Nothing to ask when the
// supplier already said they do not have the paper.
// "open" marks a tax paper nobody has seen from a supplier on the register. It
// is shown, but we never ask for it, so it cannot hold the supplier back.
// "goods" marks what decides whether the goods fit, so it is asked first.
export type Gap = Text & {
  ask?: Text;
  paper?: true;
  open?: true;
  goods?: true;
};
export const target = 3;

export const newest = (updates: Update[]) =>
  [...updates].sort((a, b) => b.created.localeCompare(a.created));
const samePaper = (a: Entry, b: Entry) =>
  supplierKey(a.supplier) === supplierKey(b.supplier) &&
  a.paper?.kind === b.paper?.kind &&
  a.paper?.year === b.paper?.year;

// "Received" and "Checked" need a saved file for the same certificate and year.
export function hasEvidence(history: Update[], e: Entry) {
  if (e.paper?.status !== "Received" && e.paper?.status !== "Checked")
    return true;
  return history.some((u) => samePaper(u.entry, e) && !!u.entry.files?.length);
}

// Whether the buyer needs a logo or printing on an item. Until the owner saves
// an answer, the words of the request decide.
export function artworkFor(
  item: Research["items"][number],
  brief: Entry["brief"],
) {
  const saved = brief?.items.find((x) => x.item === item.name)?.artwork;
  if (saved && saved !== "Unknown") return saved;
  return [item.name, ...item.specs.split(/[.;\n]/)].some(
    (s) =>
      /\b(?:logos?|print(?:ed|ing)|artwork|engrav(?:ed|ing)|embroider(?:ed|y))\b/i.test(
        s,
      ) && !/\b(?:no|not|without)\b/i.test(s),
  )
    ? "Needed"
    : "Unknown";
}
export const needsLogo = (
  item: Research["items"][number],
  brief: Entry["brief"],
) => ["Needed", "Have it"].includes(artworkFor(item, brief));

export function papers(updates: Update[], supplier: string) {
  const mine = newest(updates).filter(
    (u) =>
      u.entry.paper && supplierKey(u.entry.supplier) === supplierKey(supplier),
  );
  return paperKinds.map((kind) => {
    const latest = mine.find((u) => u.entry.paper!.kind === kind);
    return {
      kind,
      paper: latest?.entry.paper,
      files: latest
        ? (mine.find(
            (u) => samePaper(u.entry, latest.entry) && u.entry.files?.length,
          )?.entry.files ?? [])
        : [],
    };
  });
}

// Papers belong to one request until the owner confirms it is the same business
// and that it agrees to reuse. Then its papers from every request count here.
export function paperHistory(
  reference: string,
  updates: Update[],
  supplier: string,
) {
  const mine = updates.filter((u) => u.reference === reference);
  return mine.some(
    (u) =>
      u.entry.stage === "Reuse" &&
      supplierKey(u.entry.supplier) === supplierKey(supplier),
  )
    ? updates
    : mine;
}

// Short names, because the message asks for every missing paper in one line.
const paperAsk: Record<Kind, Text> = {
  Registration: {
    en: "business registration (QR code visible)",
    km: "ចុះបញ្ជីអាជីវកម្ម (ឃើញ QR កូដ)",
  },
  "Patent tax": { en: "this year's patent tax", km: "ប៉ាតង់ឆ្នាំនេះ" },
  VAT: { en: "VAT if you have one", km: "VAT បើមាន" },
  "Sample invoice": { en: "a sample invoice", km: "វិក្កយបត្រគំរូ" },
};
const kindKm: Record<Kind, string> = {
  Registration: "ការចុះបញ្ជី",
  "Patent tax": "ប៉ាតង់",
  VAT: "អាករ VAT",
  "Sample invoice": "វិក្កយបត្រគំរូ",
};
// Phnom Penh calendar date.
export const today = (now = Date.now()) =>
  new Date(now + 7 * 3600000).toISOString().slice(0, 10);

// Patent tax is renewed from 1 January to 31 March, so last year's certificate
// stands until then and is labelled as due.
export function paperStatus(kind: Kind, p: Paper | undefined, day: string) {
  const km = kindKm[kind];
  const text = (en: string, k: string): Text => ({
    en: kind + " " + en,
    km: km + " " + k,
  });
  if (!p) return { ok: false, label: text("missing", "មិនទាន់មាន") };
  if (p.status === "Problem")
    return { ok: false, label: text("has a problem", "មានបញ្ហា") };
  if (p.status === "None")
    return {
      ok: kind === "VAT",
      label:
        kind === "VAT"
          ? { en: "Not VAT registered", km: "មិនបានចុះបញ្ជី VAT" }
          : text("not available", "មិនមាន"),
    };
  const year = Number(day.slice(0, 4));
  const due =
    kind === "Patent tax" && p.year === year - 1 && day.slice(5) <= "03-31";
  if (kind === "Patent tax" && p.year !== year && !due)
    return {
      ok: false,
      label: text(p.year + " is not current", p.year + " មិនមែនឆ្នាំបច្ចុប្បន្ន"),
    };
  const named = p.year ? " " + p.year : "";
  const state =
    p.status === "Checked"
      ? {
          en: "checked " + p.checkedOn + " (" + p.method + ")",
          km: "បានពិនិត្យ " + p.checkedOn + " (" + p.method + ")",
        }
      : { en: "received", km: "បានទទួល" };
  return {
    ok: true,
    label: {
      en:
        kind +
        named +
        " " +
        state.en +
        (due ? ", renewal due by 31 March" : ""),
      km: km + named + " " + state.km + (due ? " ត្រូវបន្តត្រឹម 31 មីនា" : ""),
    },
  };
}

// The company this supplier was tied to on the commerce register, by research
// with matching evidence or by the owner, whose word comes first.
export function onRegister(r: Inquiry, updates: Update[], supplier: string) {
  const key = supplierKey(supplier);
  const found =
    correctionFor(newest(updates), supplier)?.entry.registration ??
    r.research?.leads.find((l) => supplierKey(l.supplier) === key)
      ?.registration;
  return found?.status === "confirmed" ? found : undefined;
}
const registerLabel = (number?: string): Text => ({
  en: "On the commerce register" + (number ? ", no. " + number : ""),
  km: "មានក្នុងបញ្ជីពាណិជ្ជកម្ម" + (number ? " លេខ " + number : ""),
});

// Who can likely give a VAT invoice, before asking. No public list exists. A
// company must register for VAT whatever its size, and its registered name ends
// in Co., Ltd. or similar. A sole owner may be a small taxpayer, who cannot
// give one. A certificate, once seen, replaces the guess.
export function vatOutlook(
  lead: Research["leads"][number],
  correction: Entry["registration"],
  vat: Paper | undefined,
) {
  if (vat?.status === "None") return "No VAT invoice";
  if (vat?.status === "Received" || vat?.status === "Checked")
    return "VAT certificate " + vat.status.toLowerCase();
  const found = lead.registration;
  const known = correction ?? found;
  const same =
    (!correction?.number || correction.number === found?.number) &&
    (!correction?.url || correction.url === found?.url);
  return !vat &&
    known?.status === "confirmed" &&
    same &&
    /\b(ltd|limited|plc)\b/i.test((found?.name ?? "").replace(/\./g, ""))
    ? "VAT invoice likely"
    : "Ask about VAT";
}

const unconfirmed: Gap = {
  en: "Not confirmed as registered",
  km: "មិនទាន់បញ្ជាក់ថាបានចុះបញ្ជី",
  paper: true,
};

// A supplier already on the register is not asked for certificates. What is
// not known about its tax papers still shows as a gap.
export function paperGaps(
  held: Update[],
  supplier: string,
  day: string,
  registered = false,
  anyShop = false,
) {
  return papers(held, supplier)
    .filter(
      (p) =>
        p.kind !== "Sample invoice" &&
        !(registered && p.kind === "Registration" && !p.paper),
    )
    .flatMap((p): Gap[] => {
      // When the buyer accepts any shop, no paper is asked for. The buyer
      // still sees that registration is not confirmed.
      if (anyShop && !p.paper)
        return p.kind === "Registration" ? [unconfirmed] : [];
      const state = paperStatus(p.kind, p.paper, day);
      if (state.ok) return [];
      return [
        {
          ...state.label,
          paper: true,
          ...(registered && !p.paper && { open: true as const }),
          ask:
            registered || p.paper?.status === "None"
              ? undefined
              : paperAsk[p.kind],
        },
      ];
    });
}

export function shortlist(r: Inquiry, updates: Update[], now = Date.now()) {
  const day = today(now);
  const mine = newest(updates.filter((u) => u.reference === r.reference));
  const items = r.research?.items ?? [];
  const replies = current(mine);
  const brief = mine.find((u) => u.entry.brief)?.entry.brief;
  const anyShop = !!brief?.anyShop;
  return items.map((item, index) => {
    // The newest price of each model counts. A price without a model stands for
    // all this supplier has, so it and newer prices replace what came before.
    const seen = new Map<string, Set<string>>();
    const closed = new Set<string>();
    // Never carry an answer over to a reworded item or past a refusal, and
    // leave out what the owner has since ruled out or taken off the supplier.
    const stale = ({ created, entry: { supplier } }: Update) => {
      const key = supplierKey(supplier);
      const reply = replies.find((x) => supplierKey(x.entry.supplier) === key);
      const picked = mine.find(
        ({ entry: e }) =>
          e.stage === "Match" && supplierKey(e.supplier) === key,
      );
      return (
        !!closure(updates, key) ||
        !!misfit(updates, r.reference, key) ||
        (!!item.correctedAt &&
          Date.parse(created) < Date.parse(item.correctedAt)) ||
        (reply?.entry.stage === "Declined" && reply.created > created) ||
        (!!picked &&
          picked.created > created &&
          !picked.entry.items!.includes(item.name))
      );
    };
    const rows = mine.flatMap((u) => {
      const o = u.entry.offer;
      const key = supplierKey(u.entry.supplier);
      if (!o || o.line !== index + 1 || closed.has(key)) return [];
      const models = seen.get(key) ?? new Set();
      if (!o.model) closed.add(key);
      if (o.model ? models.has(modelKey(o)) : models.size) return [];
      seen.set(key, models.add(modelKey(o)));
      if (o.item !== item.name || stale(u)) return [];
      const source = paperHistory(r.reference, updates, u.entry.supplier);
      const register = onRegister(r, updates, u.entry.supplier);
      const held = papers(source, u.entry.supplier).map((p) => ({
        ...p,
        ...(register && p.kind === "Registration" && !p.paper
          ? { ok: true, label: registerLabel(register.number) }
          : paperStatus(p.kind, p.paper, day)),
      }));
      const gaps = paperGaps(
        source,
        u.entry.supplier,
        day,
        !!register,
        anyShop,
      );
      const gap = (missing: boolean, en: string, km: string, ask: Text) =>
        missing && gaps.push({ en, km, ask });
      gap(!o.written, "Price not in writing", "តម្លៃមិនទាន់មានជាលាយលក្ខណ៍អក្សរ", {
        en: "Your price in writing, by message or email",
        km: "តម្លៃជាលាយលក្ខណ៍អក្សរ តាមសារ ឬអ៊ីមែល",
      });
      gap(
        !!item.quantity && o.quantity < item.quantity,
        "Only " + o.quantity + " of " + item.quantity,
        "មានតែ " + o.quantity + " ក្នុង " + item.quantity,
        {
          en: "Whether you can supply all " + item.quantity + " " + item.unit,
          km:
            "តើអ្នកអាចផ្គត់ផ្គង់គ្រប់ចំនួន " +
            item.quantity +
            " " +
            (item.khmer?.unit ?? item.unit) +
            " ទេ?",
        },
      );
      gap(o.vat === "Unknown", "VAT on price unknown", "មិនទាន់ដឹងអំពី VAT", {
        en: "Whether the price includes VAT, and if you can give a VAT invoice",
        km: "តើតម្លៃរួមបញ្ចូល VAT ឬទេ? តើអាចចេញវិក្កយបត្រ VAT បានទេ?",
      });
      gap(!o.delivery, "Delivery unknown", "មិនទាន់ដឹងអំពីការដឹកជញ្ជូន", {
        en: "Delivery cost and how many days it takes",
        km: "ថ្លៃដឹកជញ្ជូន និងរយៈពេលប៉ុន្មានថ្ងៃ",
      });
      gap(!o.payment, "Payment terms unknown", "មិនទាន់ដឹងលក្ខខណ្ឌទូទាត់", {
        en: "Your payment terms, and any warranty",
        km: "លក្ខខណ្ឌបង់ប្រាក់ និងការធានា",
      });
      gap(
        !!o.validUntil && o.validUntil < day,
        "Quote expired",
        "សម្រង់តម្លៃផុតកំណត់",
        {
          en: "Whether your price is still valid, and until what date",
          km: "តើតម្លៃនៅមានសុពលភាពទេ និងរហូតដល់ថ្ងៃណា?",
        },
      );
      const behind = mine.filter(
        ({ created, entry: { supplier, proof: p } }) =>
          p &&
          supplierKey(supplier) === key &&
          modelKey(p) === modelKey(o) &&
          !(
            item.correctedAt &&
            Date.parse(created) < Date.parse(item.correctedAt)
          ),
      );
      const pictured = behind.find((x) => x.entry.proof!.photo !== undefined);
      const proven = behind.find(
        (x) => x.entry.proof!.proof?.unitPrice === o.unitPrice,
      );
      for (const ask of behind.find((x) => x.entry.proof!.ask)?.entry.proof!
        .ask ?? [])
        gaps.push({ ...ask, ask, goods: true });
      // Each need is met, not met, or not known. Never a guess. An unknown is
      // shown, not asked: only "ask" on the proof reaches the supplier.
      const read = behind.find((x) => x.entry.proof!.meets)?.entry.proof!.meets;
      const needs = (item.job?.needs ?? []).map((need) => ({
        ...need,
        found: read?.find((m) => m.need === need.name.en),
      }));
      if (o.unchecked)
        gaps.push({
          en: "Not checked against the original",
          km: "មិនទាន់ផ្ទៀងផ្ទាត់នឹងឯកសារដើម",
        });
      if (o.logo && !needsLogo(item, brief))
        gaps.push({
          en: "Price includes a logo the buyer did not ask for",
          km: "តម្លៃរួមបញ្ចូលឡូហ្គោ ដែលអ្នកទិញមិនបានស្នើ",
        });
      // The buyer sees written offers only, and only from registered suppliers
      // unless the buyer accepts any shop. A registration with a problem stays
      // hidden either way. For a supplier on the register, an unseen patent is
      // an open point, not a stop.
      const share =
        o.written &&
        !o.unchecked &&
        !o.out &&
        held.every(
          (p) =>
            p.ok ||
            (p.kind !== "Registration" && p.kind !== "Patent tax") ||
            (!!register && p.kind === "Patent tax" && !p.paper) ||
            (anyShop && p.paper?.status !== "Problem"),
        );
      return [
        {
          supplier: u.entry.supplier,
          offer: o,
          created: u.created,
          on: today(Date.parse(u.created)),
          // What the supplier last sent, to check the price against.
          files:
            mine
              .find(
                (x) =>
                  x.entry.files?.length &&
                  !x.entry.paper &&
                  !x.entry.proof &&
                  x.created <= u.created &&
                  supplierKey(x.entry.supplier) === key,
              )
              ?.entry.files?.filter((f) => !isPhoto(behind, f)) ?? [],
          photo: pictured?.entry.files?.[pictured.entry.proof!.photo!],
          proof: proven && {
            said: proven.entry.note,
            file: proven.entry.files?.[proven.entry.proof!.proof!.file ?? -1],
          },
          papers: held,
          needs,
          fails: needs.filter((x) => x.found && !x.found.ok).length,
          gaps,
          ready: gaps.every((g) => g === unconfirmed || g.open),
          share,
        },
      ];
    });
    rows.sort(
      (a, b) =>
        // Goods that cannot do the job go last, however cheap or complete.
        a.fails - b.fails ||
        a.gaps.length - b.gaps.length ||
        // No exchange rate is assumed: dollar prices first, then riel.
        b.offer.currency.localeCompare(a.offer.currency) ||
        a.offer.unitPrice - b.offer.unitPrice,
    );
    // Shops that showed the goods and have not named a price. For the owner
    // only: there is nothing here for a buyer to choose yet.
    const priced = new Set(rows.map((x) => supplierKey(x.supplier)));
    const shown = new Map<string, Update[]>();
    for (const u of mine) {
      const { proof: p, supplier } = u.entry;
      const key = supplierKey(supplier);
      if (p?.line === index + 1 && !priced.has(key) && !stale(u))
        shown.set(key, [...(shown.get(key) ?? []), u]);
    }
    const noPrice = [...shown.values()].flatMap((all) => {
      const photos = all.flatMap(
        ({ entry: { proof: p, files } }) => files?.[p!.photo ?? -1] ?? [],
      );
      const read = all.find((u) => u.entry.proof!.meets)?.entry.proof!.meets;
      const { supplier, note } = all[0].entry;
      return photos.length ? [{ supplier, note, photos, read }] : [];
    });
    // Only the newest suggestion for an item stands.
    const [picked] = rows
      .filter((x) => x.offer.pick && !x.offer.out)
      .sort((a, b) => b.created.localeCompare(a.created));
    return {
      item,
      noPrice,
      rows: rows.map((x) =>
        x === picked ? x : { ...x, offer: { ...x.offer, pick: undefined } },
      ),
      ready: supplierCount(rows.filter((x) => x.ready && !x.offer.out)),
    };
  });
}
// A photo of the goods says nothing about the price.
const isPhoto = (updates: Update[], f: StoredFile) =>
  updates.some(
    ({ entry: { proof: p, files } }) =>
      p?.photo !== undefined && files?.[p.photo]?.path === f.path,
  );
type Row = ReturnType<typeof shortlist>[number]["rows"][number];

// Everything between us and one supplier that led to a price, newest first, in
// the words saved at the time. Nothing here is ever rewritten.
export function trail(r: Inquiry, updates: Update[], x: Row) {
  const key = supplierKey(x.supplier);
  return newest(updates).flatMap(({ reference, created, entry: e }) => {
    if (reference !== r.reference || supplierKey(e.supplier) !== key) return [];
    const said = {
      on: created,
      text: e.note,
      files: (e.files ?? []).filter((f) => !isPhoto(updates, f)),
    };
    if (e.offer)
      return modelKey(e.offer) !== modelKey(x.offer)
        ? []
        : [
            {
              ...said,
              text: money(e.offer.unitPrice, e.offer.currency) + " · " + e.note,
            },
          ];
    if (e.sent)
      return [{ ...said, text: "We wrote: " + e.sent.channel, files: [] }];
    return (stages as readonly string[]).includes(e.stage) ? [said] : [];
  });
}
// Three models from one shop are still one supplier.
export const supplierCount = (rows: { supplier: string }[]) =>
  new Set(rows.map((x) => supplierKey(x.supplier))).size;

export const readFacts = (facts = "") =>
  facts
    .split("\n")
    .filter(Boolean)
    .map((f) => {
      const at = f.indexOf(":");
      return { name: f.slice(0, at).trim(), value: f.slice(at + 1).trim() };
    });

// What the buyer chooses from: one supplier's models together, each with a
// code such as 4B to answer with.
export function buyerOptions(rows: Row[], index: number) {
  const shown = rows.filter((x) => x.share);
  const order = [...new Set(shown.map((x) => supplierKey(x.supplier)))];
  return order
    .flatMap((key) => shown.filter((x) => supplierKey(x.supplier) === key))
    .map((x, n) => ({ ...x, code: index + 1 + letters(n) }));
}
const letters = (n: number): string =>
  (n < 26 ? "" : letters(Math.floor(n / 26) - 1)) +
  String.fromCharCode(65 + (n % 26));

// Where prices stand: the lowest for each item, and the items without one.
// Only dollar prices for the full quantity compare, and what else differs is
// for a person to judge.
export function priceSummary(lines: ReturnType<typeof shortlist>) {
  const lowest = lines.map(({ item, rows }) => {
    const prices = rows
      .map((x) => x.offer)
      .filter(
        (o) =>
          !o.out && o.currency === "USD" && o.quantity >= (item.quantity ?? 0),
      )
      .map((o) => o.unitPrice);
    return prices.length ? Math.min(...prices) : null;
  });
  return {
    lowest,
    unpriced: lines.filter((l) => !l.rows.length).map((l) => l.item.name),
    total: lines.reduce(
      (sum, { item }, n) => sum + (lowest[n] ?? 0) * (item.quantity ?? 0),
      0,
    ),
    unchecked: lines
      .flatMap((l) => l.rows)
      .filter((x) => x.offer.unchecked && !x.offer.out).length,
  };
}

const escape = (s: unknown) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
export const money = (n: number, currency: string) =>
  currency +
  " " +
  n.toLocaleString("en-US", {
    minimumFractionDigits: currency === "USD" ? 2 : 0,
    maximumFractionDigits: currency === "USD" ? 4 : 0,
  });

function contactOf(r: Inquiry, updates: Update[], supplier: string) {
  const key = supplierKey(supplier);
  const c =
    newest(paperHistory(r.reference, updates, supplier)).find(
      (u) => u.entry.contact && supplierKey(u.entry.supplier) === key,
    )?.entry.contact ??
    r.research?.leads.find((l) => supplierKey(l.supplier) === key);
  return [c?.phone, c?.telegram, c?.email].filter(Boolean).join(" · ");
}

// Options side by side, at most this many across, so each stays readable.
const across = 5;

// A script-free page the operator previews and prints. Every item has the same
// table: one column for each option, and one row for each fact. It carries only fields
// meant for the buyer, never notes, proof or source links.
export function buyerDocument(
  r: Inquiry,
  updates: Update[],
  lang: "en" | "km",
  now = Date.now(),
) {
  const t = (en: string, km: string) => (lang === "km" ? km : en);
  const vat = {
    Included: t("VAT included", "រួមបញ្ចូល VAT"),
    "Not included": t("VAT not included", "មិនរួមបញ្ចូល VAT"),
    "Not charged": t("No VAT charged", "មិនគិត VAT"),
    Unknown: "",
  };
  const sections = shortlist(r, updates, now).map(({ item, rows }, n) => {
    const options = buyerOptions(rows, n);
    const wanted = r.research?.photos?.find((p) => p.line === n + 1);
    const km = lang === "km" ? item.khmer : undefined;
    const [lowest] = priceSummary([
      { item, noPrice: [], rows: options, ready: 0 },
    ]).lowest;
    // The first spelling of each name is the one shown.
    const names = new Map<string, string>();
    for (const { name } of options.flatMap((x) => readFacts(x.offer.facts)))
      if (!names.has(supplierKey(name))) names.set(supplierKey(name), name);
    type Option = (typeof options)[number];
    const facts: [string, (x: Option) => string][] = [
      ...(options.some((x) => x.photo)
        ? [
            [
              t("Photo", "រូបភាព"),
              (x) =>
                x.photo
                  ? '<img alt="" src="' + escape(x.photo.path) + '">'
                  : t("No photo yet", "មិនទាន់មានរូបភាព"),
            ] as [string, (x: Option) => string],
          ]
        : []),
      [
        t("Price each", "តម្លៃក្នុងមួយឯកតា"),
        ({ offer: o }) =>
          "<b>" +
          escape(money(o.unitPrice, o.currency)) +
          "</b> / " +
          escape(km?.unit ?? o.unit) +
          (options.length > 1 && o.unitPrice === lowest && o.currency === "USD"
            ? "<br>" + t("Lowest price", "តម្លៃទាបបំផុត")
            : ""),
      ],
      [
        t("Total", "សរុប"),
        ({ offer: o }) =>
          escape(o.quantity) +
          " = " +
          escape(money(o.unitPrice * o.quantity, o.currency)) +
          (vat[o.vat] ? "<br>" + vat[o.vat] : ""),
      ],
      ...(item.job?.needs ?? []).map(
        (need, i): [string, (x: Option) => string] => [
          escape(need.name[lang]) +
            "<br><small>" +
            escape(need.why[lang]) +
            "</small>",
          (x) => {
            const found = x.needs[i].found;
            return found
              ? (found.ok ? "✓ " : "✗ ") + escape(found.because[lang])
              : "? " + t("Not known yet", "មិនទាន់ដឹង");
          },
        ],
      ),
      ...[...names].map(([key, name]): [string, (x: Option) => string] => [
        escape(name),
        (x) =>
          escape(
            readFacts(x.offer.facts).find((f) => supplierKey(f.name) === key)
              ?.value ?? t("Not stated", "មិនបានបញ្ជាក់"),
          ),
      ]),
      [
        t("Differs from the request", "ខុសពីសំណើ"),
        (x) => escape(x.offer.differs ?? ""),
      ],
      [
        t("Delivery and payment", "ការដឹកជញ្ជូន និងការទូទាត់"),
        ({ offer: o }) =>
          [o.delivery, o.payment].filter(Boolean).map(escape).join("<br>"),
      ],
      [
        t("Price valid until", "តម្លៃមានសុពលភាពដល់"),
        (x) => x.offer.validUntil ?? "",
      ],
      [
        t("Papers", "ឯកសារ"),
        (x) =>
          x.papers
            .filter((p) => p.ok)
            .map((p) => escape(p.label[lang]))
            .join("<br>"),
      ],
      [
        t("Still open", "នៅមិនទាន់ច្បាស់"),
        (x) => x.gaps.map((g) => escape(g[lang])).join("<br>"),
      ],
    ];
    const table = (part: Option[]) =>
      "<table><thead><tr><th class=fact>" +
      t("Option", "ជម្រើស") +
      "</th>" +
      part
        .map((x) => {
          const contact = contactOf(r, updates, x.supplier);
          return (
            "<th>" +
            x.code +
            ". " +
            escape(x.supplier) +
            (x.offer.model ? "<br>" + escape(x.offer.model) : "") +
            (contact ? "<br><small>" + escape(contact) + "</small>" : "") +
            (x.offer.pick
              ? "<p class=pick>" +
                t("Our suggestion: ", "យើងណែនាំ៖ ") +
                escape(x.offer.pick) +
                "</p>"
              : "") +
            "</th>"
          );
        })
        .join("") +
      "</tr></thead><tbody>" +
      facts
        // A row nobody has anything for only adds length.
        .filter(([, value]) => part.some((x) => value(x)))
        .map(
          ([name, value]) =>
            "<tr><th>" +
            name +
            "</th>" +
            part.map((x) => "<td>" + (value(x) || "–") + "</td>").join("") +
            "</tr>",
        )
        .join("") +
      "</tbody></table>";
    const body = options
      .flatMap((_, i) =>
        i % across ? [] : [table(options.slice(i, i + across))],
      )
      .join("");
    const found = supplierCount(options);
    const anyShop = !!newest(updates).find(
      (u) => u.reference === r.reference && u.entry.brief,
    )?.entry.brief?.anyShop;
    return (
      "<section><h2>" +
      (n + 1) +
      ". " +
      escape(km?.name ?? item.name) +
      "</h2><p>" +
      escape(
        [
          item.quantity ?? "?",
          plainUnit(km?.unit ?? item.unit),
          "·",
          km?.specs ?? item.specs,
        ].join(" ") +
          (soldInPairs(item)
            ? t(
                " · Assumed: price and quantity are per pair",
                " · សន្មត៖ តម្លៃ និងចំនួនគិតជាគូ",
              )
            : ""),
      ) +
      "</p>" +
      (item.job
        ? "<p><b>" +
          t("What it is for: ", "សម្រាប់៖ ") +
          "</b>" +
          escape(item.job.goal[lang]) +
          "</p>"
        : "") +
      (options.length && wanted
        ? '<p><img alt="" src="' +
          escape(wanted.data) +
          '"><br><small>' +
          t("Your photo", "រូបភាពរបស់អ្នក") +
          "</small></p>"
        : "") +
      body +
      (found < target
        ? "<p class=short>" +
          t(
            found +
              " of " +
              target +
              (anyShop ? "" : " registered") +
              " suppliers found so far.",
            "រកបានអ្នកផ្គត់ផ្គង់" +
              (anyShop ? " " : "ដែលបានចុះបញ្ជី ") +
              found +
              " ក្នុង " +
              target +
              "។",
          ) +
          "</p>"
        : "") +
      "</section>"
    );
  });
  const heading = t("Supplier shortlist", "បញ្ជីអ្នកផ្គត់ផ្គង់");
  return (
    '<!doctype html><html lang="' +
    lang +
    '"><head><meta charset="utf-8"><title>' +
    escape("Keoyet " + r.reference + " " + today(now)) +
    "</title><style>@font-face{font-family:Khmer;src:url(/fonts/khmer.woff2);unicode-range:U+1780-17FF,U+19E0-19FF}" +
    "@page{size:A4 landscape;margin:12mm}*{box-sizing:border-box}" +
    "body{font:13px/1.5 Khmer,system-ui,sans-serif;color:#0a1832;margin:24px}" +
    "h1{font-size:22px;margin:0}h2{font-size:16px;margin:22px 0 2px}p{margin:4px 0 8px}" +
    "table{width:100%;border-collapse:collapse;table-layout:fixed}" +
    "th,td{border:1px solid #c9d3e2;padding:7px 9px;text-align:left;vertical-align:top;overflow-wrap:anywhere}" +
    "table+table{margin-top:8px}.fact{width:15%}.pick{margin:4px 0 0;color:#1746a2}small{font-weight:400}" +
    "th{background:#edf4ff}tr{break-inside:avoid}h2,h2+p{break-after:avoid}.short{font-weight:600}img{max-width:100%;height:110px;object-fit:contain}" +
    "footer{margin-top:22px;color:#4c5a70}@media print{body{margin:0}}</style></head><body>" +
    (r.reference === "EXAMPLE"
      ? "<p><b>SAMPLE ONLY · Fictional suppliers</b></p>"
      : "") +
    "<h1>" +
    heading +
    "</h1><p>" +
    [r.organization || r.name, r.reference, r.delivery, today(now)]
      .filter(Boolean)
      .map(escape)
      .join(" · ") +
    "</p>" +
    sections.join("") +
    "<footer>" +
    t(
      "To choose, reply with the option code, such as 1A, and the date of this document. Prices are the suppliers' own written offers. “Received” means the supplier sent the paper; “checked” gives the date and method. Please confirm terms before ordering. No order has been placed. Prepared by Keoyet.",
      "ដើម្បីជ្រើសរើស សូមឆ្លើយតបជាមួយលេខកូដជម្រើស ដូចជា 1A និងកាលបរិច្ឆេទឯកសារនេះ។ តម្លៃទាំងនេះជាសម្រង់ជាលាយលក្ខណ៍អក្សររបស់អ្នកផ្គត់ផ្គង់។ «បានទទួល» មានន័យថាអ្នកផ្គត់ផ្គង់បានផ្ញើឯកសារ ហើយ «បានពិនិត្យ» បង្ហាញកាលបរិច្ឆេទ និងវិធីពិនិត្យ។ សូមបញ្ជាក់លក្ខខណ្ឌមុនពេលបញ្ជាទិញ។ មិនទាន់មានការបញ្ជាទិញទេ។ រៀបចំដោយ Keoyet។",
    ) +
    "</footer></body></html>"
  );
}
