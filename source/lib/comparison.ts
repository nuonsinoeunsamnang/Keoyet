import type { L } from "../app/site";
export type SampleOffer = {
  id: string;
  stock: number;
  unit: number;
  shipping: number | null;
  mocChecked: boolean;
  patent: "2026" | "missing";
  invoice: "vat" | "commercial" | "unknown";
  payment: "net15" | "deposit50" | "unknown";
  quoteAttached: boolean;
};
export const offers: SampleOffer[] = [
  {
    id: "A",
    stock: 40,
    unit: 130,
    shipping: 0,
    mocChecked: true,
    patent: "2026",
    invoice: "vat",
    payment: "net15",
    quoteAttached: true,
  },
  {
    id: "B",
    stock: 40,
    unit: 122,
    shipping: 160,
    mocChecked: true,
    patent: "2026",
    invoice: "commercial",
    payment: "deposit50",
    quoteAttached: true,
  },
  {
    id: "C",
    stock: 12,
    unit: 115,
    shipping: null,
    mocChecked: true,
    patent: "missing",
    invoice: "unknown",
    payment: "unknown",
    quoteAttached: false,
  },
];
export const total = (o: SampleOffer) =>
  o.shipping === null || o.stock < 40 ? null : o.unit * 40 + o.shipping;
export const name = (l: L, id: string) => l("Supplier ", "អ្នកផ្គត់ផ្គង់ ") + id;
