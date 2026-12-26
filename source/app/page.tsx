"use client";
import { useEffect, useRef, useState } from "react";
import { ClipboardList, MessageCircleMore, Plus, Table2, X } from "lucide-react";
import { content, translate } from "./site";
import { Shortlist } from "./shortlist";
import { Intake } from "./intake";

function Logo() {
  return (
    <a className="wordmark" href="#top" aria-label="Keoyet">
      <img src="/logo.svg" width="121" height="40" alt="" />
    </a>
  );
}
const clients = [
  {
    name: "Klem Learning Center",
    url: "https://nuonsinoeunsamnang.github.io/klem-learning-center/",
    logo: "/clients/klem.webp",
    width: 88,
    height: 88,
  },
  {
    name: "Bakheng Education",
    url: "https://www.bakheng.tech/",
    logo: "/clients/bakheng.png",
    width: 177,
    height: 64,
  },
];
const stepIcons = [ClipboardList, MessageCircleMore, Table2];
export default function Home() {
  const [km, setKm] = useState(false);
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState(-1);
  const [locked, setLocked] = useState(false);
  const dlg = useRef<HTMLDialogElement>(null);
  const l = translate(km),
    msg = content(l);
  const order = (k = -1) => {
    setCategory(k);
    setOpen(true);
  };
  const close = () => {
    if (!locked) {
      dlg.current?.close();
      setOpen(false);
    }
  };
  function selectLanguage(isKhmer: boolean) {
    setKm(isKhmer);
    try {
      localStorage.setItem("keoyet-language", isKhmer ? "km" : "en");
    } catch {}
  }
  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem("keoyet-language");
    } catch {}
    setKm(saved ? saved === "km" : navigator.language.startsWith("km"));
  }, []);
  useEffect(() => {
    document.documentElement.lang = km ? "km" : "en";
  }, [km]);
  useEffect(() => {
    const dialog = dlg.current;
    if (!dialog || !open) return;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);
  return (
    <div id="top" className={km ? "khmer site" : "site"}>
      <a href="#main" className="skip">
        {l("Skip to content", "រំលងទៅមាតិកា")}
      </a>
      <header className="header">
        <div className="nav-bar shell">
          <Logo />
          <button
            type="button"
            className="lang"
            lang={km ? "en" : "km"}
            onClick={() => selectLanguage(!km)}
          >
            {km ? "English" : "ខ្មែរ"}
          </button>
          <button type="button" className="primary top-button" onClick={() => order()}>
            {msg.start}
          </button>
        </div>
      </header>
      <main id="main">
        <section className="hero">
          <div className="shell">
            <div>
              <h1>
                <span>{l("Need three quotes?", "ត្រូវការសម្រង់តម្លៃបី?")}</span>{" "}
                <span>
                  {l(
                    "We find registered suppliers.",
                    "យើងរកអ្នកផ្គត់ផ្គង់ដែលបានចុះបញ្ជី។",
                  )}
                </span>
              </h1>
              <p className="lead">
                {l(
                  "Send your list. We contact suppliers in Cambodia, ask for their registration papers, and put their quotes on one page for you to compare.",
                  "ផ្ញើបញ្ជីទំនិញមកយើង។ យើងទាក់ទងអ្នកផ្គត់ផ្គង់នៅកម្ពុជា សុំឯកសារចុះបញ្ជី រួចដាក់សម្រង់តម្លៃក្នុងមួយទំព័រឱ្យអ្នកប្រៀបធៀប។",
                )}
              </p>
              <button type="button" className="primary gold" onClick={() => order()}>
                {msg.start}
              </button>
              <p className="fee">{msg.fee}</p>
            </div>
            <Shortlist l={l} />
          </div>
        </section>
        <section className="clients">
          <div className="shell">
            <h2>{l("Our clients", "អតិថិជនរបស់យើង")}</h2>
            <ul>
              {clients.map(({ name, url, logo, width, height }) => (
                <li key={name}>
                  <a href={url} target="_blank" rel="noopener">
                    <img src={logo} width={width} height={height} alt={name} />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </section>
        <section className="pain shell">
          <h2>
            {l(
              "Finding the item is easy. Finding a supplier you can buy from is not.",
              "រកទំនិញគឺងាយ។ រកអ្នកផ្គត់ផ្គង់ដែលស្ថាប័នអាចទិញបាន ទើបពិបាក។",
            )}
          </h2>
          <ul>
            {msg.pains.map(([problem, answer], i) => (
              <li key={i}>
                <p>{problem}</p>
                <strong>{answer}</strong>
              </li>
            ))}
          </ul>
        </section>
        <section className="how">
          <div className="shell">
            <h2>{l("How it works", "របៀបប្រើប្រាស់")}</h2>
            <ol>
              {msg.steps.map(([heading, body], i) => {
                const Icon = stepIcons[i];
                return (
                  <li key={i}>
                    <Icon aria-hidden="true" />
                    <h3>{heading}</h3>
                    <p>{body}</p>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>
        <section className="faq shell">
          <h2>{l("Questions", "សំណួរ")}</h2>
          <div>
            {msg.faqs.map(([question, answer], i) => (
              <details key={i}>
                <summary>
                  {question}
                  <Plus aria-hidden="true" />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="close-cta">
          <div className="shell">
            <h2>{l("What do you need to buy?", "តើអ្នកត្រូវការទិញអ្វីខ្លះ?")}</h2>
            <div className="kits">
              {msg.kits.map(([title, examples], i) => (
                <button type="button" key={i} onClick={() => order(i)}>
                  <strong>{title}</strong>
                  <span>{examples}</span>
                </button>
              ))}
            </div>
            <button type="button" className="primary gold" onClick={() => order()}>
              {msg.start}
            </button>
          </div>
        </section>
      </main>
      <footer className="shell">
        <Logo />
        <span>© {new Date().getFullYear()} Keoyet</span>
      </footer>
      <dialog
        ref={dlg}
        aria-labelledby="dialog-title"
        className="form-dialog"
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
      >
        {open && (
          <div className="dialog-body">
            <button
              type="button"
              className="close"
              aria-label={l("Close", "បិទ")}
              onClick={close}
              disabled={locked}
            >
              <X />
            </button>
            <Intake
              selectLanguage={selectLanguage}
              l={l}
              km={km}
              category={category}
              finish={close}
              setLocked={setLocked}
            />
          </div>
        )}
      </dialog>
    </div>
  );
}
