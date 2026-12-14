import type { L } from "../app/site";
export const offers = [
  { id: "A", stock: 40, unit: 130, shipping: 0, days: 2 },
  { id: "B", stock: 40, unit: 128, shipping: 160, days: 4 },
  { id: "C", stock: 12, unit: 115, shipping: null, days: null },
];
export const total = (o: (typeof offers)[number]) =>
  o.shipping === null || o.stock < 40 ? null : o.unit * 40 + o.shipping;
export const name = (l: L, id: string) => l("Supplier ", "អ្នកផ្គត់ផ្គង់ ") + id;
