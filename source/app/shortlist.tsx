import { AlertTriangle, Check, Clock3, FileText } from "lucide-react";
import type { L } from "./site";
import { offers, total, name } from "../lib/comparison";

const usd = (n: number) => "$" + n.toLocaleString("en-US");

// Example of what a buyer receives. Suppliers and prices are invented.
export function Shortlist({ l }: { l: L }) {
  return (
    <figure className="sheet">
      <figcaption>
        <strong>{l("40 water dispensers", "ម៉ាស៊ីនទឹកក្តៅទឹកត្រជាក់ ៤០ គ្រឿង")}</strong>
        <span>{l("Delivered to Phnom Penh", "ដឹកដល់ភ្នំពេញ")}</span>
      </figcaption>
      <ul>
        {offers.map((o) => {
          const sum = total(o);
          const term =
            o.payment === "net15"
              ? l("Incl. delivery · Net 15", "រួមថ្លៃដឹក · ទូទាត់ ១៥ ថ្ងៃ")
              : o.payment === "deposit50"
                ? l("Incl. delivery · 50% deposit", "រួមថ្លៃដឹក · កក់ ៥០%")
                : l("Delivery cost pending", "មិនទាន់មានថ្លៃដឹក");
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
              <div className="terms">{term}</div>
              <div className="papers">
                <span>
                  <Check aria-hidden="true" />
                  {o.mocChecked
                    ? l("MoC (QR checked)", "MoC (ស្កេន QR រួច)")
                    : l("MoC", "MoC")}
                </span>
                {o.patent === "2026" ? (
                  <span>
                    <Check aria-hidden="true" />
                    {l("2026 patent", "ប៉ាតង់ ២០២៦")}
                  </span>
                ) : (
                  <span className="gap">
                    <Clock3 aria-hidden="true" />
                    {l("Patent not sent", "មិនទាន់ផ្ញើប៉ាតង់")}
                  </span>
                )}
                {o.invoice === "vat" ? (
                  <span>
                    <Check aria-hidden="true" />
                    {l("VAT invoice (10%)", "វិក្កយបត្រអាករ (VAT)")}
                  </span>
                ) : o.invoice === "commercial" ? (
                  <span className="warn">
                    <AlertTriangle aria-hidden="true" />
                    {l("Commercial invoice (no VAT credit)", "វិក្កយបត្រពាណិជ្ជកម្ម")}
                  </span>
                ) : null}
                {o.quoteAttached && (
                  <span>
                    <FileText aria-hidden="true" />
                    {l("Written quote PDF", "សម្រង់តម្លៃដើម PDF")}
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <p>
        {l(
          "Example only—invented suppliers and prices. A tick means we received the file and checked its QR code where available. Your team makes the final check.",
          "គំរូប៉ុណ្ណោះ (អ្នកផ្គត់ផ្គង់ និងតម្លៃប្រឌិត)។ សញ្ញា ✓ មានន័យថាយើងទទួលឯកសារ ហើយបានស្កេន QR បើមាន។ ក្រុមការងារអ្នកជាអ្នកពិនិត្យចុងក្រោយ។",
        )}
      </p>
    </figure>
  );
}
