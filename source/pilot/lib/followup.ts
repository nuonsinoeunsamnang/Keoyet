import { sameGoods, type KnownSupplier } from "./book.ts";
import {
  closure,
  isBuyerEntry,
  misfit,
  correctionFor,
  supplierKey,
  type Entry,
  type Inquiry,
  type Update,
} from "./pilot.ts";
import {
  artworkFor,
  buyerOptions,
  money,
  needsLogo,
  newest,
  onRegister,
  paperGaps,
  paperHistory,
  vatOutlook,
  papers,
  readFacts,
  shortlist,
  today,
  type Gap,
  type Text,
} from "./shortlist.ts";
import {
  draftInquiry,
  goods,
  priceReminder,
  rankedLeads,
  type Research,
} from "./research.ts";

type Language = "en" | "km";
type Brief = NonNullable<Entry["brief"]>;
type Lead = Research["leads"][number];
export const followUpDays = 2;
const day = 86400000;
const greeting = (name: string, lang: Language) =>
  (lang === "km" ? "សួស្តី " : "Hi ") + name + (lang === "km" ? "!" : ",");

// 1. Is the request ready to price?

export const latestBrief = (r: Inquiry, updates: Update[]) =>
  newest(updates).find((u) => u.reference === r.reference && u.entry.brief);

// The buyer's own answers until the owner saves a brief, then the brief alone.
// Answers about an item last only while the item keeps its name.
export function readiness(r: Inquiry, updates: Update[]) {
  const saved = latestBrief(r, updates);
  const items = r.research?.items ?? [];
  const old = saved?.entry.brief;
  const fresh =
    !!saved &&
    (!r.checkedAt || Date.parse(saved.created) >= Date.parse(r.checkedAt));
  const brief: Brief = {
    delivery: old?.delivery ?? r.delivery ?? "",
    neededBy: old?.neededBy ?? r.neededBy ?? "",
    payment: old?.payment ?? "",
    invoice: old?.invoice ?? "",
    clarified: !!old?.clarified && fresh,
    ...(old?.anyShop && { anyShop: true }),
    items: items.map((item, n) => ({
      item: item.name,
      picture:
        old?.items.find((x) => x.item === item.name)?.picture ??
        (r.research?.photos?.some((p) => p.line === n + 1)
          ? "Clear"
          : "Needed"),
      artwork: artworkFor(item, old),
    })),
  };
  const gaps: { en: string; ask: Text; lines?: number[] }[] = [];
  const perItem = (
    missing: (n: number) => boolean,
    en: string,
    askEn: string,
    askKm: string,
  ) => {
    const lines = items.flatMap((_, n) => (missing(n) ? [n + 1] : []));
    if (!lines.length) return;
    const names = (km: boolean) =>
      lines
        .map((n) => (km && items[n - 1].khmer?.name) || items[n - 1].name)
        .join(", ");
    gaps.push({
      en: en + ": " + names(false),
      lines,
      ask: { en: askEn + names(false), km: askKm + names(true) },
    });
  };
  perItem(
    (n) => items[n].quantity === null,
    "Quantity",
    "How many do you need of: ",
    "តើអ្នកត្រូវការចំនួនប៉ុន្មាន៖ ",
  );
  perItem(
    (n) => brief.items[n].picture === "Needed",
    "Clear picture",
    "Please send a clear picture, or a link to a similar product, for: ",
    "សូមផ្ញើរូបភាពច្បាស់ ឬតំណទៅទំនិញស្រដៀងគ្នា សម្រាប់៖ ",
  );
  perItem(
    (n) => brief.items[n].artwork === "Unknown",
    "Logo or printing",
    "Do any of these need your logo or printing? If so, please send the artwork: ",
    "តើទំនិញណាខ្លះត្រូវបោះពុម្ពឡូហ្គោ? បើមាន សូមផ្ញើឯកសាររចនា៖ ",
  );
  perItem(
    (n) => brief.items[n].artwork === "Needed",
    "Artwork file",
    "Please send the logo artwork, and confirm suppliers may see it, for: ",
    "សូមផ្ញើឯកសាររចនាឡូហ្គោ ហើយបញ្ជាក់ថាអ្នកផ្គត់ផ្គង់អាចមើលបាន សម្រាប់៖ ",
  );
  const field = (value: string, en: string, askEn: string, askKm: string) => {
    if (!value) gaps.push({ en, ask: { en: askEn, km: askKm } });
  };
  field(
    brief.delivery,
    "Delivery place",
    "Where should the goods be delivered?",
    "តើត្រូវដឹកជញ្ជូនទៅកន្លែងណា?",
  );
  field(
    brief.neededBy,
    "Date needed",
    "By what date do you need them?",
    "តើអ្នកត្រូវការទំនិញត្រឹមថ្ងៃណា?",
  );
  field(
    brief.payment,
    "Payment terms",
    "What are your payment terms? Can you pay a deposit?",
    "តើលក្ខខណ្ឌទូទាត់របស់អ្នកយ៉ាងដូចម្តេច? តើអាចបង់ប្រាក់កក់បានទេ?",
  );
  field(
    brief.invoice,
    "Who gets the invoice",
    "Will the supplier invoice your organization directly?",
    "តើអ្នកផ្គត់ផ្គង់ត្រូវចេញវិក្កយបត្រជូនអង្គការរបស់អ្នកដោយផ្ទាល់ឬទេ?",
  );
  const open = r.research?.questions ?? [];
  if (open.length && !brief.clarified) {
    const text = open.join("\n   ");
    gaps.push({
      en: open.length + " open questions",
      ask: { en: text, km: text },
    });
  }
  return { brief, saved: !!saved, gaps, ready: !!items.length && !gaps.length };
}

