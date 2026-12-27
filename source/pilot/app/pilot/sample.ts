import type { Inquiry, Update } from "@/lib/pilot";
export const sample: Inquiry = {
  reference: "EXAMPLE",
  name: "Practice buyer",
  organization: "Pilot rehearsal",
  contact: "No messages sent",
  receivedAt: "2026-12-19 04:00:00",
  status: "new",
  locale: "en",
  files: [],
  delivery: "Phnom Penh",
  research: {
    items: [
      {
        name: "Water dispensers",
        khmer: {
          name: "ម៉ាស៊ីនទឹកក្តៅទឹកត្រជាក់",
          unit: "គ្រឿង",
          specs: "សូមបញ្ជាក់ចំនួនក្នុងស្តុក ការដឹកជញ្ជូន ការធានា និងការទូទាត់ក្រោយពេលដឹកជញ្ជូន។",
        },
        quantity: 40,
        unit: "units",
        specs: "Confirm stock, delivery, warranty and payment after delivery.",
        evidence: "Practice request",
        categories: ["Appliance shops", "Office equipment dealers"],
        terms: ["water dispenser", "ម៉ាស៊ីនទឹកក្តៅទឹកត្រជាក់"],
      },
      {
        name: "Steel water bottle, printed",
        khmer: { name: "ដបទឹកអ៊ីណុក មានបោះពុម្ព", unit: "ដប", specs: "១ លីត្រ" },
        quantity: 60,
        unit: "units",
        specs: "1 L",
        evidence: "Practice request",
        terms: ["printed steel bottle"],
      },
      {
        name: "Rain poncho",
        khmer: { name: "អាវភ្លៀងប៉ុងចូ", unit: "គ្រឿង", specs: "ក្រាស់" },
        quantity: 60,
        unit: "units",
        specs: "Heavy duty",
        evidence: "Practice request",
        terms: ["rain poncho"],
      },
    ],
    leads: [
      {
        supplier: "Supplier A",
        telegram: "@practice_only",
        email: "shop@example.test",
        registration: {
          status: "confirmed",
          number: "00000000",
          name: "PRACTICE COMPANY CO., LTD.",
          url: "https://example.org/",
          basis: ["phone"],
          checkedOn: "2026-12-19",
        },
        matches: [
          {
            line: 1,
            basis: "shop",
            url: "https://example.org/",
            listing: "Practice example only. No real listing.",
            check: "Can we pay after delivery?",
            checkKm: "តើយើងអាចទូទាត់ប្រាក់ក្រោយពេលទទួលទំនិញបានទេ?",
          },
        ],
      },
      ...["Supplier E", "Supplier F"].map((supplier, n) => ({
        supplier,
        telegram: n ? "@practice_only_3" : null,
        email: null,
        // Found on a map: a phone number and nothing else.
        phone: n ? null : "+85510000000",
        matches: [
          {
            line: 1,
            basis: n ? ("shop" as const) : ("product" as const),
            url: "https://example.org/",
            listing: "Practice example only. No real listing.",
            check: "Is there a 12-month warranty?",
            checkKm: "តើមានការធានា ១២ ខែទេ?",
          },
        ],
      })),
      {
        supplier: "Supplier G",
        telegram: "@practice_only_4",
        email: null,
        matches: [2, 3].map((line) => ({
          line,
          basis: "shop" as const,
          url: "https://example.org/",
          listing: "Practice example only. No real listing.",
          check: "Do you print logos?",
          checkKm: "តើមានបោះពុម្ពឡូហ្គោទេ?",
        })),
      },
    ],
    questions: [],
  },
  checkedAt: "2026-12-19T04:00:00Z",
  neededBy: null,
  description:
    "40 water dispensers, 60 printed steel bottles and 60 rain ponchos. Confirm stock, delivery, warranty and payment after delivery.",
};
export const examples: Update[] = (
  [
    ["Supplier A", "$130 each for 40. We need full payment first."],
    ["Supplier B", "$155, reduced to $140 each. We will check stock."],
  ] as const
).map(([supplier, note]) => ({
  id: supplier,
  reference: "EXAMPLE",
  created: "2026-12-19T04:50:00Z",
  entry: {
    supplier,
    stage: "Needs details",
    total: "",
    verified: false,
    note,
    next: "",
  },
}));
// Papers and per-item offers for the practice shortlist.
const year = new Date(Date.now() + 7 * 3600000).getUTCFullYear();
const record = (id: string, supplier: string, entry: object): Update => ({
  id,
  reference: "EXAMPLE",
  created: "2026-12-19T05:10:00Z",
  entry: {
    supplier,
    total: "",
    verified: false,
    next: "",
    note: "Fictional record",
    ...entry,
  } as Update["entry"],
});
const files = [{ name: "practice-certificate.pdf", bytes: 1, path: "" }];
for (const [supplier, unitPrice, delivery] of [
  ["Supplier C", 134, "3 days, included"],
  ["Supplier D", 136, "Next day, included"],
] as const)
  examples.push(
    record(supplier + "-registration", supplier, {
      stage: "Paper",
      paper: { kind: "Registration", status: "Received" },
      files,
    }),
    record(supplier + "-patent", supplier, {
      stage: "Paper",
      paper: { kind: "Patent tax", status: "Received", year },
      files,
    }),
    record(supplier + "-vat", supplier, {
      stage: "Paper",
      paper: { kind: "VAT", status: "Received" },
      files,
    }),
    record(supplier + "-offer", supplier, {
      stage: "Offer",
      offer: {
        line: 1,
        item: "Water dispensers",
        quantity: 40,
        unit: "units",
        unitPrice,
        currency: "USD",
        vat: "Included",
        delivery,
        payment: "Pay on delivery",
        written: true,
      },
    }),
  );
