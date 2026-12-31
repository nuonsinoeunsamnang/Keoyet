export type L = (english: string, khmer: string) => string;
export const translate =
  (khmer: boolean): L =>
  (e, k) =>
    khmer ? k : e;

// Public founder identity and contact details. Leave blank until confirmed.
export const profile = {
  founderName: "",
  photo: "", // e.g. "/founder.jpg" (real unedited photo, <60 KB)
  telegram: "", // handle without @
  phone: "", // e.g. +855...
  email: "",
  registrationEn: "", // Leave empty while unregistered; page shows honest status.
  registrationKm: "",
};

// All Khmer strings require review by a native Cambodian speaker before final release.
export function content(l: L) {
  return {
    eyebrow: l("For NGOs in Cambodia", "សម្រាប់អង្គការនៅកម្ពុជា"),
    headline: l(
      "We find registered shops and collect their quotes and tax papers.",
      "យើងរកហាងចុះបញ្ជី សុំ\u2060តម្លៃ និងឯកសារពន្ធជូនអ្នក។",
    ),
    lead: l(
      "Send a list or photo. Get one clear file. You pick and pay the shop directly.",
      "ផ្ញើបញ្ជី ឬរូបថត។ យើងផ្ញើឯកសារច្បាស់មួយ។ អ្នករើស និងបង់ឱ្យហាងផ្ទាល់។",
    ),
    telegramCta: l("Send list on Telegram", "ផ្ញើបញ្ជីតាម Telegram"),
    formCta: l("Send your list", "ផ្ញើបញ្ជី"),
    formLink: l("Or use the web form", "ឬផ្ញើតាមទម្រង់"),
    priceLine: l(
      "$99 per list, after delivery. $0 if under 2 quotes.",
      "$99 ក្រោយទទួលឯកសារ។ $0 បើមិនបាន ២ ហាង។",
    ),
    steps: l(
      "1. Send list. 2. We call & check. 3. You pay shop direct.",
      "១. ផ្ញើបញ្ជី។ ២. យើងសួរ និងពិនិត្យ។ ៣. អ្នកបង់ឱ្យហាងផ្ទាល់។",
    ),
    ownerHeading: l("Who runs this", "អ្នកធ្វើការនេះ"),
    unregistered: l(
      "Not registered yet. You pay after delivery.",
      "មិនទាន់ចុះបញ្ជីទេ។ បង់ក្រោយទទួលឯកសារ។",
    ),
    trust: [
      l("$0 from shops", "មិនយកកម្រៃពីហាង"),
      l(
        "AI helps; a person checks every quote",
        "AI ជួយរៀប មនុស្សពិនិត្យគ្រប់តម្លៃ",
      ),
      l("Your list stays private", "រក្សាការសម្ងាត់បញ្ជី"),
    ],
    faqHeading: l("FAQ", "សំណួរ"),
    faqs: [
      [
        l("Under 2 shops?", "មិនបាន ២ ហាង?"),
        l(
          "Pay $0; keep our call log.",
          "បង់ $0 ហើយនៅបានកំណត់ត្រា។",
        ),
      ],
      [
        l("Which papers?", "ពិនិត្យអ្វីខ្លះ?"),
        l(
          "Business license, 2026 tax paper, VAT status.",
          "លិខិតចុះបញ្ជី ប៉ាតង់ ២០២៦ និង VAT។",
        ),
      ],
      [
        l("How to pay?", "បង់របៀបណា?"),
        l(
          "Bank or cheque after delivery. Ask about tax first.",
          "ធនាគារ ឬសែក ក្រោយទទួលឯកសារ។ សួររឿងពន្ធជាមុន។",
        ),
      ],
    ],
  };
}