export function buyerQuestions(r: Inquiry, updates: Update[], lang: Language) {
  const { gaps } = readiness(r, updates);
  if (!gaps.length) return "";
  const km = lang === "km";
  return [
    greeting(r.name, lang),
    km
      ? "ដើម្បីឱ្យអ្នកផ្គត់ផ្គង់អាចផ្តល់តម្លៃបានត្រឹមត្រូវ សូមជួយបញ្ជាក់៖"
      : "So suppliers can give you a full price the first time, please confirm:",
    gaps.map((g, n) => n + 1 + ". " + g.ask[lang]).join("\n"),
    km ? "សូមអរគុណ!\nKeoyet" : "Thank you!\nKeoyet",
  ].join("\n\n");
}

// Every place named by the buyer or the owner, to spot one product split by place.
const placesFor = (r: Inquiry, updates: Update[]) =>
  [r.delivery, latestBrief(r, updates)?.entry.brief?.delivery]
    .filter(Boolean)
    .join(", ");

// 2. What do we remember about a supplier?

const replyStages = [
  "Needs details",
  "Payment conflict",
  "For review",
  "Declined",
  "Offer",
];
const isReply = (e: Entry) =>
  replyStages.includes(e.stage) ||
  (e.stage === "Paper" && ["Received", "Checked"].includes(e.paper!.status));
const isAsk = (e: Entry) =>
  e.stage === "Outreach" || e.stage === "Waiting for reply";

// One supplier's conversation in one request.
function conversation(logs: Update[]) {
  const times = (test: (e: Entry) => boolean) =>
    logs.filter((u) => test(u.entry)).map((u) => Date.parse(u.created));
  const asks = times(isAsk),
    replies = times(isReply);
  const first = asks.length ? Math.min(...asks) : null;
  const answer = replies.filter((t) => first !== null && t >= first);
  return {
    lastAsk: asks.length ? Math.max(...asks) : null,
    lastReply: replies.length ? Math.max(...replies) : null,
    days:
      first !== null && answer.length
        ? (Math.min(...answer) - first) / day
        : null,
  };
}

const blankMatch = (line: number) => ({
  line,
  url: "",
  listing: "",
  check: "",
});

