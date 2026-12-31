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
      "Find registered Cambodian suppliers—with the papers checked.",
      "រកអ្នកផ្គត់ផ្គង់ដែលបានចុះបញ្ជីនៅកម្ពុជា ដោយពិនិត្យឯកសារជូនរួច។",
    ),
    lead: l(
      "Send your purchase list. We contact local suppliers, collect written quotes and tax papers, check what can be checked, and send you one clear file. You approve and pay the supplier directly.",
      "ផ្ញើបញ្ជីទំនិញដែលអ្នកត្រូវទិញ។ យើងទាក់ទងអ្នកផ្គត់ផ្គង់ក្នុងស្រុក សុំសម្រង់តម្លៃជាលាយលក្ខណ៍អក្សរ និងឯកសារពន្ធដារ ផ្ទៀងផ្ទាត់អ្វីដែលអាចពិនិត្យបាន រួចរៀបចំជាឯកសារមួយងាយសម្រាប់សម្រេចចិត្ត។ អ្នកអនុម័ត និងបង់ប្រាក់ឱ្យអ្នកផ្គត់ផ្គង់ដោយផ្ទាល់។",
    ),
    start: l("Send your list", "ផ្ញើបញ្ជីទំនិញ"),
    startShort: l("Send a list", "ផ្ញើបញ្ជី"),
    telegramCta: l("Send list on Telegram", "ផ្ញើបញ្ជីតាម Telegram"),
    telegramAsk: l("Message on Telegram", "ទាក់ទងតាម Telegram"),
    uploadAlt: l("Or upload your list here", "ឬបញ្ចូលបញ្ជីនៅទីនេះ"),
    fee: l(
      "$99 flat pilot per list (up to 10 items) · Pay only if we deliver 2+ eligible written offers · $0 supplier commission.",
      "តម្លៃសាកល្បង $99 ក្នុងមួយបញ្ជី (ដល់ ១០ មុខ) · បង់ប្រាក់តែពេលរកបានសម្រង់តម្លៃសមស្របយ៉ាងតិច ២ · មិនយកកម្រៃជើងសាពីអ្នកផ្គត់ផ្គង់ទេ។",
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
          "We request written quotes, stock, delivery, payment terms and MoC/GDT papers, and scan QR codes on verify.gov.kh and GDT Check & Track when present.",
          "យើងសុំសម្រង់តម្លៃ ស្តុក ការដឹកជញ្ជូន លក្ខខណ្ឌទូទាត់ និងឯកសារ MoC/GDT រួចស្កេន QR លើ verify.gov.kh និង GDT Check & Track បើមាន។",
        ),
      ],
      [
        l("You approve & pay direct", "អ្នកអនុម័ត និងបង់ផ្ទាល់"),
        l(
          "Review one page with original quotes, invoice types, gaps flagged and a contact log. Your team chooses, approves and pays the supplier directly.",
          "ពិនិត្យតារាងប្រៀបធៀបមួយទំព័រ ដែលមានសម្រង់តម្លៃដើម ប្រភេទវិក្កយបត្រ និងកំណត់ត្រាការទាក់ទង។ ស្ថាប័នអ្នកអនុម័ត និងបង់ប្រាក់ឱ្យអ្នកផ្គត់ផ្គង់ដោយផ្ទាល់។",
        ),
      ],
    ],
    trust: [
      [
        l("Zero supplier commissions", "គ្មានកម្រៃជើងសាពីអ្នកផ្គត់ផ្គង់"),
        l(
          "Only the buyer pays us. We never accept kickbacks or referral fees, and we send the same request to every supplier.",
          "មានតែអ្នកទិញប៉ុណ្ណោះដែលបង់ឱ្យយើង។ យើងមិនយកកម្រៃជើងសាពីហាងទេ ហើយផ្ញើសំណើដូចគ្នាទៅគ្រប់អ្នកផ្គត់ផ្គង់។",
        ),
      ],
      [
        l("Your list stays private", "រក្សាការសម្ងាត់បញ្ជីរបស់អ្នក"),
        l(
          "Only Keoyet reads your file. We keep your organization name and budget private unless you ask us to share them.",
          "មានតែ Keoyet ប៉ុណ្ណោះដែលមើលឯកសារអ្នក។ យើងមិនបង្ហាញឈ្មោះស្ថាប័ន ឬថវិកាអ្នកទេ បើអ្នកមិនស្នើសុំ។",
        ),
      ],
      [
        l("AI assists, a person checks", "AI ជួយរៀបចំ មនុស្សពិនិត្យចុងក្រោយ"),
        l(
          "AI helps sort lists and draft Khmer/English messages. Spoken prices are never final—a person verifies every quote against the written reply.",
          "AI ជួយរៀបចំបញ្ជី និងព្រាងសារ។ តម្លៃនិយាយផ្ទាល់មាត់មិនត្រូវយកជាផ្លូវការទេ — មនុស្សជាអ្នកផ្ទៀងផ្ទាត់តួលេខទាំងអស់ជាមួយសារលាយលក្ខណ៍អក្សរ។",
        ),
      ],
      [
        l("Original quotes, no fake badges", "មានឯកសារដើម មិនបន្លំលទ្ធផល"),
        l(
          "We attach each supplier’s written offer and state plainly what we verified and what we could not. We never claim blanket donor approval.",
          "យើងភ្ជាប់សម្រង់តម្លៃដើមរបស់អ្នកផ្គត់ផ្គង់ និងបញ្ជាក់ច្បាស់អ្វីដែលបានពិនិត្យ និងអ្វីដែលមិនទាន់បានពិនិត្យ។",
        ),
      ],
    ],
    pilot: {
      heading: l("Pilot offer: $99 per request", "សេវាសាកល្បង៖ $99 ក្នុងមួយសំណើ"),
      lead: l(
        "Pay only after we deliver at least 2 eligible written offers matching your agreed spec and paper rules. If we cannot, you pay $0 and keep our outreach log.",
        "បង់ប្រាក់តែក្រោយពេលយើងរកបានសម្រង់តម្លៃជាលាយលក្ខណ៍អក្សរយ៉ាងតិច ២ ដែលត្រូវតាមលក្ខខណ្ឌទំនិញ និងឯកសារ។ បើរកមិនបាន អ្នកបង់ $0 ហើយនៅតែទទួលបានកំណត់ត្រាការទាក់ទង។",
      ),
      includedTitle: l("Included", "រួមបញ្ចូល"),
      included: [
        l("Up to 10 line items in 1 category (1–2 Cambodia locations)", "រហូតដល់ ១០ មុខទំនិញក្នុង ១ ប្រភេទ (១–២ ទីតាំងនៅកម្ពុជា)"),
        l("Targeted supplier outreach for written price, stock, delivery & payment terms", "ទាក់ទងអ្នកផ្គត់ផ្គង់សុំតម្លៃ ស្តុក ការដឹកជញ្ជូន និងលក្ខខណ្ឌទូទាត់"),
        l("MoC, patent & invoice-type check (VAT vs. commercial vs. receipt) + QR scan when present", "ពិនិត្យ MoC ប៉ាតង់ និងប្រភេទវិក្កយបត្រ (VAT / ពាណិជ្ជកម្ម / បង្កាន់ដៃ) ព្រមទាំងស្កេន QR"),
        l("One comparison file with original written quotes and contact log", "តារាងប្រៀបធៀបមួយ ភ្ជាប់ដោយសម្រង់តម្លៃដើម និងកំណត់ត្រាការទាក់ទង"),
      ],
      excludedTitle: l("Not included", "មិនរួមបញ្ចូល"),
      excluded: [
        l("No guaranteed 3 quotes, savings, or supplier turnaround time", "មិនធានាចំនួន ៣ សម្រង់តម្លៃ ការសន្សំប្រាក់ ឬថ្ងៃឆ្លើយតប"),
        l("No ordering, holding funds, delivery, QC inspection or warranty claims", "មិនបញ្ជាទិញ កាន់ប្រាក់ ដឹកជញ្ជូន ឬទទួលខុសត្រូវការធានា"),
        l("No tax/legal advice, portal submissions (e.g. UNGM) or regulated/clinical goods", "មិនផ្ដល់ប្រឹក្សាពន្ធ/ច្បាប់ មិនដាក់ឯកសារក្នុងប្រព័ន្ធ UNGM ឬទំនិញពេទ្យ"),
      ],
      pay: l(
        "How to pay: Invoiced after delivery via bank transfer, cheque, or KHQR (Net 7; Net 15–30 if your finance cycle requires). Tell us upfront if 15% resident service WHT applies to your invoice.",
        "ការទូទាត់៖ ចេញវិក្កយបត្រក្រោយប្រគល់ឯកសារ តាមផ្ទេរប្រាក់ធនាគារ មូលប្បទានបត្រ ឬ KHQR។ សូមប្រាប់ជាមុន បើស្ថាប័នអ្នកត្រូវកាត់ពន្ធកាត់ទុក (WHT 15%)។",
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
          "We never invent quotes or slip an unregistered shop into your file. If we cannot deliver at least 2 eligible written offers meeting your agreed rules, you pay $0—and we still send our log of who we contacted and why they didn’t qualify or reply.",
          "យើងមិនប្រឌិតសម្រង់តម្លៃ ឬដាក់ហាងមិនបានចុះបញ្ជីចូលបញ្ជីអ្នកទេ។ បើយើងរកមិនបានសម្រង់តម្លៃសមស្របយ៉ាងតិច ២ តាមលក្ខខណ្ឌ អ្នកបង់ $0 ហើយយើងនៅតែផ្ញើកំណត់ត្រាការទាក់ទង។",
        ),
      ],
      [
        l("Which supplier papers do you collect and check?", "តើអ្នកសុំ និងពិនិត្យឯកសារអ្វីខ្លះ?"),
        l(
          "MoC business registration, current-year patent tax certificate, and tax-invoice type (VAT tax invoice, small-taxpayer commercial invoice, or ordinary receipt). We scan QR codes on verify.gov.kh and GDT Check & Track when present. Tell us if your donor needs extra files. Your team makes the final check.",
          "វិញ្ញាបនបត្រចុះបញ្ជីពាណិជ្ជកម្ម MoC ប័ណ្ណប៉ាតង់ឆ្នាំនេះ និងប្រភេទវិក្កយបត្រ (វិក្កយបត្រអាករ VAT វិក្កយបត្រពាណិជ្ជកម្ម ឬបង្កាន់ដៃធម្មតា)។ យើងស្កេន QR លើ verify.gov.kh និង GDT Check & Track បើមាន។ ក្រុមការងារអ្នកជាអ្នកពិនិត្យចុងក្រោយ។",
        ),
      ],
      [
        l(
          "Can we use Keoyet under our donor rules and approval process?",
          "តើយើងអាចប្រើសេវាអ្នកក្រោមគោលការណ៍ម្ចាស់ជំនួយបានទេ?",
        ),
        l(
          "Rules vary by donor and award—we never claim blanket approval. Your team keeps control of vendor onboarding, evaluation, POs and payments. If items come from different suppliers, we show each supplier’s papers upfront before you choose. Check with your finance or procurement lead first.",
          "គោលការណ៍ខុសគ្នាតាមម្ចាស់ជំនួយ។ ស្ថាប័នអ្នកគ្រប់គ្រងការចុះឈ្មោះអ្នកផ្គត់ផ្គង់ ការអនុម័ត PO និងការបង់ប្រាក់ដោយផ្ទាល់។ បើទំនិញមកពីហាងផ្សេងៗគ្នា យើងបង្ហាញឯកសាររបស់ហាងនីមួយៗជាមុន។ សូមពិនិត្យជាមួយផ្នែកហិរញ្ញវត្ថុអ្នកជាមុន។",
        ),
      ],
      [
        l(
          "How do we pay $99, and what about tax or 15% WHT?",
          "តើត្រូវបង់ $99 យ៉ាងណា និងពន្ធកាត់ទុក (WHT 15%) គិតយ៉ាងណា?",
        ),
        l(
          "You pay only after delivery, by bank transfer, cheque, or KHQR. We confirm our current invoice type before starting. If your finance team must withhold 15% resident service WHT where no VAT invoice applies, tell us upfront so gross and net amounts are clear on the invoice.",
          "អ្នកបង់ប្រាក់ក្រោយទទួលឯកសារ តាមផ្ទេរប្រាក់ធនាគារ មូលប្បទានបត្រ ឬ KHQR។ យើងបញ្ជាក់ប្រភេទវិក្កយបត្រមុនចាប់ផ្ដើម។ បើស្ថាប័នអ្នកត្រូវកាត់ពន្ធកាត់ទុក 15% (WHT) សូមប្រាប់ជាមុន ដើម្បីបញ្ជាក់ទឹកប្រាក់សរុប និងសុទ្ធឱ្យច្បាស់។",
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
