"use client";
import { useEffect, useState, useRef } from "react";
import {
  Mail,
  Phone,
  Send,
  Volume2,
  Square,
  Download,
  Share2,
} from "lucide-react";
import {
  compose,
  phoneNumber,
  type Channel,
  type Contact,
  type Language,
} from "@/lib/outreach";

export function ContactButtons({
  contact,
  text,
  lang,
  demo,
  onOpen,
}: {
  contact: Contact;
  text?: string;
  lang?: Language;
  demo: boolean;
  onOpen?: (channel: Channel) => void;
}) {
  const [notice, show] = useState("");
  const available = (["Phone", "Telegram", "Email"] as const).filter(
    (channel) => compose(channel, contact),
  );
  if (!available.length) return null;
  function open(channel: Channel) {
    const link = compose(channel, contact, text, lang);
    if (!link) return;
    if (demo) {
      show(
        channel === "Phone"
          ? "Practice only. No call made."
          : "Practice only · " + channel + " draft ready. No app opened.",
      );
    } else {
      show("");
      if (link.copyFirst) {
        show(
          "Long draft · Paste the copied text in " +
            channel +
            ". Split long messages if needed.",
        );
        try {
          navigator.clipboard
            .writeText(text!)
            .catch(() =>
              show(
                "Copy the draft manually and paste it into " + channel + ".",
              ),
            );
        } catch {
          show("Copy the draft manually and paste it into " + channel + ".");
        }
      }
      if (channel !== "Telegram") window.location.href = link.url;
      else window.open(link.url, "_blank", "noopener,noreferrer");
    }
    onOpen?.(channel);
  }
  return (
    <>
      {available.map((channel) => {
        const to =
          channel === "Email"
            ? contact.email
            : channel === "Phone"
              ? contact.phone
              : (contact.telegram ?? contact.phone);
        const Icon = { Phone, Telegram: Send, Email: Mail }[channel];
        return (
          <button
            className="channel"
            type="button"
            key={channel}
            title={to ?? ""}
            disabled={channel !== "Phone" && text !== undefined && !text.trim()}
            onClick={() => open(channel)}
          >
            <Icon size={17} />
            {text === undefined ? to : channel === "Phone" ? "Call" : channel}
          </button>
        );
      })}
      {notice && <small role="status">{notice}</small>}
    </>
  );
}

function makeLocalMp3(
  text: string,
  lang: Language,
  signal: AbortSignal,
  progress: (message: string) => void,
  manual: (url: string) => void,
  file?: File,
) {
  return new Promise<Blob>((resolve, reject) => {
    const worker = new Worker("/voice-v1/worker.js", { type: "module" });
    function finish() {
      worker.terminate();
      signal.removeEventListener("abort", cancel);
    }
    function cancel() {
      finish();
      reject(new Error("Cancelled."));
    }
    signal.addEventListener("abort", cancel, { once: true });
    worker.onerror = () => {
      finish();
      reject(
        new Error("Unable to start the voice engine. Refresh and try again."),
      );
    };
    worker.onmessage = ({ data }) => {
      if (data.message) {
        progress(data.message);
        return;
      }
      finish();
      if (data.download) manual(data.download);
      if (data.error) reject(new Error(data.error));
      else resolve(data.audio);
    };
    worker.postMessage({ text, lang, file });
  });
}

