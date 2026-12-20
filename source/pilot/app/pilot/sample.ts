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
        terms: ["water dispenser", "ម៉ាស៊ីនទឹកក្តៅទឹកត្រជាក់"],
      },
    ],
    leads: [
      {
        supplier: "Supplier A",
        telegram: null,
        email: null,
        matches: [
          {
            line: 1,
            url: "https://example.org/",
            listing: "Practice example only. No real listing.",
            check: "Can we pay after delivery?",
            checkKm: "តើយើងអាចទូទាត់ប្រាក់ក្រោយពេលទទួលទំនិញបានទេ?",
          },
        ],
      },
    ],
    questions: ["What type of dispenser is needed?"],
  },
  checkedAt: "2026-12-19T04:00:00Z",
  neededBy: null,
  description:
    "40 water dispensers. Confirm stock, delivery, warranty and payment after delivery.",
};
export const examples: Update[] = [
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
