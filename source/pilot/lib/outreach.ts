export type Language = "km" | "en";
export type Channel = "Email" | "Telegram";
export type Contact = { email?: string | null; telegram?: string | null };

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
    if (!handle || !/^@[a-z0-9_]{4,32}$/i.test(handle)) return null;
    base = "https://t.me/" + handle.slice(1);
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