// Everyone on one request: found by research, added by the owner, or logged.
// The owner's own contact and item list outrank research.
export function leadsFor(r: Inquiry, updates: Update[]) {
  const items = r.research?.items ?? [];
  const mine = newest(updates).filter(
    (u) => u.reference === r.reference && !isBuyerEntry(u.entry),
  );
  const names = new Map<string, string>();
  for (const l of r.research?.leads ?? [])
    names.set(supplierKey(l.supplier), l.supplier);
  for (const { entry: e } of mine)
    if (!names.has(supplierKey(e.supplier)))
      names.set(supplierKey(e.supplier), e.supplier);
  return new Map(
    [...names].map(([key, supplier]) => {
      const found = r.research?.leads.find(
        (l) => supplierKey(l.supplier) === key,
      );
      const logs = mine.filter((u) => supplierKey(u.entry.supplier) === key);
      const last = logs.findIndex((u) => u.entry.stage === "Match");
      const picked = logs[last]?.entry.items;
      // A price adds its item, until the owner changes the list.
      const offered = logs
        .slice(0, last < 0 ? undefined : last)
        .flatMap((u) => u.entry.offer?.item ?? []);
      const matches = items.flatMap((item, n) => {
        const own = found?.matches.filter((m) => m.line === n + 1) ?? [];
        const wanted =
          offered.includes(item.name) ||
          (picked ? picked.includes(item.name) : own.length > 0);
        return !wanted ? [] : own.length ? own : [blankMatch(n + 1)];
      });
      const lead: Lead = {
        ...(found ?? { supplier, email: null, telegram: null }),
        ...logs.find((u) => u.entry.contact)?.entry.contact,
        matches,
      };
      return [key, lead] as const;
    }),
  );
}

// Items to price with a logo. "assumed" ones are our choice for this supplier
// only, because the buyer did not ask for a logo on them.
export function logosFor(r: Inquiry, updates: Update[], supplier: string) {
  const items = r.research?.items ?? [];
  const { brief } = readiness(r, updates);
  const chosen =
    newest(updates).find(
      (u) =>
        u.reference === r.reference &&
        u.entry.stage === "Logo" &&
        supplierKey(u.entry.supplier) === supplierKey(supplier),
    )?.entry.items ?? [];
  const names = (test: (i: Research["items"][number]) => boolean) =>
    items.filter(test).map((i) => i.name);
  const assumed = names((i) => chosen.includes(i.name) && !needsLogo(i, brief));
  return { assumed, all: [...names((i) => needsLogo(i, brief)), ...assumed] };
}

export type Known = {
  supplier: string;
  asked: number;
  replied: number;
  // Median days to the first reply, when both dates were logged.
  days: number | null;
  contact: Pick<Lead, "email" | "telegram" | "phone">;
  items: { reference: string; keys: string[] }[];
  terms: string;
  papers: number;
};

const lastPrice = (p: NonNullable<KnownSupplier["sells"][number]["price"]>) =>
  money(p.unitPrice, p.currency) +
  " each" +
  (p.quantity ? " for " + p.quantity : "") +
  (p.written ? ", typed " : ", spoken ") +
  p.on;
const itemKeys = (i: Research["items"][number]) =>
  [i.name, i.khmer?.name ?? "", ...i.terms].map(supplierKey).filter(Boolean);

