import { Check, Clock3 } from "lucide-react";
import type { L } from "./site";
import { offers, total, name } from "../lib/comparison";

const usd = (n: number) => "$" + n.toLocaleString("en-US");

// The example of what a buyer receives. Suppliers and prices are invented.
export function Shortlist({ l }: { l: L }) {
  const papers = [
    ["registration", l("Registration", "ការចុះបញ្ជី")],
    ["patent", l("Patent tax", "ប៉ាតង់")],
    ["vat", l("VAT", "អាករ VAT")],
  ];
  return (
    <figure className="sheet">
      <figcaption>
        <strong>{l("40 water dispensers", "ម៉ាស៊ីនទឹកក្តៅទឹកត្រជាក់ ៤០ គ្រឿង")}</strong>
        <span>{l("Delivered to Phnom Penh", "ដឹកដល់ភ្នំពេញ")}</span>
      </figcaption>
      <ul>
        {offers.map((o) => {
          const sum = total(o);
          return (
            <li key={o.id}>
              <div className="offer">
                <strong>{name(l, o.id)}</strong>
                <b className={sum === null ? "gap" : ""}>
                  {sum === null
                    ? l(`Only ${o.stock} in stock`, "មានតែ ១២ គ្រឿង")
                    : usd(sum)}
                </b>
              </div>
              <div className="papers">
                {papers.map(([id, label]) =>
                  o.missing === id ? (
                    <span className="gap" key={id}>
                      <Clock3 aria-hidden="true" />
                      {label}: {l("not received", "មិនទាន់ទទួល")}
                    </span>
                  ) : (
                    <span key={id}>
                      <Check aria-hidden="true" />
                      {label}
                    </span>
                  ),
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <p>
        {l(
          "Example only. A tick means the supplier sent the paper.",
          "គំរូប៉ុណ្ណោះ។ សញ្ញា ✓ មានន័យថាអ្នកផ្គត់ផ្គង់បានផ្ញើឯកសារនោះមក។",
        )}
      </p>
    </figure>
  );
}
