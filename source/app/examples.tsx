import {
  Check,
  FileText,
  MessageCircle,
  Phone,
  Sheet,
  ShoppingBag,
  PackageCheck,
  Download,
  MapPin,
  Clock3,
  Store,
} from "lucide-react";
import type { L } from "./site";

import { offers, total, name } from "@/lib/comparison";
const usd = (n: number | null) =>
  n === null ? "—" : "$" + n.toLocaleString("en-US");
const title = (l: L) => l("Water dispensers", "ម៉ាស៊ីនទឹកក្តៅទឹកត្រជាក់");
export function Compare({ l, compact = false }: { l: L; compact?: boolean }) {
  return (
    <div className={"comparison" + (compact ? " compact" : "")}>
      <table>
        <caption className="sr-only">
          {l(
            "Illustrative quotes for 40 water dispensers in Phnom Penh",
            "សម្រង់តម្លៃគំរូសម្រាប់ម៉ាស៊ីនទឹកក្តៅទឹកត្រជាក់ ៤០ គ្រឿងនៅភ្នំពេញ",
          )}
        </caption>
        <thead>
          <tr>
            <th>{l("Supplier", "ហាង")}</th>
            <th>{l("Per unit", "តម្លៃរាយ")}</th>
            {!compact && <th>{l("Shipping", "ថ្លៃដឹក")}</th>}
            <th>{l("Stock", "ស្តុក")}</th>
            <th>{l("Delivered", "សរុប")}</th>
          </tr>
        </thead>
        <tbody>
          {offers.map((o, i) => (
            <tr className={i === 0 ? "offer-best" : ""} key={o.id}>
              <th scope="row">
                {name(l, o.id)}
                {!compact && (
                  <small>
                    {o.days
                      ? l("In " + o.days + " days", o.days + " ថ្ងៃ")
                      : l("Partial only", "មិនគ្រប់ចំនួន")}
                  </small>
                )}
              </th>
              <td data-label={l("Per unit", "តម្លៃរាយ")}>{usd(o.unit)}</td>
              {!compact && (
                <td data-label={l("Shipping", "ថ្លៃដឹក")}>{usd(o.shipping)}</td>
              )}
              <td
                data-label={l("Stock", "ស្តុក")}
                className={o.stock < 40 ? "low" : ""}
              >
                {o.stock}/40
              </td>
              <td data-label={l("Delivered", "សរុប")}>{usd(total(o))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Preview({
  index,
  l,
  open,
}: {
  index: number;
  l: L;
  open: () => void;
}) {
  return (
    <div className="preview">
      <div className="paper" key={index}>
        <div className="preview-title">
          <span className="doc-mark">
            {index === 0 ? (
              <Sheet />
            ) : index === 1 ? (
              <MessageCircle />
            ) : (
              <PackageCheck />
            )}
          </span>
          <div>
            <strong>
              {index === 0
                ? l("Purchase request", "សំណើទិញ")
                : index === 1
                  ? l("Supplier replies", "ការឆ្លើយតបរបស់ហាង")
                  : l("Quote comparison", "ការប្រៀបធៀបតម្លៃ")}
            </strong>
            <span>{l("Phnom Penh", "រាជធានីភ្នំពេញ")}</span>
          </div>
          <span className="example-tag">{l("Example", "គំរូ")}</span>
        </div>
        {index === 0 ? (
          <>
            <div className="request-body">
              <p>
                {l(
                  "“We need 40 white water dispensers for our two campuses. Please include delivery and a one-year warranty.”",
                  "«យើងត្រូវការម៉ាស៊ីនទឹកក្តៅទឹកត្រជាក់ពណ៌ស ៤០ គ្រឿង សម្រាប់សាខាពីរ។ សូមបញ្ចូលថ្លៃដឹក និងការធានា ១ ឆ្នាំ។»",
                )}
              </p>
              <div className="sample-file">
                <FileText />
                {l("Equipment list.pdf", "បញ្ជីសម្ភារៈ.pdf")}
              </div>
            </div>
            <div className="checked">
              <Check />
              {l("Specifications confirmed", "បានបញ្ជាក់លក្ខណៈបច្ចេកទេស")}
            </div>
          </>
        ) : index === 1 ? (
          <div className="inbox">
            {[
              l(
                "All 40 in stock. Delivery included.",
                "មានគ្រប់ ៤០ គ្រឿង។ ដឹកឥតគិតថ្លៃ។",
              ),
              l(
                "We can deliver all 40 for $160.",
                "ដឹកទាំង ៤០ គ្រឿង ថ្លៃដឹក ១៦០ ដុល្លារ។",
              ),
              l("We only have 12 available.", "មានតែ ១២ គ្រឿងប៉ុណ្ណោះ។"),
            ].map((m, i) => (
              <div key={m}>
                <span className="avatar">
                  {i === 0 ? (
                    <Phone />
                  ) : i === 1 ? (
                    <MessageCircle />
                  ) : (
                    <Store />
                  )}
                </span>
                <div>
                  <strong>{name(l, offers[i].id)}</strong>
                  <p>{m}</p>
                </div>
                <b>{usd(offers[i].unit)}</b>
              </div>
            ))}
          </div>
        ) : (
          <>
            <Compare l={l} compact />
            <button className="small-link" onClick={open}>
              <FileText />
              {l("View full comparison", "មើលការប្រៀបធៀបលម្អិត")}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
export function Example({ l, start }: { l: L; start: () => void }) {
  return (
    <>
      <div className="dialog-kicker">
        <ShoppingBag />
        {l("Sample comparison", "ការប្រៀបធៀបគំរូ")}
      </div>
      <h2 id="dialog-title">{title(l)}</h2>
      <p className="sample-context">
        {l(
          "40 units · White · Bottom loading · One-year warranty",
          "៤០ គ្រឿង · ពណ៌ស · ដាក់ធុងពីក្រោម · ធានា ១ ឆ្នាំ",
        )}
      </p>
      <div className="sample-loc">
        <span>
          <MapPin />
          {l("Phnom Penh, Cambodia", "រាជធានីភ្នំពេញ កម្ពុជា")}
        </span>
        <span>
          <Clock3 />
          {l("Within 5 days", "ក្នុង ៥ ថ្ងៃ")}
        </span>
      </div>
      <Compare l={l} />
      <div className="verdict">
        <span className="check-icon">
          <Check />
        </span>
        <div>
          <strong>
            {l(
              "Supplier A has the lowest total for all 40 units.",
              "ហាង A មានតម្លៃសរុបទាបបំផុតសម្រាប់ ៤០ គ្រឿង។",
            )}
          </strong>
          <p>
            {l(
              "Supplier B charges less per unit, but shipping brings the total to $80 more. Supplier C only has 12 in stock.",
              "តម្លៃរាយរបស់ហាង B ទាបជាង ប៉ុន្តែបូកថ្លៃដឹករួច ថ្លៃជាង ៨០ ដុល្លារ។ ហាង C មានតែ ១២ គ្រឿង។",
            )}
          </p>
        </div>
      </div>
      <p className="muted-note">
        {l(
          "Sample prices in USD for illustration only.",
          "តម្លៃគំរូគិតជាដុល្លារអាមេរិក សម្រាប់បង្ហាញប៉ុណ្ណោះ។",
        )}
      </p>
      <div className="dialog-actions">
        <a
          className="icon-text"
          href={"/api/sample?lang=" + l("en", "km")}
          download="Keoyet-example.csv"
        >
          <Download />
          {l("Download CSV", "ទាញយក CSV")}
        </a>
        <button className="primary" onClick={start}>
          {l("Start a request", "ផ្ញើសំណើ")}
        </button>
      </div>
    </>
  );
}
