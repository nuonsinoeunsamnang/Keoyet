"use client";
import { useEffect, useRef, useState } from "react";
import {
  Check,
  ClipboardList,
  MessageCircleMore,
  Minus,
  Plus,
  Send,
  ShieldCheck,
  Table2,
  X,
} from "lucide-react";
import { content, profile, translate } from "./site";
import { Shortlist } from "./shortlist";
import { Intake } from "./intake";

function Logo() {
  return (
    <a className="wordmark" href="#top" aria-label="Keoyet">
      <img src="/logo.svg" width="121" height="40" alt="" />
    </a>
  );
}
const stepIcons = [ClipboardList, MessageCircleMore, Table2];
export default function Home() {
  const [km, setKm] = useState(false);
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState(-1);
  const [locked, setLocked] = useState(false);
  const dlg = useRef<HTMLDialogElement>(null);
  const l = translate(km),
    msg = content(l);
  const tgUrl = profile.telegram ? `https://t.me/${profile.telegram}` : "";
  const hasContact = Boolean(
    profile.founderName ||
      profile.telegram ||
      profile.phone ||
      profile.email ||
      profile.registrationEn,
  );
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
      const url = new URL(window.location.href);
      url.searchParams.set("lang", isKhmer ? "km" : "en");
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    } catch {}
  }
  useEffect(() => {
    let fromUrl: string | null = null;
    let saved: string | null = null;
    try {
      fromUrl = new URLSearchParams(window.location.search).get("lang");
      saved = localStorage.getItem("keoyet-language");
    } catch {}
    if (fromUrl === "km" || fromUrl === "en") setKm(fromUrl === "km");
    else setKm(saved ? saved === "km" : navigator.language.startsWith("km"));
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
            {msg.startShort}
          </button>
        </div>
      </header>
      <main id="main">
        <section className="hero">
          <div className="shell">
            <div>
              <p className="eyebrow">{msg.eyebrow}</p>
              <h1>{msg.headline}</h1>
              <p className="lead">{msg.lead}</p>
              <div className="cta-group">
                {tgUrl ? (
                  <>
                    <a className="primary gold tg-primary" href={tgUrl} target="_blank" rel="noopener">
                      <Send aria-hidden="true" />
                      {msg.telegramCta}
                    </a>
                    <button type="button" className="ghost-link form-secondary" data-open-form="" onClick={() => order()}>
                      {msg.uploadAlt}
                    </button>
                    <button type="button" className="primary gold form-desktop" data-open-form="" onClick={() => order()}>
                      {msg.start}
                    </button>
                    <a className="ghost-link tg-desktop" href={tgUrl} target="_blank" rel="noopener">
                      <Send aria-hidden="true" />
                      {msg.telegramAsk}
                    </a>
                  </>
                ) : (
                  <button type="button" className="primary gold" data-open-form="" onClick={() => order()}>
                    {msg.start}
                  </button>
                )}
              </div>
              <p className="fee">{msg.fee}</p>
              {profile.founderName && (
                <p className="hero-owner">
                  {l(
                    `Run by ${profile.founderName}, Phnom Penh · Human-checked`,
                    `ដឹកនាំដោយ ${profile.founderName} នៅភ្នំពេញ · ពិនិត្យដោយមនុស្សផ្ទាល់`,
                  )}
                </p>
              )}
            </div>
            <Shortlist l={l} />
          </div>
        </section>
        <section className="pain shell">
          <h2>
            {l(
              "Finding the item is easy. Finding a supplier you’re allowed to buy from is hard.",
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
        <section className="trust shell">
          <h2>
            {l(
              "Why buyers can trust this with a real list",
              "ហេតុអ្វីអ្នកទិញអាចទុកចិត្តផ្ញើបញ្ជីមកយើង",
            )}
          </h2>
          <ul className="trust-grid">
            {msg.trust.map(([title, body], i) => (
              <li key={i}>
                <ShieldCheck aria-hidden="true" />
                <div>
                  <h3>{title}</h3>
                  <p>{body}</p>
                </div>
              </li>
            ))}
          </ul>
          {hasContact && (
            <div className="owner-strip">
              {profile.founderName && (
                <strong>
                  {l(
                    `${profile.founderName} · Keoyet, Phnom Penh`,
                    `${profile.founderName} · Keoyet ភ្នំពេញ`,
                  )}
                </strong>
              )}
              {(profile.registrationEn || profile.registrationKm) && (
                <p>{l(profile.registrationEn, profile.registrationKm)}</p>
              )}
              <div className="contact-links">
                {tgUrl && (
                  <a href={tgUrl} target="_blank" rel="noopener">
                    @{profile.telegram}
                  </a>
                )}
                {profile.phone && (
                  <a href={`tel:${profile.phone.replace(/\s+/g, "")}`}>
                    {profile.phone}
                  </a>
                )}
                {profile.email && (
                  <a href={`mailto:${profile.email}`}>{profile.email}</a>
                )}
                {profile.linkedin && (
                  <a href={profile.linkedin} target="_blank" rel="noopener">
                    LinkedIn
                  </a>
                )}
              </div>
            </div>
          )}
        </section>
        <section className="pilot">
          <div className="shell">
            <div className="pilot-card">
              <h2>{msg.pilot.heading}</h2>
              <p className="pilot-lead">{msg.pilot.lead}</p>
              <div className="pilot-cols">
                <div>
                  <h3>{msg.pilot.includedTitle}</h3>
                  <ul>
                    {msg.pilot.included.map((item, i) => (
                      <li key={i}>
                        <Check aria-hidden="true" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3>{msg.pilot.excludedTitle}</h3>
                  <ul className="excluded">
                    {msg.pilot.excluded.map((item, i) => (
                      <li key={i}>
                        <Minus aria-hidden="true" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              <p className="pilot-pay">{msg.pilot.pay}</p>
              <div className="cta-group">
                <button type="button" className="primary" onClick={() => order()}>
                  {l("Start $99 pilot — send list", "ចាប់ផ្ដើមសាកល្បង $99 — ផ្ញើបញ្ជី")}
                </button>
                {tgUrl && (
                  <a className="text-link inline-cta" href={tgUrl} target="_blank" rel="noopener">
                    <Send aria-hidden="true" />
                    {msg.telegramAsk}
                  </a>
                )}
              </div>
            </div>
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
            <h2>
              {l(
                "Have a list waiting in your inbox or Telegram?",
                "មានបញ្ជីទំនិញរង់ចាំទិញមែនទេ?",
              )}
            </h2>
            <div className="kits">
              {msg.kits.map(([title, examples], i) => (
                <button type="button" key={i} onClick={() => order(i)}>
                  <strong>{title}</strong>
                  <span>{examples}</span>
                </button>
              ))}
            </div>
            <div className="cta-group">
              <button type="button" className="primary gold" onClick={() => order()}>
                {msg.start}
              </button>
              {tgUrl && (
                <a className="ghost-link" href={tgUrl} target="_blank" rel="noopener">
                  <Send aria-hidden="true" />
                  {msg.telegramAsk}
                </a>
              )}
            </div>
          </div>
        </section>
      </main>
      <footer className="shell">
        <Logo />
        <div className="footer-meta">
          <span>
            {l(
              `© ${new Date().getFullYear()} Keoyet · Phnom Penh · Your list stays private.`,
              `© ${new Date().getFullYear()} Keoyet · ភ្នំពេញ · រក្សាការសម្ងាត់បញ្ជីរបស់អ្នក។`,
            )}
          </span>
          {hasContact && (
            <div className="contact-links">
              {tgUrl && (
                <a href={tgUrl} target="_blank" rel="noopener">
                  @{profile.telegram}
                </a>
              )}
              {profile.phone && (
                <a href={`tel:${profile.phone.replace(/\s+/g, "")}`}>
                  {profile.phone}
                </a>
              )}
              {profile.email && (
                <a href={`mailto:${profile.email}`}>{profile.email}</a>
              )}
            </div>
          )}
        </div>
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