export function supplierMemory(
  inbox: Inquiry[],
  history: Update[],
  now = Date.now(),
  book: KnownSupplier[] = [],
) {
  const known = new Map<string, Known & { waits: number[] }>();
  const sorted = newest(history);
  for (const r of inbox) {
    if (/^test only\b/im.test(r.description.trim())) continue;
    for (const [key, lead] of leadsFor(r, sorted)) {
      const logs = sorted.filter(
        (u) =>
          u.reference === r.reference && supplierKey(u.entry.supplier) === key,
      );
      const k = known.get(key) ?? {
        supplier: lead.supplier,
        asked: 0,
        replied: 0,
        days: null,
        contact: { email: null, telegram: null },
        items: [],
        terms: "",
        papers: 0,
        waits: [],
      };
      known.set(key, k);
      const talk = conversation(logs);
      // An unanswered message counts only once a reply is overdue.
      if (talk.lastReply !== null) {
        k.asked++;
        k.replied++;
      } else if (
        talk.lastAsk !== null &&
        now - talk.lastAsk >= followUpDays * day
      )
        k.asked++;
      if (talk.days !== null) k.waits.push(talk.days);
      if (
        !k.contact.email &&
        !k.contact.telegram &&
        !k.contact.phone &&
        (lead.email || lead.telegram || lead.phone)
      )
        k.contact = {
          email: lead.email,
          telegram: lead.telegram,
          phone: lead.phone,
        };
      const lines = new Set(lead.matches.map((m) => m.line));
      for (const u of logs) {
        const o = u.entry.offer;
        if (!o) continue;
        k.terms ||= [o.delivery, o.payment].filter(Boolean).join(" · ");
        if (r.research?.items[o.line - 1]?.name !== o.item)
          k.items.push({
            reference: r.reference,
            keys: [supplierKey(o.item)],
          });
      }
      for (const n of lines) {
        const item = r.research?.items[n - 1];
        if (item)
          k.items.push({ reference: r.reference, keys: itemKeys(item) });
      }
    }
  }
  for (const s of book) {
    const key = supplierKey(s.supplier);
    const { email, telegram, phone } = s;
    const priced = s.sells.filter((g) => g.price);
    const before = known.get(key);
    const items = s.sells.filter((g) => g.how !== "no").map((g) => ({
      reference: "",
      keys: [g.item, g.khmer ?? "", ...g.terms].map(supplierKey).filter(Boolean),
    }));
    known.set(key, {
      supplier: s.supplier,
      // A price is a reply.
      asked: priced.length ? 1 : 0,
      replied: priced.length ? 1 : 0,
      days: null,
      terms: priced[0] ? lastPrice(priced[0].price!) : "",
      papers: 0,
      waits: [],
      ...before,
      contact:
        before && Object.values(before.contact).some(Boolean)
          ? before.contact
          : { email, telegram, phone },
      items: [...(before?.items ?? []), ...items],
    });
  }
  for (const [key, k] of known) {
    const waits = k.waits.sort((a, b) => a - b);
    const mid = Math.floor(waits.length / 2);
    if (waits.length)
      k.days =
        waits.length % 2 ? waits[mid] : (waits[mid - 1] + waits[mid]) / 2;
    k.papers = papers(sorted, key).filter((p) => p.files.length).length;
  }
  return known as Map<string, Known>;
}

export function memoryText(k?: Known) {
  if (!k) return "";
  const days =
    k.days === null
      ? ""
      : k.days < 1
        ? "usually within a day"
        : "usually in " +
          Math.round(k.days) +
          (Math.round(k.days) === 1 ? " day" : " days");
  return [
    k.asked
      ? "Replied to " +
        k.replied +
        " of " +
        k.asked +
        (k.asked === 1 ? " request" : " requests")
      : "No reply history yet",
    days,
    k.papers && k.papers + (k.papers === 1 ? " paper" : " papers") + " on file",
    k.terms && "Last terms: " + k.terms,
  ]
    .filter(Boolean)
    .join(" · ");
}

// Suppliers from earlier requests for the same goods, best repliers first.
// They come back as leads so the usual message drafts work for them.
export function savedLeads(
  r: Inquiry,
  known: Map<string, Known>,
  updates: Update[],
) {
  const here = leadsFor(r, updates);
  const wanted = r.research?.items.map(itemKeys) ?? [];
  return [...known]
    .flatMap(([key, k]) => {
      if (here.get(key)?.matches.length) return [];
      const past = k.items.filter((i) => i.reference !== r.reference);
      const lines = wanted.flatMap((keys, n) =>
        past.some((i) => i.keys.some((x) => keys.some((y) => sameGoods(x, y))))
          ? [n + 1]
          : [],
      );
      if (!lines.length) return [];
      const logged = here.get(key);
      const lead: Lead = {
        ...logged,
        supplier: k.supplier,
        ...(logged?.email || logged?.telegram || logged?.phone
          ? {
              email: logged.email,
              telegram: logged.telegram,
              phone: logged.phone,
            }
          : k.contact),
        matches: lines.map(blankMatch),
      };
      return [{ lead, known: k }];
    })
    .sort(
      (a, b) =>
        b.known.replied - a.known.replied ||
        a.known.asked - b.known.asked ||
        b.known.papers - a.known.papers,
    );
}

// 3. Who owes us an answer, and what is missing?

export const followUpStates = [
  "Follow up now",
  "Your turn",
  "Waiting",
  "Complete",
  "Declined",
] as const;

