import type { L } from "../app/site";

export type SampleOffer = {
  id: string;
  en: string;
  km: string;
  stock: number;
  unit: number;
  registered: boolean;
  tax2026: boolean;
  vat: "yes" | "no" | "unknown";
};

export const wantedQty = 30;

export const offers: SampleOffer[] = [
  {
    id: "A",
    en: "Shop A",
    km: "ហាង ក",
    stock: 30,
    unit: 55,
    registered: true,
    tax2026: true,
    vat: "yes",
  },
  {
    id: "B",
    en: "Shop B",
    km: "ហាង ខ",
    stock: 30,
    unit: 52.6666667,
    registered: true,
    tax2026: true,
    vat: "no",
  },
  {
    id: "C",
    en: "Shop C",
    km: "ហាង គ",
    stock: 12,
    unit: 49,
    registered: true,
    tax2026: false,
    vat: "unknown",
  },
];

export const total = (o: SampleOffer) =>
  o.stock < wantedQty ? null : Math.round(o.unit * wantedQty);
export const name = (l: L, o: SampleOffer) => l(o.en, o.km);
