"use client";
import { useEffect, useRef, useState } from "react";
import { Check, Plus, Send, X } from "lucide-react";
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

export default function Home() {
  const [km, setKm] = useState(false);
  const [open, setOpen] = useState(false);
  const [locked, setLocked] = useState(false);
  const dlg = useRef<HTMLDialogElement>(null);
  const l = translate(km),
    msg = content(l);
  const tgUrl = profile.telegram ? `https://t.me/${profile.telegram}` : "";
  const phoneHref = profile.phone ? `tel:${profile.phone.replace(/\s+/g, "")}` : "";
  const regLine =
    profile.registrationEn || profile.registrationKm
      ? l(profile.registrationEn, profile.registrationKm)
      : msg.unregistered;
  const ownerBits = [
    profile.founderName,
    l("Phnom Penh", "ភ្នំពេញ"),
  ].filter(Boolean);

  const openForm = () => setOpen(true);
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

  const primaryCta = tgUrl ? (
    <a className="primary gold" href={tgUrl} target="_blank" rel="noopener">
      <Send aria-hidden="true" />
      {msg.telegramCta}
    </a>
  ) : (
    <button
      type="button"
      className="primary gold"
      data-open-form=""
      onClick={openForm}
    >
      {msg.formCta}
    </button>
  );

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
        </div>
      </header>
      <main id="main">
        <section className="hero">
          <div className="shell hero-grid">
            <div className="hero-copy">
              <p className="eyebrow">{msg.eyebrow}</p>
              <h1>{msg.headline}</h1>
              <p className="lead">{msg.lead}</p>
              <div className="cta-group">
                {primaryCta}
                {tgUrl && (
                  <button
                    type="button"
                    className="ghost-link"
                    data-open-form=""
                    onClick={openForm}
                  >
                    {msg.formLink}
                  </button>
                )}
              </div>
              <p className="fee">{msg.priceLine}</p>
              <p className="hero-owner">
                {profile.photo && (
                  <img
                    className="hero-avatar"
                    src={profile.photo}
                    width="24"
                    height="24"
                    alt=""
                  />
                )}
                <span>{ownerBits.join(", ")}</span>
              </p>
            </div>
            <div className="sample-col">
              <Shortlist l={l} />
              <p className="steps-line">{msg.steps}</p>
            </div>
          </div>
        </section>

        <section className="owner shell">
          <h2>{msg.ownerHeading}</h2>
          <div className="owner-row">
            {profile.photo && (
              <img
                className="owner-photo"
                src={profile.photo}
                width="64"
                height="64"
                alt={profile.founderName || "Keoyet"}
              />
            )}
            <div className="owner-info">
              <p className="owner-name">{ownerBits.join(", ")}</p>
              {(phoneHref || tgUrl || profile.email) && (
                <div className="contact-links">
                  {phoneHref && <a href={phoneHref}>{profile.phone}</a>}
                  {tgUrl && (
                    <a href={tgUrl} target="_blank" rel="noopener">
                      @{profile.telegram}
                    </a>
                  )}
                  {profile.email && (
                    <a href={`mailto:${profile.email}`}>{profile.email}</a>
                  )}
                </div>
              )}
              <p className="owner-status">{regLine}</p>
            </div>
          </div>
          <ul className="trust-list">
            {msg.trust.map((item, i) => (
              <li key={i}>
                <Check aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="faq-band">
          <div className="shell">
            <h2>{msg.faqHeading}</h2>
            <div className="faq-list">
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
            <div className="close-action">
              {primaryCta}
              {tgUrl && (
                <button
                  type="button"
                  className="text-link inline-cta"
                  onClick={openForm}
                >
                  {msg.formLink}
                </button>
              )}
            </div>
          </div>
        </section>
      </main>
      <footer className="shell footer">
        <span>
          {[
            "Keoyet",
            l("Phnom Penh", "ភ្នំពេញ"),
            profile.phone,
            profile.telegram ? `@${profile.telegram}` : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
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
              finish={close}
              setLocked={setLocked}
            />
          </div>
        )}
      </dialog>
    </div>
  );
}
