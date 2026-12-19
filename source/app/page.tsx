"use client";
import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ClipboardList,
  FileText,
  Globe,
  Menu,
  MessageCircleMore,
  Plus,
  Check,
  X,
  Table2,
  CirclePlus,
} from "lucide-react";
import { content, translate } from "./site";
import { Preview, Example } from "./examples";
import { Intake } from "./intake";

function Logo() {
  return (
    <a className="wordmark" href="#top" aria-label="Keoyet">
      <img src="/favicon.svg" width="35" height="35" alt="" />
      Keoyet
    </a>
  );
}
type Mode = "order" | "example" | null;
const stepIcons = [ClipboardList, MessageCircleMore, Table2];
export default function Home() {
  const [km, setKm] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [step, setStep] = useState(0);
  const [faq, setFaq] = useState<number | null>(null);
  const [panel, setPanel] = useState<Mode>(null);
  const [category, setCategory] = useState(-1);
  const [locked, setLocked] = useState(false);
  const dlg = useRef<HTMLDialogElement>(null);
  const lang = useRef<HTMLDivElement>(null);
  const header = useRef<HTMLElement>(null);
  const l = translate(km),
    msg = content(l);
  const order = (k = -1) => {
    setCategory(k);
    setPanel("order");
    setMenu(false);
    setLangOpen(false);
  };
  const sample = () => {
    setMenu(false);
    setPanel("example");
  };
  const close = () => {
    if (!locked) {
      dlg.current?.close();
      setPanel(null);
    }
  };
  function selectLanguage(isKhmer: boolean) {
    setKm(isKhmer);
    setLangOpen(false);
    setMenu(false);
    try {
      localStorage.setItem("keoyet-language", isKhmer ? "km" : "en");
    } catch {}
  }
  useEffect(() => {
    try {
      setKm(localStorage.getItem("keoyet-language") === "km");
    } catch {}
    function outside(e: PointerEvent) {
      if (!lang.current?.contains(e.target as Node)) setLangOpen(false);
      if (!header.current?.contains(e.target as Node)) setMenu(false);
    }
    function esc(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setLangOpen(false);
        setMenu(false);
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", esc);
    };
  }, []);
  useEffect(() => {
    document.documentElement.lang = km ? "km" : "en";
  }, [km]);
  useEffect(() => {
    const dialog = dlg.current;
    if (!dialog || !panel) return;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [panel]);
  const navItems = msg.nav.map(([id, label]) => (
    <a key={id} href={"#" + id} onClick={() => setMenu(false)}>
      {label}
    </a>
  ));
  const langOptions = [
    ["English", "en"],
    ["ភាសាខ្មែរ", "km"],
  ];
  return (
    <div id="top" className={km ? "khmer site" : "site"}>
      <a href="#main" className="skip">
        {l("Skip to content", "រំលងទៅមាតិកា")}
      </a>
      <header ref={header} className="header">
        <div className="nav-bar shell">
          <Logo />
          <nav aria-label={l("Main", "មេ")} className="main-nav">
            {navItems}
          </nav>
          <div className="utilities">
            <div className="language" ref={lang}>
              <button
                type="button"
                className="lang-trigger"
                aria-label={l("Language, English", "ភាសា ខ្មែរ")}
                aria-controls="langs"
                aria-expanded={langOpen}
                onClick={() => {
                  setLangOpen(!langOpen);
                  setMenu(false);
                }}
              >
                <Globe />
                <span>{l("EN", "ខ្មែរ")}</span>
                <ChevronDown />
              </button>
              <div id="langs" hidden={!langOpen}>
                {langOptions.map(([label, code], i) => (
                  <button
                    key={code}
                    lang={code}
                    onClick={() => selectLanguage(i === 1)}
                    aria-pressed={km === (i === 1)}
                  >
                    {label}
                    {km === (i === 1) && <Check />}
                  </button>
                ))}
              </div>
            </div>
            <button className="primary top-button" onClick={() => order()}>
              {msg.start}
            </button>
            <button
              type="button"
              className="menu-trigger"
              onClick={() => {
                setMenu(!menu);
                setLangOpen(false);
              }}
              aria-controls="menu-nav"
              aria-label={l("Menu", "ម៉ឺនុយ")}
              aria-expanded={menu}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </div>
        <nav id="menu-nav" hidden={!menu} aria-label={l("Mobile", "ទូរសព្ទ")}>
          {navItems}
          <button onClick={sample}>{msg.example}</button>
        </nav>
      </header>
      <main id="main">
        <section className="hero">
          <div className="hero-photo" aria-hidden="true">
            <img
              alt=""
              fetchPriority="high"
              src="/images/phnom-penh.webp"
              width="1880"
              height="836"
            />
          </div>
          <div className="hero-copy">
            <h1>
              {l("Send one request.", "ផ្ញើសំណើតែមួយ")}
              <br />
              {l("We negotiate for you.", "យើងចរចាតម្លៃជូនអ្នក")}
            </h1>
            <p>
              {l(
                "Keoyet finds suppliers in Cambodia and compares quotes including delivery.",
                "Keoyet ស្វែងរកអ្នកផ្គត់ផ្គង់នៅកម្ពុជា និងប្រៀបធៀបតម្លៃរួមទាំងថ្លៃដឹកជញ្ជូន។",
              )}
              <br className="wide-break" />
              {l(
                " No more chasing replies on Telegram, WhatsApp or Facebook.",
                " អ្នកលែងត្រូវតាមសួរហាងម្តងហើយម្តងទៀតតាម Telegram, WhatsApp ឬ Facebook។",
              )}
            </p>
            <div className="cta-pair">
              <button type="button" className="primary" onClick={() => order()}>
                {msg.start}
              </button>
              <button type="button" className="secondary" onClick={sample}>
                <FileText />
                {msg.example}
              </button>
            </div>
          </div>
        </section>
        <section className="bulk-example shell" aria-labelledby="bulk-title">
          <div>
            <h2 id="bulk-title">
              {l("What changed when we asked for 40?", "ពេលយើងសួរតម្លៃសម្រាប់ ៤០ គ្រឿង តើមានអ្វីប្រែប្រួល?")}
            </h2>
            <p>
              {l(
                "One shop quoted $155 for a water dispenser. When we asked about buying 40, the price dropped to $140 each.",
                "ហាងមួយឱ្យតម្លៃម៉ាស៊ីនទឹកក្តៅទឹកត្រជាក់ ១ គ្រឿង ១៥៥ ដុល្លារ។ ពេលយើងសួរតម្លៃសម្រាប់ ៤០ គ្រឿង ហាងបញ្ចុះមកត្រឹម ១៤០ ដុល្លារក្នុងមួយគ្រឿង។",
              )}
            </p>
            <p className="qualification">
              {l(
                "The shop still needed to confirm the rate for all 40, stock and delivery costs.",
                "ហាងនៅត្រូវបញ្ជាក់តម្លៃនេះសម្រាប់ទាំង ៤០ គ្រឿង ចំនួនក្នុងស្តុក និងថ្លៃដឹកជញ្ជូន។",
              )}
            </p>
          </div>
          <p className="savings">
            <strong>{l("$600", "៦០០ ដុល្លារ")}</strong>{" "}
            {l("in potential savings", "ដែលអាចសន្សំបាន")}
          </p>
        </section>
        <section className="workflow shell section-pad" id="how-it-works">
          <div className="walk">
            <h2>{l("How it works", "របៀបប្រើប្រាស់")}</h2>
            <div className="step-list">
              {msg.steps.map(([heading, body], i) => {
                const Icon = stepIcons[i];
                return (
                  <div
                    key={i}
                    className={"step" + (i === step ? " active" : "")}
                  >
                    <button
                      onClick={() => setStep(i)}
                      aria-expanded={i === step}
                      aria-controls={"step-" + i}
                    >
                      <Icon />
                      {heading}
                      <ChevronDown />
                    </button>
                    <p id={"step-" + i} hidden={i !== step}>
                      {body}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
          <Preview l={l} index={step} open={sample} />
        </section>
        <section className="categories section-pad" id="categories">
          <div className="shell">
            <h2>{l("What we source", "មុខទំនិញដែលយើងជួយរក")}</h2>
            <div className="products">
              {msg.kits.map(([title, sub], i) => (
                <button
                  className={"product cat" + i}
                  key={i}
                  onClick={() => order(i)}
                  aria-label={l("Start a request for ", "ផ្ញើសំណើសម្រាប់ ") + title}
                >
                  <div className="product-img">
                    <div className="photo" />
                  </div>
                  <div className="product-title">
                    <strong>{title}</strong>
                    <CirclePlus />
                  </div>
                  <p>{sub}</p>
                </button>
              ))}
            </div>
            <p className="other">
              {l("Looking for something else?", "កំពុងរកទំនិញផ្សេងទៀត?")}{" "}
              <button className="text-link" onClick={() => order()}>
                {l("Send us your list", "ផ្ញើបញ្ជីមកយើង")}
              </button>
            </p>
          </div>
        </section>
        <section className="faq section-pad shell" id="faq">
          <h2>
            {l("Frequently asked", "សំណួរដែល")}
            <br className="wide-break" />
            {l(" questions", "សួរញឹកញាប់")}
          </h2>
          <div className="questions">
            {msg.faqs.map(([question, answer], i) => (
              <div className="question" key={i}>
                <h3>
                  <button
                    aria-controls={"answer-" + i}
                    aria-expanded={faq === i}
                    onClick={() => setFaq(faq === i ? null : i)}
                  >
                    {question}
                    <Plus />
                  </button>
                </h3>
                <p id={"answer-" + i} hidden={faq !== i}>
                  {answer}
                </p>
              </div>
            ))}
          </div>
        </section>
        <section className="close-cta">
          <div className="shell">
            <h2>{l("What do you need to buy?", "តើអ្នកត្រូវការទិញអ្វីខ្លះ?")}</h2>
            <p>
              {l(
                "Start with a message, a photo, or a file in Khmer or English.",
                "ផ្ញើសារ រូបថត ឬឯកសារជាភាសាខ្មែរ ឬអង់គ្លេស។",
              )}
            </p>
            <button className="primary" onClick={() => order()}>
              {msg.start}
            </button>
          </div>
        </section>
      </main>
      <footer className="shell">
        <Logo />
        <nav aria-label={l("Footer", "បាតទំព័រ")}>{navItems}</nav>
        <span>© {new Date().getFullYear()} Keoyet</span>
      </footer>
      <dialog
        ref={dlg}
        aria-labelledby="dialog-title"
        className={panel === "example" ? "sample-dialog" : "form-dialog"}
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
      >
        {panel && (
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
            {panel === "example" ? (
              <Example l={l} start={() => order()} />
            ) : (
              <Intake
                selectLanguage={selectLanguage}
                l={l}
                km={km}
                category={category}
                finish={close}
                setLocked={setLocked}
              />
            )}
          </div>
        )}
      </dialog>
    </div>
  );
}