export function VoiceNote({
  text,
  lang,
  ready,
  onExport,
}: {
  text: string;
  lang: Language;
  ready: boolean;
  onExport: () => void;
}) {
  const [playing, play] = useState(false);
  const [status, notify] = useState("");
  const [busy, lock] = useState(false);
  const [audio, setAudio] = useState<File>();
  const [src, setSrc] = useState("");
  const [manual, setManual] = useState("");
  const km = lang === "km";
  const invalid = !text.trim() || text.length > 2500;
  const player = useRef<HTMLAudioElement>(null);
  // Start loading the device voice list before the first playback gesture.
  useEffect(() => {
    window.speechSynthesis?.getVoices();
  }, []);
  const pending = useRef<AbortController | null>(null);
  const utterance = useRef<SpeechSynthesisUtterance | null>(null);
  function stop() {
    if (utterance.current) {
      utterance.current = null;
      window.speechSynthesis.cancel();
    }
    play(false);
  }
  useEffect(() => {
    // Never leave stale audio available after changing the inquiry or language.
    setAudio(undefined);
    setManual("");
    notify("");
    lock(false);
    return () => {
      pending.current?.abort();
      stop();
    };
  }, [text, lang]);
  useEffect(() => {
    if (!audio) {
      setSrc("");
      return;
    }
    const url = URL.createObjectURL(audio);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [audio]);
  function preview() {
    if (playing) return stop();
    notify("");
    player.current?.pause();
    const engine = window.speechSynthesis;
    const voice = engine
      ?.getVoices()
      .find(
        (v) => v.localService && v.lang.toLowerCase().split(/[-_]/)[0] === lang,
      );
    if (!voice)
      return notify(
        "No local " +
          (lang === "km" ? "Khmer" : "English") +
          " voice found. Use Create MP3 to hear your draft.",
      );
    const speech = new SpeechSynthesisUtterance(text);
    speech.voice = voice;
    speech.lang = voice.lang;
    speech.onend = speech.onerror = (e: SpeechSynthesisEvent) => {
      if (utterance.current !== speech) return;
      utterance.current = null;
      play(false);
      if (e.type === "error")
        notify("Device playback failed. Check the installed voice.");
    };
    utterance.current = speech;
    play(true);
    engine.speak(speech);
  }
  async function generate(cloud = false, file?: File) {
    if (busy || invalid) return;
    stop();
    notify("Preparing voice…");
    setManual("");
    lock(true);
    const controller = new AbortController();
    pending.current = controller;
    const { signal } = controller;
    try {
      let blob: Blob;
      if (cloud && ready) {
        const res = await fetch("/api/pilot?voice=1", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, lang }),
          signal,
        });
        if (
          !res.ok ||
          !res.headers.get("content-type")?.startsWith("audio/mpeg")
        )
          throw Error(
            "Cloud voice unavailable. Try Create MP3 on this device.",
          );
        blob = await res.blob();
      } else {
        blob = await makeLocalMp3(text, lang, signal, notify, setManual, file);
      }
      if (!blob?.size) throw Error("No sound generated. Try a shorter draft.");
      if (!signal.aborted) {
        setAudio(
          new File([blob], "keoyet-" + lang + ".mp3", { type: "audio/mpeg" }),
        );
        notify("");
      }
    } catch (e) {
      if (!signal.aborted)
        notify(
          e instanceof Error ? e.message : "Couldn’t create MP3. Please retry.",
        );
    } finally {
      if (!signal.aborted) lock(false);
    }
  }
  function cancel() {
    pending.current?.abort();
    lock(false);
    notify("Cancelled.");
  }
  async function share(file: File) {
    try {
      await navigator.share({ files: [file] });
      onExport();
    } catch (error) {
      if ((error as Error).name !== "AbortError")
        notify("Download the MP3 and attach it manually.");
    }
  }
  return (
    <div className="voice">
      <div className="line">
        <b>{km ? "Khmer" : "English"} voice</b>
        {!audio && !busy && (
          <button
            type="button"
            className="action"
            disabled={invalid}
            onClick={() => generate()}
          >
            {km ? "បង្កើត MP3 · Create MP3" : "Create MP3"}
          </button>
        )}
        {busy && (
          <button type="button" onClick={cancel}>
            Cancel
          </button>
        )}
        {!busy && !audio && (
          <button type="button" onClick={preview} disabled={!text.trim()}>
            {playing ? <Square size={16} /> : <Volume2 size={17} />}
            {playing ? "Stop" : "Use installed voice"}
          </button>
        )}
      </div>
      {!audio && (
        <>
          <small>
            Free on this device. Your draft stays here. First use downloads a{" "}
            {km ? "115" : "64"} MB voice and the speech engine. Use Wi-Fi if
            possible.
          </small>
          {text.length > 2500 && (
            <p>Shorten the draft to 2,500 characters to make an MP3.</p>
          )}
          {ready && !busy && (
            <details>
              <summary>Optional cloud voice</summary>
              <small>This sends the draft to Azure Speech.</small>
              <button
                type="button"
                className="channel"
                disabled={invalid}
                onClick={() => generate(true)}
              >
                Create with Azure
              </button>
            </details>
          )}
        </>
      )}
      {busy && <progress aria-label="Generating voice" />}
      <div role="status">{status}</div>
      {!!manual && !busy && (
        <div className="line">
          <a href={manual} target="_blank" rel="noreferrer">
            Download voice file
          </a>
          <label>
            Choose voice file
            <input
              type="file"
              accept=".onnx"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) generate(false, file);
              }}
            />
          </label>
        </div>
      )}
      {audio && src && (
        <>
          <audio
            ref={player}
            aria-label="Review voice message"
            controls
            src={src}
            onPlay={stop}
          />
          <div className="line">
            {navigator.canShare?.({ files: [audio] }) && (
              <button className="channel" onClick={() => share(audio)}>
                <Share2 size={17} />
                Share audio
              </button>
            )}
            <a onClick={onExport} download={audio.name} href={src}>
              <Download size={17} />
              Download MP3
            </a>
          </div>
          <small>
            Check quantities, names and model codes before sharing. Choose the
            supplier in your sharing app or attach the MP3 manually.
          </small>
        </>
      )}
      <small className="voice-credit">
        {km ? "Sengtha · DDD-Cambodia · CC BY-SA 4.0" : "Piper · LJSpeech"} ·{" "}
        <a href="/voice-v1/credits.txt" target="_blank" rel="noreferrer">
          Voice credits
        </a>
      </small>
    </div>
  );
}

