export type Language = "km" | "en";
export type Channel = "Phone" | "Telegram" | "Email";
export type Contact = {
  email?: string | null;
  telegram?: string | null;
  phone?: string | null;
};

export const phonePattern = /^\+855[1-9]\d{7,8}$/;
// A Cambodian number in one form: 012 345 678 and +855 12 345 678 are the same.
export function phoneNumber(text: string) {
  const digits = text.replace(/[\s().-]/g, "");
  const number =
    "+855" + digits.replace(/^(?:\+|00)?855/, "").replace(/^0/, "");
  return /^\+?\d+$/.test(digits) && phonePattern.test(number) ? number : null;
}
// Office lines cannot have a Telegram account.
const landline = /^\+855(?:2[3-6]|3[2-6]|4[2-4]|5[2-5]|6[2-5]|7[2-5])/;

// Only build links on an operator click. The contact is a single recipient.
// Keep opaque URLs, request IDs and internal notes out of the message.
export function compose(
  channel: Channel,
  contact: Contact,
  message = "",
  lang: Language = "km",
) {
  let base: string, draft: string;
  const text = message.trim();
  if (channel === "Phone") {
    const phone = contact.phone;
    return phone && phonePattern.test(phone)
      ? { url: "tel:" + phone, copyFirst: false }
      : null;
  }
  if (channel === "Email") {
    const email = contact.email;
    if (!email || !/^[a-z0-9_+.'-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email))
      return null;
    const subject =
      lang === "km"
        ? "សំណើសុំសម្រង់តម្លៃ · Keoyet"
        : "Request for quotation · Keoyet";
    base = "mailto:" + email + "?subject=" + encodeURIComponent(subject);
    draft =
      base + "&body=" + encodeURIComponent(text.replace(/\r?\n/g, "\r\n"));
  } else {
    const handle = contact.telegram;
    const phone = contact.phone;
    if (handle) {
      if (!/^@[a-z0-9_]{4,32}$/i.test(handle)) return null;
      base = "https://t.me/" + handle.slice(1);
    } else {
      // Opens the shop's chat if this number is on Telegram and can be found.
      if (!phone || !phonePattern.test(phone) || landline.test(phone))
        return null;
      base = "https://t.me/" + phone;
    }
    draft =
      base +
      "?text=" +
      encodeURIComponent(text.startsWith("@") ? " " + text : text);
  }
  // Don't silently truncate a long RFQ. Offer copy + an addressed blank draft.
  const copyFirst =
    draft.length > 7000 ||
    (channel === "Telegram" && Array.from(text).length > 4096);
  return { url: !text || copyFirst ? base : draft, copyFirst };
}