// Name the place, because the first message leaves it out.
function deliveryAsk(
  list: (lang: Language) => ReturnType<typeof goods>,
  delivery: string,
): Text {
  const to = (lang: Language) => {
    const all = list(lang);
    const places = all.length === 1 && all[0].places;
    return places
      ? places.map((p) => [p.name, p.quantity ?? "?"].join(" ")).join(" · ")
      : delivery;
  };
  const [en, km] = [to("en"), to("km")];
  return {
    en: "Delivery cost and number of days" + (en && ", to: " + en),
    km: "ថ្លៃដឹក និងចំនួនថ្ងៃ" + (km && " ទៅ៖ " + km),
  };
}

export function followUps(
  r: Inquiry,
  updates: Update[],
  now = Date.now(),
  leads = leadsFor(r, updates),
) {
  const mine = newest(updates.filter((u) => u.reference === r.reference));
  const lines = shortlist(r, updates, now);
  const { brief } = readiness(r, updates);
  const groups = new Map<string, Update[]>();
  for (const u of mine) {
    if (isBuyerEntry(u.entry)) continue;
    const key = supplierKey(u.entry.supplier);
    groups.set(key, [...(groups.get(key) ?? []), u]);
  }
  return [...groups]
    .flatMap(([key, logs]) => {
      const talk = conversation(logs);
      if (talk.lastAsk === null && talk.lastReply === null) return [];
      const supplier = logs[0].entry.supplier;
      const lead = leads.get(key);
      const wants = (line: number) =>
        !!lead?.matches.some((m) => m.line === line);
      const offers = lines.flatMap(({ item, rows }) =>
        rows
          .filter(
            (x) =>
              supplierKey(x.supplier) === key &&
              wants(x.offer.line) &&
              !x.offer.out,
          )
          .map((x) => ({ ...x, item })),
      );
      const wanted = [...new Set(lead?.matches.map((m) => m.line))].map(
        (n) => lines[n - 1].item,
      );
      const list = (lang: Language) =>
        goods(wanted, lang, placesFor(r, updates));
      // Name the models whose price is only spoken.
      const spoken = offers
        .flatMap((x) => (!x.offer.written && x.offer.model) || [])
        .join(", ");
      const all: Gap[] = offers.length
        ? offers
            .flatMap((o) => o.gaps)
            .map((g) =>
              g.en === "Delivery unknown"
                ? { ...g, ask: deliveryAsk(list, brief.delivery) }
                : g.en === "Price not in writing" && g.ask && spoken
                  ? {
                      ...g,
                      ask: {
                        en: g.ask.en + " (" + spoken + ")",
                        km: g.ask.km + " (" + spoken + ")",
                      },
                    }
                  : g,
            )
        : [
            { en: "Price", km: "តម្លៃ" },
            ...paperGaps(
              paperHistory(r.reference, updates, supplier),
              supplier,
              today(now),
              !!onRegister(r, updates, supplier),
              brief.anyShop,
            ),
          ];
      const missing = [...new Map(all.map((g) => [g.en, g])).values()];
      const latest = logs.find((u) => isAsk(u.entry) || isReply(u.entry))!;
      const answered =
        talk.lastReply !== null && talk.lastReply >= (talk.lastAsk ?? 0);
      const state: (typeof followUpStates)[number] =
        latest.entry.stage === "Declined"
          ? "Declined"
          : // Done when nothing is left to ask, even if a paper is unseen.
            offers.length && !missing.some((g) => g.ask)
            ? "Complete"
            : answered
              ? "Your turn"
              : now - talk.lastAsk! >= followUpDays * day
                ? "Follow up now"
                : "Waiting";
      // Worth asking with the rest, but not a reason to write again.
      const unseen = offers.filter((x) => !x.photo);
      const which = [...new Set(unseen.map((x) => x.offer.model ?? ""))]
        .filter(Boolean)
        .join(", ");
      if (unseen.length && state !== "Complete")
        missing.push({
          en: "Photo",
          km: "រូបភាព",
          goods: true,
          ask: {
            en: "A photo of the exact goods" + (which && " (" + which + ")"),
            km: "រូបថតទំនិញពិតប្រាកដ" + (which && " (" + which + ")"),
          },
        });
      return [
        {
          supplier,
          state,
          missing,
          offers,
          list,
          logos: logosFor(r, updates, supplier).all,
          brief,
          since: answered ? talk.lastReply! : talk.lastAsk!,
          answered,
        },
      ];
    })
    .sort(
      (a, b) =>
        followUpStates.indexOf(a.state) - followUpStates.indexOf(b.state) ||
        a.since - b.since,
    );
}
export type FollowUp = ReturnType<typeof followUps>[number];

