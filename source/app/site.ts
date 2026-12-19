export type L = (english: string, khmer: string) => string;
export const translate =
  (khmer: boolean): L =>
  (e, k) =>
    khmer ? k : e;
export function content(l: L) {
  return {
    nav: [
      ["how-it-works", l("How it works", "របៀបប្រើប្រាស់")],
      ["categories", l("What we source", "មុខទំនិញ")],
      ["faq", l("FAQs", "សំណួរញឹកញាប់")],
    ],
    start: l("Start a request", "ផ្ញើសំណើ"),
    example: l("View sample quotes", "មើលសម្រង់តម្លៃគំរូ"),
    steps: [
      [
        l("Tell us what you need", "ប្រាប់យើងពីតម្រូវការរបស់អ្នក"),
        l(
          "Send a photo, a list or a quote you already have, in Khmer or English. We’ll check the details and quantity with you.",
          "ផ្ញើរូបថត បញ្ជីទំនិញ ឬសម្រង់តម្លៃដែលអ្នកមានស្រាប់ ជាភាសាខ្មែរ ឬអង់គ្លេស។ យើងនឹងផ្ទៀងផ្ទាត់ព័ត៌មានលម្អិត និងចំនួនជាមួយអ្នក។",
        ),
      ],
      [
        l("We find suppliers and negotiate", "យើងរកអ្នកផ្គត់ផ្គង់ និងចរចាតម្លៃ"),
        l(
          "Once you approve the details and fee, we contact local shops, negotiate a price for your quantity and follow up on stock, delivery and payment terms.",
          "ក្រោយពីអ្នកយល់ព្រមលើព័ត៌មានលម្អិត និងថ្លៃសេវា យើងទាក់ទងហាងក្នុងស្រុក ចរចាតម្លៃតាមចំនួនដែលអ្នកត្រូវការ ហើយសួរបន្ថែមពីស្តុក ការដឹកជញ្ជូន និងលក្ខខណ្ឌទូទាត់ប្រាក់។",
        ),
      ],
      [
        l("Compare and choose", "ប្រៀបធៀប និងជ្រើសរើស"),
        l(
          "See prices, delivery fees, and availability side by side. We flag missing details and mismatches. You choose the supplier and pay them directly.",
          "មើលតម្លៃ ថ្លៃដឹក និងចំនួនក្នុងស្តុករបស់ហាងនីមួយៗ។ យើងបញ្ជាក់ចំណុចខ្វះខាត ឬមិនត្រូវតាមសំណើ។ អ្នកជ្រើសរើស និងបង់ប្រាក់ឱ្យអ្នកផ្គត់ផ្គង់ដោយផ្ទាល់។",
        ),
      ],
    ],
    kits: [
      [
        l("IT equipment", "បរិក្ខារព័ត៌មានវិទ្យា"),
        l("Laptops, printers, projectors", "កុំព្យូទ័រ ម៉ាស៊ីនព្រីន ម៉ាស៊ីនបញ្ចាំង"),
        l(
          "For example, 15 laptops with 16 GB RAM and a local warranty.",
          "ឧទាហរណ៍ កុំព្យូទ័រយួរដៃ ១៥ គ្រឿង RAM 16 GB និងមានធានាក្នុងស្រុក។",
        ),
      ],
      [
        l("Furniture", "គ្រឿងសង្ហារិម"),
        l("Office chairs, desks, shelving", "កៅអីការិយាល័យ តុ ទូដាក់ឯកសារ"),
        l(
          "For example, 30 blue office chairs with adjustable armrests.",
          "ឧទាហរណ៍ កៅអីការិយាល័យពណ៌ខៀវ ៣០ ដែលអាចកែតម្រូវកម្ពស់ទ្រនាប់ដៃបាន។",
        ),
      ],
      [
        l("Appliances", "គ្រឿងអគ្គិសនី"),
        l("Water dispensers, kettles, fans", "ម៉ាស៊ីនទឹកក្តៅទឹកត្រជាក់ ប៉ាន់ដាំទឹក កង្ហារ"),
        l(
          "For example, 40 white bottom-loading water dispensers with a one-year warranty.",
          "ឧទាហរណ៍ ម៉ាស៊ីនទឹកក្តៅទឹកត្រជាក់ពណ៌ស ៤០ គ្រឿង ដាក់ធុងទឹកពីក្រោម និងធានា ១ ឆ្នាំ។",
        ),
      ],
      [
        l("Office supplies", "សម្ភារៈការិយាល័យ"),
        l("Paper, stationery, ink and toner", "ក្រដាស សម្ភារៈសរសេរ ទឹកថ្នាំព្រីន"),
        l(
          "For example, 50 cartons of A4 paper, 80 gsm, with five reams per carton.",
          "ឧទាហរណ៍ ក្រដាស A4 ៨០ ក្រាម ចំនួន ៥០ កេស ក្នុងមួយកេសមាន ៥ រ៉ាម។",
        ),
      ],
    ],
    faqs: [
      [
        l("Already have a quote?", "មានសម្រង់តម្លៃរួចហើយមែនទេ?"),
        l(
          "Send us the quote or a screenshot you can share. We’ll look for the same item and quantity, compare costs after delivery and flag differences in warranty or payment terms.",
          "ផ្ញើសម្រង់តម្លៃ ឬរូបថតអេក្រង់ដែលអ្នកអាចចែករំលែកបានមកយើង។ យើងនឹងរកទំនិញប្រភេទ និងចំនួនដូចគ្នា ប្រៀបធៀបតម្លៃសរុបរួមថ្លៃដឹក និងបង្ហាញភាពខុសគ្នានៃការធានា ឬលក្ខខណ្ឌទូទាត់ប្រាក់។",
        ),
      ],
      [
        l("What can I send to get started?", "តើខ្ញុំត្រូវផ្ញើអ្វីខ្លះដើម្បីចាប់ផ្តើម?"),
        l(
          "A short description or a photo is enough. You can also attach a price request, purchase list, or spreadsheet. Include quantities, required features, and delivery locations if you know them. We’ll ask about anything that could change the price.",
          "អ្នកអាចផ្ញើការពិពណ៌នាខ្លីៗ រូបថត សំណើសុំសម្រង់តម្លៃ ឬបញ្ជីទំនិញ។ សូមបន្ថែមចំនួន លក្ខណៈចាំបាច់ និងទីតាំងដឹកជញ្ជូន ប្រសិនបើអ្នកដឹង។ យើងនឹងសួរបន្ថែមអំពីអ្វីដែលអាចប៉ះពាល់ដល់តម្លៃ។",
        ),
      ],
      [
        l(
          "Can you find suppliers outside Phnom Penh?",
          "តើអាចស្វែងរកអ្នកផ្គត់ផ្គង់នៅតាមខេត្តបានទេ?",
        ),
        l(
          "Yes. Tell us the province and district, and how many items you need at each site. We check what suppliers can deliver to each location and show the transport cost separately.",
          "បាន។ សូមប្រាប់ខេត្ត ស្រុក និងចំនួនទំនិញសម្រាប់ទីតាំងនីមួយៗ។ យើងផ្ទៀងផ្ទាត់ការដឹកជញ្ជូនរបស់អ្នកផ្គត់ផ្គង់ និងបង្ហាញថ្លៃដឹកដាច់ដោយឡែក។",
        ),
      ],
      [
        l(
          "What if I need an exact brand or model?",
          "បើខ្ញុំត្រូវការម៉ាក ឬម៉ូដែលជាក់លាក់វិញ?",
        ),
        l(
          "Share a model number, label, or reference photo. We flag any differences and ask before including alternatives. If a shop can only supply part of the order, we show that too.",
          "ផ្ញើលេខម៉ូដែល ស្លាកផលិតផល ឬរូបគំរូ។ យើងបញ្ជាក់ពីភាពខុសគ្នា និងសុំការយល់ព្រមមុនពេលបញ្ចូលជម្រើសផ្សេង។ យើងក៏បញ្ជាក់ដែរ ប្រសិនបើហាងមានទំនិញមិនគ្រប់ចំនួន។",
        ),
      ],
      [
        l(
          "How long does it take to get quotes?",
          "តើត្រូវរង់ចាំប៉ុន្មានថ្ងៃដើម្បីទទួលបានសម្រង់តម្លៃ?",
        ),
        l(
          "We agree on a timeline after reviewing your list. It depends on the item, the quantity, and how quickly suppliers can confirm stock. If you have a deadline, add it to your request.",
          "យើងកំណត់ពេលជាមួយអ្នកក្រោយពិនិត្យបញ្ជី។ រយៈពេលអាស្រ័យលើប្រភេទទំនិញ ចំនួន និងការឆ្លើយតបរបស់អ្នកផ្គត់ផ្គង់។ បើមានថ្ងៃកំណត់ សូមបញ្ជាក់ក្នុងសំណើ។",
        ),
      ],
      [
        l("How much does Keoyet cost?", "តើសេវា Keoyet មានតម្លៃប៉ុន្មាន?"),
        l(
          "There’s no charge to send a request. We’ll confirm the sourcing fee with you before we contact suppliers. Sending your list doesn’t commit you to a purchase.",
          "ការផ្ញើសំណើមិនគិតថ្លៃទេ។ យើងនឹងបញ្ជាក់ថ្លៃសេវាជាមួយអ្នកមុនពេលទាក់ទងអ្នកផ្គត់ផ្គង់។ ការផ្ញើបញ្ជីមិនមែនជាការបញ្ជាទិញទេ។",
        ),
      ],
      [
        l(
          "Can my team still use its own approval process?",
          "តើអាចប្រើនីតិវិធីអនុម័តផ្ទៃក្នុងរបស់យើងបានទេ?",
        ),
        l(
          "Yes. Tell us how many quotes you need, which suppliers are eligible, and what documents your team accepts. Your organization keeps control of approvals and any required public tender.",
          "បាន។ សូមប្រាប់ចំនួនសម្រង់តម្លៃ លក្ខខណ្ឌសម្រាប់អ្នកផ្គត់ផ្គង់ និងឯកសារដែលក្រុមការងាររបស់អ្នកទទួលយក។ ស្ថាប័នរបស់អ្នកគ្រប់គ្រងការអនុម័ត និងការដេញថ្លៃជាសាធារណៈដែលចាំបាច់។",
        ),
      ],
    ],
  };
}
