// Send one marked test request through the live intake, as keoyet.com would.
import { pathToFileURL } from "node:url";

export const defaultOrigin = "https://keoyet.nuonsinoeunsamnang.workers.dev";

export async function runSmoke({
  origin = defaultOrigin,
  fetchImpl = fetch,
} = {}) {
  const form = new FormData();
  for (const [key, value] of Object.entries({
    submissionId: crypto.randomUUID(),
    name: "Keoyet test",
    contact: "@keoyet_test",
    organization: "",
    locale: "en",
    description:
      "TEST ONLY\nAutomatic check of the live intake. No supplier search.",
    delivery: "Phnom Penh",
    neededBy: "",
  }))
    form.set(key, value);
  form.set("attachment", new Blob(["%PDF-1.5 test"]), "test-only.pdf");
  const res = await fetchImpl(origin + "/api/requests", {
    method: "POST",
    headers: { Origin: "https://keoyet.com" },
    body: form,
  });
  const text = await res.text();
  let reference = "";
  try {
    reference = res.ok ? JSON.parse(text).reference : "";
  } catch {
    reference = "";
  }
  if (
    !/^KY-[A-F0-9]{10}$/.test(reference) ||
    res.headers.get("access-control-allow-origin") !== "https://keoyet.com"
  )
    throw Error(`Intake failed: ${res.status} ${text.slice(0, 200)}`);
  const anonymous = await fetchImpl(origin + "/api/pilot");
  if (anonymous.status !== 401) throw Error("The inbox is open to anyone.");
  return { reference };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const { reference } = await runSmoke();
  console.log("Saved", reference, "with its file. The inbox stays private.");
}