// Until a price arrives, ask only for the price. Then ask for the rest at once.
export function followUpMessage(f: FollowUp, lang: Language) {
  const km = lang === "km";
  if (!f.offers.length)
    return f.list(lang).length
      ? priceReminder(f.list(lang), lang, f.answered, f.logos)
      : "";
  const ask = (gaps: Gap[]) => gaps.flatMap((g) => g.ask?.[lang] ?? []);
  // A long list gets no answer. While it is open whether the goods fit, ask
  // only that, a photo and the typed price. Terms and papers come next.
  const goodsOpen = f.offers.some((o) => o.gaps.some((g) => g.goods));
  const missing = goodsOpen
    ? f.missing.filter((g) => g.goods || g.en === "Price not in writing")
    : f.missing;
  const papers = ask(missing.filter((g) => g.paper));
  const asks = [
    ...ask(missing.filter((g) => !g.paper)),
    ...(papers.length
      ? [(km ? "រូបថតវិញ្ញាបនបត្រ៖ " : "Certificate photos: ") + papers.join(", ")]
      : []),
  ];
  if (!asks.length) return "";
  const terms = (
    [
      ["Needed by", "ត្រូវការត្រឹម", f.brief.neededBy],
      ["Payment", "ការទូទាត់", f.brief.payment],
      ["Invoice to", "ចេញវិក្កយបត្រជូន", f.brief.invoice],
    ] as const
  ).flatMap(([en, kh, value]) =>
    value && !goodsOpen ? [km ? kh + "៖ " + value : en + ": " + value] : [],
  );
  return [
    km
      ? "អរគុណបងសម្រាប់តម្លៃ! សូមជួយប្រាប់បន្ថែម៖"
      : "Thank you for the price! Could you also tell us:",
    ...asks.map((a, n) => n + 1 + ". " + a),
    ...(terms.length
      ? ["", km ? "អ្នកទិញស្នើ៖" : "The buyer asks for:", ...terms]
      : []),
    "",
    km
      ? "នេះមិនទាន់ជាការបញ្ជាទិញទេ។ អរគុណបង!"
      : "This is not an order yet. Thank you!",
  ].join("\n");
}

// 4. The one supplier list the desk works from, and the next message to send.

export const deskGroups = [
  { title: "Needs you", states: ["Your turn", "Follow up now"] },
  { title: "Not asked yet", states: ["Not asked"] },
  { title: "Waiting for a reply", states: ["Waiting"] },
  { title: "Complete", states: ["Complete"] },
  { title: "Cannot supply", states: ["Declined"] },
  { title: "Not a great fit", states: ["Not a fit"] },
  { title: "Closed", states: ["Closed"] },
];
// Ruled out by the owner, with one press to undo.
export const isOff = (s: Pick<DeskSupplier, "state">) =>
  s.state === "Closed" || s.state === "Not a fit";

