export type L = (english: string, khmer: string) => string;
export const translate =
  (khmer: boolean): L =>
  (e, k) =>
    khmer ? k : e;
export function content(l: L) {
  return {
    start: l("Send your list", "ផ្ញើបញ្ជីទំនិញ"),
    fee: l(
      "Free to send. We agree any fee with you before we contact suppliers.",
      "ផ្ញើដោយឥតគិតថ្លៃ។ យើងបញ្ជាក់ថ្លៃសេវាជាមួយអ្នក មុនទាក់ទងអ្នកផ្គត់ផ្គង់។",
    ),
    pains: [
      [
        l("The shop has it, but isn’t registered.", "ហាងមានទំនិញ តែមិនបានចុះបញ្ជី។"),
        l("We ask about registration first.", "យើងសួរពីការចុះបញ្ជីមុនគេ។"),
      ],
      [
        l("Getting the papers takes days.", "ការសុំឯកសារចំណាយពេលច្រើនថ្ងៃ។"),
        l(
          "We chase them and show you what’s missing.",
          "យើងតាមសុំជំនួសអ្នក ហើយបង្ហាញឯកសារណាដែលនៅខ្វះ។",
        ),
      ],
      [
        l(
          "Prices are scattered across chats and calls.",
          "តម្លៃនៅរាយប៉ាយក្នុងសារ និងការហៅទូរសព្ទ។",
        ),
        l(
          "You get every quote on one page, with delivery.",
          "អ្នកទទួលបានសម្រង់តម្លៃទាំងអស់ក្នុងមួយទំព័រ រួមទាំងថ្លៃដឹក។",
        ),
      ],
    ],
    steps: [
      [
        l("Send your list", "ផ្ញើបញ្ជីទំនិញ"),
        l(
          "A message, photo or file, in Khmer or English.",
          "ជាសារ រូបថត ឬឯកសារ ជាភាសាខ្មែរ ឬអង់គ្លេស។",
        ),
      ],
      [
        l("We contact suppliers", "យើងទាក់ទងអ្នកផ្គត់ផ្គង់"),
        l(
          "We ask for their papers, price, stock, delivery and payment terms.",
          "យើងសុំឯកសារ តម្លៃ ចំនួនក្នុងស្តុក ការដឹកជញ្ជូន និងលក្ខខណ្ឌទូទាត់ប្រាក់។",
        ),
      ],
      [
        l("You choose", "អ្នកជ្រើសរើស"),
        l(
          "Compare on one page, then approve and pay the supplier directly.",
          "ប្រៀបធៀបក្នុងមួយទំព័រ រួចអនុម័ត និងបង់ប្រាក់ឱ្យអ្នកផ្គត់ផ្គង់ដោយផ្ទាល់។",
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
        l("Which papers do you ask for?", "តើអ្នកសុំឯកសារអ្វីខ្លះ?"),
        l(
          "Business registration, this year’s patent tax certificate and VAT status. Tell us if your team needs others. We show what each supplier sent. Your team makes the final check.",
          "ការចុះបញ្ជីអាជីវកម្ម ប័ណ្ណប៉ាតង់ឆ្នាំនេះ និងស្ថានភាពអាករ VAT។ សូមប្រាប់យើង បើក្រុមការងាររបស់អ្នកត្រូវការឯកសារផ្សេងទៀត។ យើងបង្ហាញអ្វីដែលអ្នកផ្គត់ផ្គង់ម្នាក់ៗបានផ្ញើមក។ ក្រុមការងាររបស់អ្នកជាអ្នកពិនិត្យចុងក្រោយ។",
        ),
      ],
      [
        l("What if you can’t find three?", "ចុះបើរកមិនបានបី?"),
        l(
          "We tell you how many we found and what is missing, so you can decide what to do next.",
          "យើងប្រាប់អ្នកពីចំនួនដែលរកបាន និងអ្វីដែលនៅខ្វះ ដើម្បីឱ្យអ្នកសម្រេចជំហានបន្ទាប់។",
        ),
      ],
      [
        l("How long does it take?", "តើត្រូវចំណាយពេលប៉ុន្មាន?"),
        l(
          "It depends on the items and how fast suppliers reply. We agree a date with you after reading your list.",
          "អាស្រ័យលើទំនិញ និងល្បឿនឆ្លើយតបរបស់អ្នកផ្គត់ផ្គង់។ យើងកំណត់ថ្ងៃជាមួយអ្នក ក្រោយពិនិត្យបញ្ជី។",
        ),
      ],
      [
        l("What does it cost?", "តើថ្លៃសេវាប៉ុន្មាន?"),
        l(
          "Sending a list is free and doesn’t commit you to buy. We confirm any fee with you before we contact suppliers.",
          "ការផ្ញើបញ្ជីមិនគិតថ្លៃ និងមិនតម្រូវឱ្យទិញទេ។ យើងបញ្ជាក់ថ្លៃសេវាជាមួយអ្នក មុនទាក់ទងអ្នកផ្គត់ផ្គង់។",
        ),
      ],
      [
        l("Can we keep our own approval process?", "តើយើងអាចរក្សានីតិវិធីអនុម័តផ្ទៃក្នុងបានទេ?"),
        l(
          "Yes. Your organization keeps control of approvals and any public tender it has to run.",
          "បាន។ ស្ថាប័នរបស់អ្នកគ្រប់គ្រងការអនុម័ត និងការដេញថ្លៃជាសាធារណៈដែលចាំបាច់។",
        ),
      ],
    ],
  };
}