type Destination = {
  email: string | null;
  telegram: string | null;
  phone?: string | null;
};
// Null when an address was typed but cannot be used.
export function readContact(fields: FormData): Destination | null {
  const read = (key: string) => String(fields.get(key) ?? "").trim();
  const handle = read("telegram")
    .replace(/^(?:https?:\/\/)?t\.me\//i, "")
    .replace(/\/$/, "")
    .replace(/^@/, "");
  const contact = {
    email: read("email") || null,
    telegram: handle ? "@" + handle : null,
    phone: phoneNumber(read("phone")),
  };
  return (read("phone") && !contact.phone) ||
    (contact.email && !compose("Email", contact)) ||
    (contact.telegram && !compose("Telegram", contact))
    ? null
    : contact;
}
export const PhoneField = ({ value }: { value?: string | null }) => (
  <label>
    Phone
    <input
      name="phone"
      type="tel"
      maxLength={24}
      placeholder="012 345 678"
      defaultValue={value ?? ""}
    />
  </label>
);
export type SaveContact = (
  supplier: string,
  contact: Destination,
  source: string,
) => Promise<void>;

export function EditContact({
  lead,
  source,
  save,
}: {
  lead: Destination & { supplier: string };
  source?: string;
  save: SaveContact;
}) {
  const [editing, edit] = useState(false);
  const [message, notify] = useState("");
  const [busy, lock] = useState(false);
  const current = [lead.phone, lead.telegram, lead.email]
    .filter(Boolean)
    .join(" · ");
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const read = (key: string) => String(fields.get(key) ?? "").trim();
    const contact = readContact(fields);
    const evidence = read("source");
    if (
      !evidence ||
      !contact ||
      (!current && !contact.email && !contact.telegram && !contact.phone)
    ) {
      notify("Check the phone, Telegram or email and include a source.");
      return;
    }
    lock(true);
    try {
      await save(lead.supplier, contact, evidence);
      edit(false);
      notify("");
    } catch {
      notify("Could not confirm the save. Check the contact before retrying.");
    } finally {
      lock(false);
    }
  }
  return (
    <>
      <div className="line">
        <small title={source}>{current}</small>
        <button
          type="button"
          aria-expanded={editing}
          style={{ margin: 0 }}
          onClick={() => {
            edit(!editing);
            notify("");
          }}
          disabled={busy}
        >
          {editing ? "Cancel" : current ? "Edit contact" : "Add contact"}
        </button>
      </div>
      {editing && (
        <form style={{ width: "100%", margin: "0 0 12px" }} onSubmit={submit}>
          <div className="pair">
            <PhoneField value={lead.phone} />
            <label>
              Business email
              <input
                type="email"
                name="email"
                maxLength={160}
                defaultValue={lead.email ?? ""}
              />
            </label>
            <label>
              Telegram username
              <input
                name="telegram"
                placeholder="@username or t.me/username"
                maxLength={64}
                defaultValue={lead.telegram ?? ""}
              />
            </label>
          </div>
          <label>
            Contact source
            <input
              name="source"
              required
              maxLength={500}
              defaultValue={source}
              placeholder="Business website or confirmation from supplier"
            />
          </label>
          <small>
            Check the business identity first. Saves to this request and your
            supplier catalog. No message will be sent.
          </small>
          <div className="line">
            <button
              type="submit"
              style={{ margin: 0 }}
              className="action"
              disabled={busy}
            >
              {busy ? "Saving…" : "Save contact"}
            </button>
            <span role="status">{message}</span>
          </div>
        </form>
      )}
    </>
  );
}
