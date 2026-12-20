// Model vocabularies in ID order. See credits.txt for source and license.
const khmer =
  "_~^@0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzកខគឃងចឆជឈញដឋឌឍណតថទធនបផពភមយរលវឝឞសហឡអឣឤឥឦឧឨឩឪឫឬឭឮឯឰឱឲឳ឴឵ាិីឹឺុូួើឿៀេែៃោៅំះៈ៉៊់៌៍៎៏័៑្៓។៕៖ៗ៘៙៚៛ៜ៝៞៟០១២៣៤៥៦៧៨៩៪៫៬៭៮៯៰៱៲៳៴៵៶៷៸៹៺៻៼៽៾៿!,.?:;()\"'«»“”-–—%/ ";
const english =
  "_^$ !'(),-.:;?abcdefhijklmnopqrstuvwxyzæçðøħŋœǀǁǂǃɐɑɒɓɔɕɖɗɘəɚɛɜɞɟɠɡɢɣɤɥɦɧɨɪɫɬɭɮɯɰɱɲɳɴɵɶɸɹɺɻɽɾʀʁʂʃʄʈʉʊʋʌʍʎʏʐʑʒʔʕʘʙʛʜʝʟʡʢʲˈˌːˑ˞βθχᵻⱱ0123456789̧̪̯̩̃ʰˤε↓#\"↑̺̻gʦX";
const ones = [
  "សូន្យ",
  "មួយ",
  "ពីរ",
  "បី",
  "បួន",
  "ប្រាំ",
  "ប្រាំមួយ",
  "ប្រាំពីរ",
  "ប្រាំបី",
  "ប្រាំបួន",
];
const tens = [
  "",
  "ដប់",
  "ម្ភៃ",
  "សាមសិប",
  "សែសិប",
  "ហាសិប",
  "ហុកសិប",
  "ចិតសិប",
  "ប៉ែតសិប",
  "កៅសិប",
];
const digits = (s) => [...s].map((n) => ones[Number(n)]).join(" ");
function count(n) {
  if (n < 10) return ones[n];
  if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? ones[n % 10] : "");
  for (const [unit, word] of [
    [1000000, "លាន"],
    [100000, "សែន"],
    [10000, "ម៉ឺន"],
    [1000, "ពាន់"],
    [100, "រយ"],
  ]) {
    if (n >= unit)
      return (
        count(Math.floor(n / unit)) +
        word +
        (n % unit ? " " + count(n % unit) : "")
      );
  }
}
export function normalizeSpeech(text, lang) {
  let s = text
    .normalize("NFC")
    .replace(/[០-៩]/g, (c) => String(c.charCodeAt(0) - 0x17e0))
    .replace(/\b\d{1,3}(?:,\d{3})+\b/g, (match) => match.replaceAll(",", ""))
    .replace(/[\u200b\u200c\u200d]/g, " ")
    .replace(/[·•|]/g, ", ")
    .replace(/[–—]/g, ", ");
  if (lang === "km") {
    s = s
      .replace(/អាករលើតម្លៃបន្ថែម\s*\(VAT\)/gi, "អាករលើតម្លៃបន្ថែម")
      .replace(/(?:USD|\$)\s*(\d+(?:\.\d+)?)/gi, "$1 ដុល្លារ ")
      .replace(/\bUSD\b/gi, " ដុល្លារ ")
      .replace(/(?:KHR|៛)\s*(\d+(?:\.\d+)?)/gi, "$1 រៀល ")
      .replace(/KHR|៛/gi, " រៀល ")
      .replace(/m[³3]\b|m³/gi, " ម៉ែត្រគូប ")
      .replace(/m²/g, " ម៉ែត្រការ៉េ ")
      .replace(/\bVAT\b/gi, "អាករលើតម្លៃបន្ថែម")
      .replace(/%/g, " ភាគរយ ")
      .replace(/&/g, " និង ")
      .replace(/\d+(?:\.\d+)?/g, (number, offset, str) => {
        const [whole, fraction] = number.split(".");
        const code =
          /[a-zA-Z]/.test(str[offset - 1] ?? "") ||
          /^0\d/.test(whole) ||
          whole.length > 8;
        return (
          " " +
          (code ? digits(whole) : count(Number(whole))) +
          (fraction ? " ចុច " + digits(fraction) : "") +
          " "
        );
      });
  } else
    s = s.replace(/m³/g, " cubic meters ").replace(/m²/g, " square meters ");
  return s.replace(/[ \t]+/g, " ").trim();
}

// Break at sentence or word boundaries. Do not cut a Khmer combining sequence.
export function speechChunks(text, lang) {
  const parts = normalizeSpeech(text, lang).split(
    /\n+|(?<=[។!?៖])\s*|(?<=\.)\s+/u,
  );
  const segments = new Intl.Segmenter(lang, { granularity: "word" });
  const out = [];
  for (const part of parts) {
    let phrase = "";
    for (const { segment } of segments.segment(part)) {
      if (phrase.length + segment.length > 135) {
        if (phrase.trim()) out.push(phrase.trim());
        phrase = "";
      }
      if (segment.length > 150)
        throw Error("Shorten unbroken codes before generating audio.");
      phrase += segment;
    }
    if (phrase.trim()) out.push(phrase.trim());
  }
  return out.filter((x) => /[\p{L}\p{N}]/u.test(x));
}
export function voiceIds(value, lang) {
  const km = lang === "km",
    table = km ? khmer : english;
  const ids = km ? [3] : [1, 0];
  for (const ch of value) {
    const id = table.indexOf(ch);
    if (id >= 0) ids.push(id, km ? 3 : 0);
  }
  if (!km) ids.push(2);
  return ids;
}
