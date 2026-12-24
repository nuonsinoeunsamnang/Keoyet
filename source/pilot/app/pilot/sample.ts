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
          specs:
            "សូមបញ្ជាក់ចំនួនក្នុងស្តុក ការដឹកជញ្ជូន ការធានា និងការទូទាត់ក្រោយពេលដឹកជញ្ជូន។",
        },
        quantity: 40,
        unit: "units",
        specs: "Confirm stock, delivery, warranty and payment after delivery.",
        evidence: "Practice request",
        categories: ["Appliance shops", "Office equipment dealers"],
        terms: ["water dispenser", "ម៉ាស៊ីនទឹកក្តៅទឹកត្រជាក់"],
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
    ],
    questions: [],
  },
  checkedAt: "2026-12-19T04:00:00Z",
  neededBy: null,
  description:
    "40 water dispensers. Confirm stock, delivery, warranty and payment after delivery.",
};
export const examples: Update[] = [
  ...[
    [
      "Supplier C",
      "5360",
      "$134 each · Delivery in 3 days · 12-month warranty",
    ],
    ["Supplier D", "5440", "$136 each · Delivery tomorrow · 24-month warranty"],
  ].map(([supplier, total, terms]) => ({
    id: supplier,
    reference: "EXAMPLE",
    created: "2026-12-19T05:05:00Z",
    entry: {
      supplier,
      stage: "For review" as const,
      verified: true,
      total,
      terms: terms + " · VAT and delivery included · Pay on delivery",
      note: "Fictional full-order offer for all 40 units.",
      next: "",
    },
  })),
  {
    id: "a",
    reference: "EXAMPLE",
    created: "2026-12-19T04:50:00Z",
    entry: {
      supplier: "Supplier A",
      stage: "Payment conflict",
      total: "5200",
      verified: false,
      note: "Example · $130 per unit for 40. Prepayment required.",
      next: "Could you accept payment after delivery at $130 per unit for all 40?",
    },
  },
  {
    id: "b",
    reference: "EXAMPLE",
    created: "2026-12-19T04:20:00Z",
    entry: {
      supplier: "Supplier B",
      stage: "Needs details",
      total: "",
      verified: false,
      note: "Example · $155 reduced to $140 per unit. Full stock and delivery cost are unconfirmed.",
      next: "Can you confirm all 40 units at $140 each and quote delivery to Phnom Penh?",
    },
  },
];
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
