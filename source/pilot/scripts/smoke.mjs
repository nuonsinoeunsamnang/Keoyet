// Send one marked test request through the live intake, as keoyet.com would.
const origin = "https://keoyet.nuonsinoeunsamnang.workers.dev";
const form = new FormData();
for (const [key, value] of Object.entries({
  submissionId: crypto.randomUUID(),
  name: "Keoyet test",
  contact: "@keoyet_test",
  organization: "",
  locale: "en",
  description: "TEST ONLY\nAutomatic check of the live intake. No supplier search.",
  delivery: "Phnom Penh",
  neededBy: "",
}))
  form.set(key, value);
form.set("attachment", new Blob(["%PDF-1.5 test"]), "test-only.pdf");
const res = await fetch(origin + "/api/requests", {
  method: "POST",
  headers: { Origin: "https://keoyet.com" },
  body: form,
});
const text = await res.text();
const reference = res.ok && JSON.parse(text).reference;
if (
  !/^KY-[A-F0-9]{10}$/.test(reference) ||
  res.headers.get("access-control-allow-origin") !== "https://keoyet.com"
)
  throw Error(`Intake failed: ${res.status} ${text.slice(0, 200)}`);
const anonymous = await fetch(origin + "/api/pilot");
if (anonymous.status !== 401) throw Error("The inbox is open to anyone.");
console.log("Saved", reference, "with its file. The inbox stays private.");
