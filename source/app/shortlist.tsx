import { AlertTriangle, Check, Clock3 } from "lucide-react";
import type { L } from "./site";
import { offers, total, name } from "../lib/comparison";

const usd = (n: number) => "$" + n.toLocaleString("en-US");

// Example of what a buyer receives. Shops and prices are made up.
export function Shortlist({ l }: { l: L }) {
  return (
    <figure className="sheet">
      <figcaption>
        <strong>{l("Example (made up)", "គំរូ (ប្រឌិត)")}</strong>
        <span>
          {l("30 office chairs · Phnom Penh", "កៅអីការិយាល័យ ៣០ · ភ្នំពេញ")}
        </span>
      </figcaption>
      <ul>
        {offers.map((o) => {
          const sum = total(o);
          return (
            <li key={o.id}>
              <div className="offer">
                <strong>{name(l, o)}</strong>
                <b className={sum === null ? "gap" : ""}>
                  {sum === null
                    ? l(`Only ${o.stock} left`, "សល់ ១២")
                    : usd(sum)}
                </b>
              </div>
              <div className="papers">
                {o.registered && (
                  <span>
                    <Check aria-hidden="true" />
                    {l("Registered", "ចុះបញ្ជីរួច")}
                  </span>
                )}
                {o.tax2026 ? (
                  <span>
                    <Check aria-hidden="true" />
                    {l("2026 tax", "ប៉ាតង់ ២០២៦")}
                  </span>
                ) : (
                  <span className="gap">
                    <Clock3 aria-hidden="true" />
                    {l("Tax paper missing", "ខ្វះប៉ាតង់")}
                  </span>
                )}
                {o.vat === "yes" ? (
                  <span>
                    <Check aria-hidden="true" />
                    {l("VAT invoice", "មាន VAT")}
                  </span>
                ) : o.vat === "no" ? (
                  <span className="warn">
                    <AlertTriangle aria-hidden="true" />
                    {l("No VAT", "គ្មាន VAT")}
                  </span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </figure>
  );
}