export function deskSuppliers(
  r: Inquiry,
  updates: Update[],
  known: Map<string, Known>,
  now = Date.now(),
) {
  const leads = leadsFor(r, updates);
  for (const { lead } of savedLeads(r, known, updates))
    if (!closure(updates, lead.supplier))
      leads.set(supplierKey(lead.supplier), lead);
  const talks = new Map(
    followUps(r, updates, now, leads).map((f) => [supplierKey(f.supplier), f]),
  );
  const found = rankedLeads([...leads.values()], 0);
  const rows = [...leads].map(([key, lead]) => {
    const correction = correctionFor(updates, key);
    const talk = talks.get(key);
    return {
      key,
      supplier: lead.supplier,
      lead,
      lines: [...new Set(lead.matches.map((m) => m.line))],
      known: known.get(key),
      correction,
      standing:
        (correction?.entry ?? lead).registration?.status ??
        ("unchecked" as const),
      vat: vatOutlook(
        lead,
        correction?.entry.registration,
        papers(paperHistory(r.reference, updates, key), key).find(
          (p) => p.kind === "VAT",
        )?.paper,
      ),
      talk,
      state: closure(updates, key)
        ? ("Closed" as const)
        : misfit(updates, r.reference, key)
          ? ("Not a fit" as const)
          : (talk?.state ?? ("Not asked" as const)),
    };
  });
  type Row = (typeof rows)[number];
  // First the people who have answered before, then checked registrations,
  // then the strongest evidence that they sell the item.
  const rank = (x: Row) => [
    -(x.known?.replied ?? 0),
    ["confirmed", "likely", "unchecked", "not found"].indexOf(x.standing),
    found.indexOf(x.lead),
  ];
  return rows.sort((a, b) => {
    if (a.talk || b.talk)
      return a.talk && b.talk ? a.talk.since - b.talk.since : 0;
    const [x, y] = [rank(a), rank(b)];
    return x.map((v, i) => v - y[i]).find(Boolean) ?? 0;
  });
}
export type DeskSupplier = ReturnType<typeof deskSuppliers>[number];

// Items this supplier once had here that the owner took off, to put back.
export function droppedLines(r: Inquiry, updates: Update[], s: DeskSupplier) {
  const names = updates
    .filter(
      (u) =>
        u.reference === r.reference && supplierKey(u.entry.supplier) === s.key,
    )
    .flatMap(({ entry: e }) =>
      e.stage === "Match" ? e.items! : (e.offer?.item ?? []),
    );
  const found = r.research?.leads.find(
    (l) => supplierKey(l.supplier) === s.key,
  );
  return (r.research?.items ?? []).flatMap((item, n) =>
    !s.lines.includes(n + 1) &&
    (names.includes(item.name) || found?.matches.some((m) => m.line === n + 1))
      ? [n + 1]
      : [],
  );
}

// The same supplier with only some of its items, for a message about those.
export function onlyLines(
  r: Inquiry,
  updates: Update[],
  s: DeskSupplier,
  lines: number[],
  now = Date.now(),
): DeskSupplier {
  const lead = {
    ...s.lead,
    matches: s.lead.matches.filter((m) => lines.includes(m.line)),
  };
  return {
    ...s,
    lead,
    lines,
    talk:
      s.talk &&
      followUps(r, updates, now, new Map([[s.key, lead]])).find(
        (f) => supplierKey(f.supplier) === s.key,
      ),
  };
}

export const messageKinds = {
  quote: "Ask for a price",
  follow: "Ask for what is missing",
  confirm: "Confirm the price in writing",
};
export type MessageKind = keyof typeof messageKinds;

// A short price question first. Everything after that is a follow-up, which
// knows whether a price has arrived.
export const nextMessage = (s: DeskSupplier): MessageKind =>
  s.talk ? "follow" : "quote";

export function messageText(
  kind: MessageKind,
  r: Inquiry,
  updates: Update[],
  s: DeskSupplier,
  lang: Language,
) {
  const items = r.research?.items ?? [];
  if (kind === "follow") return s.talk ? followUpMessage(s.talk, lang) : "";
  if (kind === "confirm")
    return s.talk?.offers.some((o) => !o.offer.written)
      ? confirmation(s.talk, lang)
      : "";
  if (!s.lines.length) return "";
  return draftInquiry(s.lead, items, lang, {
    logos: logosFor(r, updates, s.supplier).all,
    places: placesFor(r, updates),
    pictures: !!r.research?.photos?.some((p) => s.lines.includes(p.line)),
  });
}

