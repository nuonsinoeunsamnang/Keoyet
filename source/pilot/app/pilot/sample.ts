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
