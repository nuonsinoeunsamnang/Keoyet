import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import type { Answer, BuyerView } from "@/lib/buyer";
import BuyerPage from "./page";

// The key sits after the # so it never reaches a server log or another site.
const call = (init?: RequestInit) =>
  fetch("/api/buyer", {
    cache: "no-store",
    ...init,
    headers: { "x-page-key": location.hash.slice(1), ...init?.headers },
  });

function App() {
  const [view, put] = useState<BuyerView>();
  const [state, set] = useState<"loading" | "gone" | "error">("loading");
  async function load() {
    set("loading");
    try {
      const res = await call();
      if (res.ok) put(await res.json());
      else set(res.status === 404 ? "gone" : "error");
    } catch {
      set("error");
    }
  }
  useEffect(() => {
    load();
  }, []);
  async function send(answer: Answer) {
    const res = await call({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: crypto.randomUUID(),
        answer: { ...answer, page: view!.id },
      }),
    });
    if (!res.ok) throw Error();
  }
  if (view) return <BuyerPage view={view} send={send} />;
  return (
    <main className="buyer">
      <img src="/logo.svg" alt="Keoyet" height="28" />
      {state === "loading" ? (
        <p>កំពុងបើក… Loading…</p>
      ) : state === "gone" ? (
        <p>
          តំណនេះលែងដំណើរការហើយ។ សូមសុំតំណថ្មី។
          <br />
          This link no longer works. Please ask for a new one.
        </p>
      ) : (
        <>
          <p>
            មិនអាចបើកបានទេ។ សូមព្យាយាមម្តងទៀត។
            <br />
            Could not open the page. Please try again.
          </p>
          <button className="send" onClick={load}>
            ព្យាយាមម្តងទៀត · Try again
          </button>
        </>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
