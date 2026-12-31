export type L = (english: string, khmer: string) => string;
export const translate =
  (khmer: boolean): L =>
  (e, k) =>
    khmer ? k : e;

// Public founder identity and contact details. Leave blank until confirmed.
export const profile = {
  founderName: "",
  telegram: "", // handle without @
  phone: "", // e.g. +855...
  email: "",
  linkedin: "",
  registrationEn: "",
  registrationKm: "",
};

// Khmer strings follow Phnom Penh NGO procurement terminology; confirm with a
// native Cambodian procurement officer before final release.
export function content(l: L) {
  return {
    eyebrow: l(
      "For NGOs & donor-funded projects in Cambodia",
      "សម្រាប់អង្គការ និងគម្រោងនៅកម្ពុជា",
    ),
    headline: l(
      "Find registered Cambodian suppliers—with registration checked.",
      "រកអ្នកផ្គត់ផ្គង់ដែលបានចុះបញ្ជីនៅកម្ពុជា ដោយពិនិត្យបញ្ជីរដ្ឋជូនជាមុន។",
    ),
    lead: l(
      "Send your purchase list. We contact local suppliers, ask for quotes and tax papers, check the government register, and send one clear file showing what we have seen and what is missing. The shop’s name is on your order and invoice.",
      "ផ្ញើបញ្ជីទំនិញដែលអ្នកត្រូវទិញ។ យើងទាក់ទងអ្នកផ្គត់ផ្គង់ក្នុងស្រុក សុំសម្រង់តម្លៃ និងឯកសារពន្ធ ពិនិត្យបញ្ជីក្រសួងពាណិជ្ជកម្ម រួចផ្ញើឯកសារច្បាស់មួយដែលប្រាប់ថា យើងបានឃើញឯកសារណា និងខ្វះអ្វីខ្លះ។ ការបញ្ជាទិញ និងវិក្កយបត្រមានឈ្មោះហាង។",
    ),
    start: l("Send your list", "ផ្ញើបញ្ជីទំនិញ"),
    startShort: l("Send a list", "ផ្ញើបញ្ជី"),
    telegramCta: l("Send list on Telegram", "ផ្ញើបញ្ជីតាម Telegram"),
    telegramAsk: l("Message on Telegram", "ទាក់ទងតាម Telegram"),
    uploadAlt: l("Or upload your list here", "ឬបញ្ចូលបញ្ជីនៅទីនេះ"),
    fee: l(
      "$99 flat pilot per list (up to 10 items) · Pay only if we deliver (rules agreed before we start) · Shops never pay us.",
      "តម្លៃសាកល្បង $99 ក្នុងមួយបញ្ជី (ដល់ 10 មុខ) · បង់ប្រាក់តែពេលទទួលបានលទ្ធផលតាមលក្ខខណ្ឌដែលព្រមព្រៀងជាមុន · យើងមិនយកប្រាក់ពីហាងទេ។",
    ),
    pains: [
      [
        l("Most shops don’t have the papers.", "ហាងភាគច្រើនគ្មានឯកសារគ្រប់។"),
        l(
          "We check registration, patent tax and invoice type first.",
          "យើងពិនិត្យការចុះបញ្ជី ប៉ាតង់ និងប្រភេទវិក្កយបត្រជូនជាមុន។",
        ),
      ],
      [
        l(
          "Shops ignore messages or take days to send documents.",
          "ហាងមិនសូវឆ្លើយ ឬផ្ញើឯកសារយឺតច្រើនថ្ងៃ។",
        ),
        l(
          "We chase written replies and show clearly what’s missing.",
          "យើងតាមសុំសម្រង់តម្លៃ និងឯកសារជាលាយលក្ខណ៍អក្សរ ហើយបង្ហាញអ្វីដែលនៅខ្វះ។",
        ),
      ],
      [
        l(
          "Prices live in chats, voice notes and calls.",
          "តម្លៃនៅរាយប៉ាយក្នុងឆាត សារសំឡេង និងទូរសព្ទ។",
        ),
        l(
          "You get one file with original quotes attached, ready for approval.",
          "អ្នកទទួលបានឯកសារតែមួយ ភ្ជាប់ដោយសម្រង់តម្លៃដើម ស្រួលដាក់ជូនអនុម័ត។",
        ),
      ],
    ],
    steps: [
      [
        l("Send your list", "ផ្ញើបញ្ជីទំនិញ"),
        l(
          "Share items, quantities, delivery location and required papers in Khmer or English. We confirm scope and a target date before contacting anyone.",
          "ផ្ញើឈ្មោះទំនិញ ចំនួន ទីតាំងដឹក និងឯកសារដែលស្ថាប័នអ្នកត្រូវការ។ យើងបញ្ជាក់វិសាលភាព និងកាលបរិច្ឆេទជាមួយអ្នក មុនទាក់ទងអ្នកផ្គត់ផ្គង់។",
        ),
      ],
      [
        l("We contact & check", "យើងទាក់ទង និងពិនិត្យ"),
        l(
          "We ask for written quotes, stock, delivery, payment terms, the Ministry of Commerce register, and tax papers. If a shop doesn’t say, we show the gap. If a price was only spoken, we mark it ‘spoken’.",
          "យើងសុំសម្រង់តម្លៃ ស្តុក ការដឹកជញ្ជូន លក្ខខណ្ឌទូទាត់ បញ្ជីរបស់ក្រសួងពាណិជ្ជកម្ម និងឯកសារពន្ធ។ បើហាងមិនប្រាប់ យើងបង្ហាញថាខ្វះ។ បើប្រាប់តែផ្ទាល់មាត់ យើងដាក់សម្គាល់ថា «និយាយផ្ទាល់មាត់»។",
        ),
      ],
      [
        l("You approve & pay direct", "អ្នកអនុម័ត និងបង់ផ្ទាល់"),
        l(
          "Review one page with quotes, which papers we have seen or not seen, gaps flagged, and the list of every shop we asked and why it was left out. The shop’s name is on your order and invoice.",
          "ពិនិត្យឯកសារមួយទំព័រ ដែលប្រាប់តម្លៃ ឯកសារដែលបានឃើញ និងមិនទាន់ឃើញ ចំណុចខ្វះខាត និងបញ្ជីហាងដែលយើងបានសួរ និងមូលហេតុដែលមិនបានជ្រើសរើស។ ការបញ្ជាទិញ និងវិក្កយបត្រមានឈ្មោះហាង។",
        ),
      ],
    ],
    trust: [
      [
        l("Shops never pay us", "យើងមិនយកប្រាក់ពីហាងទេ"),
        l(
          "Only the buyer pays us. We never accept kickbacks or referral fees, and we send the same request to every supplier.",
          "មានតែអ្នកទិញប៉ុណ្ណោះដែលបង់ឱ្យយើង។ យើងមិនយកកម្រៃជើងសាពីហាងទេ ហើយផ្ញើសំណើដូចគ្នាទៅគ្រប់អ្នកផ្គត់ផ្គង់។",
        ),
      ],
      [
        l("Your list stays private", "រក្សាការសម្ងាត់បញ្ជីរបស់អ្នក"),
        l(
          "Keoyet, and the AI tools we use to sort it and search, read your file. We keep your organization name and budget private unless you ask us to share them.",
          "Keoyet និងឧបករណ៍ AI ដែលយើងប្រើដើម្បីរៀបចំ និងស្វែងរក មើលឯកសារអ្នក។ យើងមិនបង្ហាញឈ្មោះស្ថាប័ន ឬថវិកាអ្នកទេ បើអ្នកមិនស្នើសុំ។",
        ),
      ],
      [
        l("AI assists, a person checks", "AI ជួយរៀបចំ មនុស្សពិនិត្យចុងក្រោយ"),
        l(
          "AI helps sort lists and draft Khmer/English messages. A person checks each quote before sending, and marks spoken prices clearly as ‘spoken’.",
          "AI ជួយរៀបចំបញ្ជី និងព្រាងសារ។ មនុស្សពិនិត្យតម្លៃមុនផ្ញើ ហើយបើហាងប្រាប់តែផ្ទាល់មាត់ យើងដាក់សម្គាល់ច្បាស់ថា «និយាយផ្ទាល់មាត់»។",
        ),
      ],
      [
        l("Original quotes, honest gaps", "មានឯកសារដើម បង្ហាញចំណុចខ្វះច្បាស់"),
        l(
          "Your file says which papers we have seen, and which we have not. We attach written offers when shops send them. Your rules decide, so we can’t promise donor approval.",
          "ឯកសាររបស់អ្នកប្រាប់ថា យើងបានឃើញឯកសារណា និងមិនទាន់ឃើញឯកសារណា។ យើងភ្ជាប់សម្រង់តម្លៃដើមពេលហាងផ្ញើមក។ អាស្រ័យលើគោលការណ៍របស់អ្នក ដូច្នេះយើងមិនអាចធានាការអនុម័តពីម្ចាស់ជំនួយទេ។",
        ),
      ],
    ],
    pilot: {
      heading: l("Pilot offer: $99 per request", "សេវាសាកល្បង៖ $99 ក្នុងមួយសំណើ"),
      lead: l(
        "Before we start, we agree in writing what counts as a delivered file (per item or per list, and which papers you need). If we cannot meet it, you pay $0 and still get the list of every shop we asked and why it was left out.",
        "មុនចាប់ផ្ដើម យើងព្រមព្រៀងជាលាយលក្ខណ៍អក្សរថា តើរាប់តាមមុខទំនិញ ឬតាមបញ្ជីទាំងមូល និងត្រូវការឯកសារអ្វីខ្លះ។ បើរកមិនបានតាមនោះ អ្នកបង់ $0 ហើយនៅតែទទួលបានបញ្ជីហាងដែលយើងបានសួរ និងមូលហេតុដែលមិនបានជ្រើសរើស។",
      ),
      includedTitle: l("Included", "រួមបញ្ចូល"),
      included: [
        l("Up to 10 line items in 1 category (1–2 Cambodia locations)", "រហូតដល់ ១០ មុខទំនិញក្នុង ១ ប្រភេទ (១–២ ទីតាំងនៅកម្ពុជា)"),
        l("Supplier outreach asking for price, stock, delivery & payment terms (gaps shown if missing; spoken prices marked)", "ទាក់ទងអ្នកផ្គត់ផ្គង់សុំតម្លៃ ស្តុក ការដឹកជញ្ជូន និងលក្ខខណ្ឌទូទាត់ (បង្ហាញបើខ្វះ ឬនិយាយផ្ទាល់មាត់)"),
        l("Ministry of Commerce register check, plus tax-paper status showing what we have seen and not seen", "ពិនិត្យបញ្ជីក្រសួងពាណិជ្ជកម្ម និងបង្ហាញស្ថានភាពឯកសារពន្ធដែលបានឃើញ និងមិនទាន់ឃើញ"),
        l("One file with quotes received, what each shop can supply, and the list of every shop we asked", "ឯកសារមួយដែលមានសម្រង់តម្លៃ ទំនិញដែលហាងនីមួយៗផ្គត់ផ្គង់បាន និងបញ្ជីហាងដែលបានសួរ"),
      ],
      excludedTitle: l("Not included", "មិនរួមបញ្ចូល"),
      excluded: [
        l("No guaranteed 3 quotes, savings, or supplier turnaround time", "មិនធានាចំនួន ៣ សម្រង់តម្លៃ ការសន្សំប្រាក់ ឬថ្ងៃឆ្លើយតប"),
        l("No ordering, holding funds, delivery, QC inspection or warranty claims", "មិនបញ្ជាទិញ កាន់ប្រាក់ ដឹកជញ្ជូន ឬទទួលខុសត្រូវការធានា"),
        l("No tax/legal advice, portal submissions (e.g. UNGM) or regulated/clinical goods", "មិនផ្ដល់ប្រឹក្សាពន្ធ/ច្បាប់ មិនដាក់ឯកសារក្នុងប្រព័ន្ធ UNGM ឬទំនិញពេទ្យ"),
      ],
      pay: l(
        "How to pay: Invoiced after delivery via bank transfer, cheque, or KHQR (Net 7; Net 15–30 if your finance cycle requires). Keoyet is not a registered business yet—check with your finance team about payment and any withholding tax (15% WHT) before starting.",
        "ការទូទាត់៖ ចេញវិក្កយបត្រក្រោយប្រគល់ឯកសារ តាមផ្ទេរប្រាក់ធនាគារ មូលប្បទានបត្រ ឬ KHQR។ សព្វថ្ងៃ Keoyet មិនទាន់បានចុះបញ្ជីអាជីវកម្មនៅឡើយទេ — សូមពិនិត្យជាមួយផ្នែកហិរញ្ញវត្ថុអ្នកអំពីការបង់ប្រាក់ និងពន្ធកាត់ទុក (15% WHT) មុនចាប់ផ្ដើម។",
      ),
    },
    kits: [
      [
        l("IT & office equipment", "បរិក្ខារព័ត៌មានវិទ្យា"),
        l("Laptops, printers, projectors, networking", "កុំព្យូទ័រ ម៉ាស៊ីនព្រីន ម៉ាស៊ីនបញ្ចាំង"),
        l(
          "For example, 15 laptops with 16 GB RAM and a local warranty.",
          "ឧទាហរណ៍ កុំព្យូទ័រយួរដៃ ១៥ គ្រឿង RAM 16 GB និងមានធានាក្នុងស្រុក។",
        ),
      ],
      [
        l("Office furniture", "គ្រឿងសង្ហារិមការិយាល័យ"),
        l("Chairs, desks, shelving, whiteboards", "កៅអី តុ ទូដាក់ឯកសារ ក្តារខៀន"),
        l(
          "For example, 30 blue office chairs with adjustable armrests.",
          "ឧទាហរណ៍ កៅអីការិយាល័យពណ៌ខៀវ ៣០ ដែលអាចកែតម្រូវទ្រនាប់ដៃបាន។",
        ),
      ],
      [
        l("Printing & training", "បោះពុម្ព និងវគ្គបណ្ដុះបណ្ដាល"),
        l("Manuals, banners, signage, stationery", "សៀវភៅ បដា ស្លាកសញ្ញា សម្ភារៈសរសេរ"),
        l(
          "For example, 500 A4 training manuals, color cover, delivered in Phnom Penh.",
          "ឧទាហរណ៍ សៀវភៅបណ្ដុះបណ្ដាល A4 ចំនួន ៥០០ ក្បាល គម្របពណ៌ ដឹកដល់ភ្នំពេញ។",
        ),
      ],
      [
        l("Project & field gear", "សម្ភារៈគម្រោង និងទីវាល"),
        l("Water dispensers, solar pumps, safety gear", "ម៉ាស៊ីនទឹក បូមទឹកសូឡា ឧបករណ៍សុវត្ថិភាព"),
        l(
          "For example, 40 white bottom-loading water dispensers with a one-year warranty.",
          "ឧទាហរណ៍ ម៉ាស៊ីនទឹកក្តៅទឹកត្រជាក់ពណ៌ស ៤០ គ្រឿង និងធានា ១ ឆ្នាំ។",
        ),
      ],
    ],
    faqs: [
      [
        l(
          "What if you can’t find three—or even two—registered suppliers?",
          "ចុះបើរកមិនបាន ៣ ឬមិនបាន ២?",
        ),
        l(
          "We never invent quotes. If a shop is not found on the register, we mark it ‘not found—ask for its certificate’ so you can decide. If we cannot meet the agreed delivery rule, you pay $0—and still get the list of every shop we asked and why it was left out.",
          "យើងមិនប្រឌិតសម្រង់តម្លៃទេ។ បើរកមិនឃើញហាងក្នុងបញ្ជីរដ្ឋ យើងដាក់សម្គាល់ថា «រកមិនឃើញ — សូមសុំវិញ្ញាបនបត្រ» ដើម្បីឱ្យអ្នកសម្រេច។ បើមិនគ្រប់តាមលក្ខខណ្ឌដែលព្រមព្រៀង អ្នកបង់ $0 ហើយនៅតែទទួលបានបញ្ជីហាងដែលយើងបានសួរ និងមូលហេតុដែលមិនបានជ្រើសរើស។",
        ),
      ],
      [
        l("Which supplier papers do you collect and check?", "តើអ្នកសុំ និងពិនិត្យឯកសារអ្វីខ្លះ?"),
        l(
          "We check the Ministry of Commerce register and ask for the current-year patent tax certificate and invoice type (VAT invoice, commercial invoice, or receipt). Your file says which papers we have seen and which we have not. QR codes are scanned when present. Your team makes the final check.",
          "យើងពិនិត្យបញ្ជីរបស់ក្រសួងពាណិជ្ជកម្ម និងសុំប័ណ្ណប៉ាតង់ឆ្នាំនេះ និងប្រភេទវិក្កយបត្រ (VAT ពាណិជ្ជកម្ម ឬបង្កាន់ដៃ)។ ឯកសាររបស់អ្នកប្រាប់ថា យើងបានឃើញឯកសារណា និងមិនទាន់ឃើញឯកសារណា។ យើងស្កេន QR បើមាន។ ក្រុមការងារអ្នកជាអ្នកពិនិត្យចុងក្រោយ។",
        ),
      ],
      [
        l(
          "Can we use Keoyet under our donor rules and approval process?",
          "តើយើងអាចប្រើសេវាអ្នកក្រោមគោលការណ៍ម្ចាស់ជំនួយបានទេ?",
        ),
        l(
          "Your rules decide, so we can’t promise donor approval. The shop’s name is on your order and invoice, and we show what each shop can supply so you can use fewer vendors. Check with your finance or procurement lead first.",
          "អាស្រ័យលើគោលការណ៍របស់អ្នក ដូច្នេះយើងមិនអាចធានាការអនុម័តទេ។ ការបញ្ជាទិញ និងវិក្កយបត្រមានឈ្មោះហាង ហើយយើងបង្ហាញថាហាងនីមួយៗអាចផ្គត់ផ្គង់អ្វីខ្លះ ដើម្បីឱ្យអ្នកប្រើហាងតិចជាង។ សូមពិនិត្យជាមួយផ្នែកហិរញ្ញវត្ថុអ្នកជាមុន។",
        ),
      ],
      [
        l(
          "Are you registered, and how do we pay $99?",
          "តើ Keoyet ចុះបញ្ជីហើយឬនៅ និងត្រូវបង់ $99 យ៉ាងណា?",
        ),
        l(
          "Not yet—Keoyet is not a registered business today. You pay only after delivery, by bank transfer, cheque, or KHQR. Tell us upfront if your finance team must withhold 15% tax (WHT) so gross and net amounts are clear.",
          "មិនទាន់ទេ — សព្វថ្ងៃ Keoyet មិនទាន់បានចុះបញ្ជីអាជីវកម្មនៅឡើយទេ។ អ្នកបង់ប្រាក់ក្រោយទទួលឯកសារ តាមផ្ទេរប្រាក់ធនាគារ មូលប្បទានបត្រ ឬ KHQR។ សូមប្រាប់ជាមុន បើស្ថាប័នអ្នកត្រូវកាត់ពន្ធកាត់ទុក (15% WHT) ដើម្បីបញ្ជាក់ទឹកប្រាក់ឱ្យច្បាស់។",
        ),
      ],
      [
        l("How long does it take?", "តើត្រូវចំណាយពេលប៉ុន្មាន?"),
        l(
          "It depends on the items and how fast suppliers reply. We send a short written plan within 1 business day and agree a realistic target date with you before contacting suppliers.",
          "អាស្រ័យលើទំនិញ និងល្បឿនឆ្លើយតបរបស់អ្នកផ្គត់ផ្គង់។ យើងផ្ញើផែនការខ្លីក្នុង ១ ថ្ងៃធ្វើការ និងព្រមព្រៀងថ្ងៃរំពឹងទុកមុនទាក់ទងហាង។",
        ),
      ],
      [
        l(
          "Do you also help private companies or schools?",
          "តើអ្នកទទួលធ្វើឱ្យក្រុមហ៊ុនឯកជន ឬសាលារៀនទេ?",
        ),
        l(
          "Yes—for one-off office or equipment purchases when you want written quotes. Tell us upfront if you accept small family shops or need credit terms, since we screen those differently from NGO rules.",
          "បាន — សម្រាប់ការទិញសម្ភារៈការិយាល័យ ឬឧបករណ៍ម្ដងម្កាល។ សូមប្រាប់ជាមុន បើអ្នកទិញពីអាជីវកម្មគ្រួសារ ឬត្រូវការលក្ខខណ្ឌជំពាក់។",
        ),
      ],
    ],
  };
}