const vatText: Record<NonNullable<Entry["offer"]>["vat"], Text> = {
  Included: { en: "VAT included", km: "រួមបញ្ចូល VAT" },
  "Not included": { en: "VAT not included", km: "មិនរួមបញ្ចូល VAT" },
  "Not charged": { en: "No VAT charged", km: "មិនគិត VAT" },
  Unknown: { en: "VAT not confirmed", km: "មិនទាន់បញ្ជាក់អំពី VAT" },
};
const offerText = (f: FollowUp["offers"][number], lang: Language) => {
  const { offer: o, item } = f;
  const km = lang === "km" ? item.khmer : undefined;
  return [
    o.model,
    ...readFacts(o.facts).map((x) => x.name + ": " + x.value),
    o.quantity +
      " " +
      (km?.unit ?? o.unit) +
      " × " +
      money(o.unitPrice, o.currency) +
      " = " +
      money(o.unitPrice * o.quantity, o.currency),
    vatText[o.vat][lang],
    o.delivery,
    o.payment,
    o.validUntil &&
      (lang === "km" ? "មានសុពលភាពដល់ " : "Valid until ") + o.validUntil,
  ]
    .filter(Boolean)
    .join(" · ");
};
const itemName = (i: Research["items"][number], lang: Language) =>
  (lang === "km" && i.khmer?.name) || i.name;

// Turns a chat agreement into an email the supplier can answer with one word.
export function confirmation(f: FollowUp, lang: Language) {
  if (!f.offers.length) return "";
  const km = lang === "km";
  return [
    greeting(f.supplier, lang),
    km
      ? "នេះជាសេចក្តីសង្ខេបនៃតម្លៃដែលអ្នកបានផ្តល់ជូនយើង៖"
      : "This is our record of the prices you gave us:",
    f.offers
      .map((o) => "• " + itemName(o.item, lang) + "\n  " + offerText(o, lang))
      .join("\n"),
    km
      ? "បើត្រឹមត្រូវ សូមឆ្លើយតបអ៊ីមែលនេះថា «បញ្ជាក់»។ បើមានអ្វីខុស សូមកែតម្រូវ។ នេះមិនមែនជាការបញ្ជាទិញទេ។ សូមអរគុណ!"
      : "If this is correct, please reply “Confirmed” to this email. If anything is wrong, please correct it. This is not an order. Thank you!",
  ].join("\n\n");
}

// The buyer's email record. Same rule as the buyer document, and never private
// notes.
export function buyerRecord(
  r: Inquiry,
  updates: Update[],
  lang: Language,
  now = Date.now(),
) {
  const km = lang === "km";
  const sections = shortlist(r, updates, now).flatMap(({ item, rows }, n) => {
    const shown = buyerOptions(rows, n);
    if (!shown.length) return [];
    return [
      [
        n + 1 + ". " + itemName(item, lang),
        ...shown.map(
          (x) =>
            x.code +
            ". " +
            x.supplier +
            ": " +
            offerText({ ...x, item }, lang) +
            (km ? " · កត់ត្រា " : " · Recorded ") +
            x.on +
            (x.offer.pick
              ? (km ? " · យើងណែនាំ៖ " : " · Our suggestion: ") + x.offer.pick
              : "") +
            (x.offer.differs
              ? (km ? " · ខុសពីសំណើ៖ " : " · Differs: ") + x.offer.differs
              : "") +
            (x.gaps.length
              ? (km ? " · នៅខ្វះ៖ " : " · Still open: ") +
                x.gaps.map((g) => g[lang]).join(", ")
              : ""),
        ),
      ].join("\n"),
    ];
  });
  if (!sections.length) return "";
  return [
    r.reference === "EXAMPLE" ? "SAMPLE ONLY · Fictional quotes" : "",
    greeting(r.name, lang),
    (km
      ? "នេះជាកំណត់ត្រាតម្លៃជាលាយលក្ខណ៍អក្សរពីអ្នកផ្គត់ផ្គង់ សម្រាប់សំណើ "
      : "Here is the record of suppliers' written offers for ") +
      r.reference +
      (km ? "៖" : ":"),
    ...sections,
    km
      ? "ដើម្បីជ្រើសរើស សូមឆ្លើយតបជាមួយលេខកូដជម្រើស ដូចជា 1A។"
      : "To choose, reply with the option code, such as 1A.",
    km
      ? "សូមបញ្ជាក់លក្ខខណ្ឌជាមួយអ្នកផ្គត់ផ្គង់មុនពេលបញ្ជាទិញ។ មិនទាន់មានការបញ្ជាទិញទេ។"
      : "Please confirm terms with the supplier before ordering. No order has been placed.",
    "Keoyet",
  ]
    .filter(Boolean)
    .join("\n\n");
}
