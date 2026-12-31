import { AlertTriangle, Check, Circle } from "lucide-react";
import type { L } from "./site";
import { offers, total, name } from "../lib/comparison";

const usd = (n: number) => "$" + n.toLocaleString("en-US");

// Example of what a buyer receives. Suppliers, prices, and photo are made up.
export function Shortlist({ l }: { l: L }) {
  return (
    <figure className="sheet">
      <div className="sheet-before" aria-hidden="true">
        <span className="sheet-chip">{l("List", "បញ្ជី")}</span>
        <span className="sheet-chip">{l("Photo", "រូបថត")}</span>
        <span className="sheet-chip">{l("Voice", "សារសំឡេង")}</span>
        <span className="sheet-arrow">→ {l("One file", "ឯកសារមួយ")}</span>
      </div>
      <figcaption className="sheet-head">
        <img
          className="sheet-thumb"
          src="/sample-dispenser.jpg"
          width="68"
          height="68"
          alt=""
        />
        <div>
          <strong>
            {l("40 water dispensers", "ម៉ាស៊ីនទឹកក្តៅទឹកត្រជាក់ 40 គ្រឿង")}
          </strong>
          <span>{l("Delivered to Phnom Penh", "ដឹកដល់ភ្នំពេញ")}</span>
        </div>
      </figcaption>
      <ul className="sheet-rows">
        {offers.map((o) => {
          const sum = total(o);
          return (
            <li key={o.id}>
              <div className="offer">
                <strong>{name(l, o.id)}</strong>
                <b className={sum === null ? "gap" : ""}>
                  {sum === null
                    ? l(`Only ${o.stock} left`, `សល់ ${o.stock}`)
                    : usd(sum)}
                </b>
              </div>
              <div className="papers">
                <span className="pill pill-ok">
                  <Check aria-hidden="true" />
                  {l("Registered", "ចុះបញ្ជីរួច")}
                </span>
                {o.patent === "2026" ? (
                  <span className="pill pill-ok">
                    <Check aria-hidden="true" />
                    {l("2026 tax", "ប៉ាតង់ 2026")}
                  </span>
                ) : (
                  <span className="pill pill-off">
                    <Circle aria-hidden="true" />
                    {l("Tax paper not sent", "មិនទាន់ផ្ញើប៉ាតង់")}
                  </span>
                )}
                {o.invoice === "vat" ? (
                  <span className="pill pill-ok">
                    <Check aria-hidden="true" />
                    {l("VAT", "មាន VAT")}
                  </span>
                ) : o.invoice === "commercial" ? (
                  <span className="pill pill-warn">
                    <AlertTriangle aria-hidden="true" />
                    {l("No VAT", "គ្មាន VAT")}
                  </span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="sheet-foot">
        <span>{l("Sample only (made up)", "គំរូប៉ុណ្ណោះ (ប្រឌិត)")}</span>
        <span>{l("Shows seen & missing", "បង្ហាញឯកសារឃើញ និងខ្វះ")}</span>
      </p>
    </figure>
  );
}
