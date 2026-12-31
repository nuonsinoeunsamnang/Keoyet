import { useEffect, useState, useRef, type FormEvent } from "react";
import {
  Check,
  CloudUpload,
  FileText,
  Paperclip,
  X,
  LoaderCircle,
  ClipboardList,
} from "lucide-react";
import { validContact, validateFiles, fileLimit, localDate } from "../pilot/lib/request";
import { type L, content } from "./site";

type Props = {
  l: L;
  km: boolean;
  selectLanguage: (km: boolean) => void;
  category: number;
  finish: () => void;
  setLocked: (lock: boolean) => void;
};
export function Intake({ l, km, selectLanguage, category, finish, setLocked }: Props) {
  const [stage, setStage] = useState(1);
  const [files, setFiles] = useState<File[]>([]);
  const [err, setErr] = useState("");
  const [refused, setRefused] = useState("");
  const [sending, setSending] = useState(false);
  const [drag, setDrag] = useState(false);
  const [receipt, setReceipt] = useState("");
  const [brief, setBrief] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const id = useRef("");
  const busy = useRef(false);
  const kit = content(l).kits[category];
  const messages: Record<string, string> = {
    description: l(
      "Describe what you need or attach your list.",
      "សូមពិពណ៌នាតម្រូវការ ឬភ្ជាប់បញ្ជីទំនិញ។",
    ),
    tooMany: l(
      "Attach up to 20 files. For more, send one ZIP.",
      "ភ្ជាប់ឯកសារបានដល់ ២០។ បើលើសនេះ សូមផ្ញើជា ZIP មួយ។",
    ),
    tooLarge: l(
      "Please keep the total size under 25 MB.",
      "ទំហំឯកសារសរុបមិនត្រូវលើស 25 MB។",
    ),
    empty: l(
      "This file is empty. Save it again, then attach it.",
      "ឯកសារនេះទទេ។ សូមរក្សាទុកម្ដងទៀត រួចភ្ជាប់វា។",
    ),
    program: l(
      "We can’t open programs. Attach documents, photos or a ZIP.",
      "យើងមិនអាចបើកកម្មវិធីបានទេ។ សូមភ្ជាប់ឯកសារ រូបភាព ឬ ZIP។",
    ),
    contact: l(
      "Enter a phone number, email, or Telegram handle starting with @.",
      "សូមបញ្ចូលលេខទូរសព្ទ អ៊ីមែល ឬឈ្មោះ Telegram ដែលចាប់ផ្ដើមដោយ @។",
    ),
    name: l("Please add your name.", "សូមបញ្ចូលឈ្មោះរបស់អ្នក។"),
    invalid: l(
      "Check the contact details and delivery date, then retry.",
      "សូមពិនិត្យព័ត៌មានទំនាក់ទំនង និងថ្ងៃដឹកជញ្ជូន រួចព្យាយាមម្ដងទៀត។",
    ),
    unavailable: l(
      "We couldn’t save your request. Please try again.",
      "មិនអាចរក្សាទុកសំណើបានទេ។ សូមព្យាយាមម្ដងទៀត។",
    ),
  };
  function add(list: FileList | null) {
    if (!list) return;
    setErr("");
    setRefused("");
    const added = [...files];
    for (const file of Array.from(list))
      if (
        !added.some(
          (f) =>
            f.name === file.name &&
            f.size === file.size &&
            f.lastModified === file.lastModified,
        )
      ) {
        // Keep every good file and name the one that could not be added.
        const issue = validateFiles([...added, file]);
        if (issue) {
          setErr(issue);
          setRefused(file.name);
        } else added.push(file);
      }
    setFiles(added);
    if (input.current) input.current.value = "";
  }
  useEffect(() => {
    if (title.current) {
      title.current.focus({ preventScroll: true });
      title.current.closest("dialog")?.scrollTo(0, 0);
    }
  }, [stage]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy.current) return;
    setRefused("");
    if (stage === 1) {
      if (!brief.trim() && !files.length) {
        setErr("description");
        return;
      }
      setErr("");
      setStage(2);
      return;
    }
    const data = new FormData(e.currentTarget);
    if (!String(data.get("name") || "").trim()) {
      setErr("name");
      return;
    }
    if (!validContact(String(data.get("contact") || ""))) {
      setErr("contact");
      return;
    }
    if (!id.current) id.current = crypto.randomUUID();
    data.set("description", (kit ? kit[0] + "\n" : "") + brief.trim());
    data.set("submissionId", id.current);
    data.set("locale", km ? "km" : "en");
    for (const f of files) data.append("attachment", f);
    busy.current = true;
    setSending(true);
    setLocked(true);
    setErr("");
    try {
      const r = await fetch("/api/requests", {
        method: "POST",
        body: data,
        signal: AbortSignal.timeout(180000),
      });
      const info = (await r.json()) as { reference?: string; error?: string };
      if (!r.ok || !info.reference) {
        if (
          ["empty", "program", "tooLarge", "tooMany", "description"].includes(
            info.error || "",
          )
        )
          setStage(1);
        setErr(info.error || "unavailable");
        return;
      }
      setReceipt(info.reference);
      setStage(3);
    } catch {
      setErr("unavailable");
    } finally {
      busy.current = false;
      setSending(false);
      setLocked(false);
    }
  }
  if (stage === 3)
    return (
      <div className="confirmation">
        <span className="big-check">
          <Check />
        </span>
        <h2 ref={title} id="dialog-title" tabIndex={-1}>
          {l("Request received", "បានទទួលសំណើ")}
        </h2>
        <p className="ref">
          {l("Reference", "លេខយោង")} <strong>{receipt}</strong>
        </p>
        <p>
          {l(
            "We’ll review your list and confirm the details with you before we contact suppliers.",
            "យើងនឹងពិនិត្យបញ្ជី និងផ្ទៀងផ្ទាត់ព័ត៌មានជាមួយអ្នក មុនទាក់ទងអ្នកផ្គត់ផ្គង់។",
          )}
        </p>
        <button className="primary" onClick={finish}>
          {l("Done", "រួចរាល់")}
        </button>
      </div>
    );
  return (
    <form
      onSubmit={submit}
      onChange={(e) => {
        if ((e.target as HTMLElement).id !== "files") setErr("");
      }}
    >
      <div className="dialog-kicker">
        <ClipboardList />
        {l("Request for quotes", "សំណើសុំសម្រង់តម្លៃ")}
        <span>{stage} / 2</span>
      </div>
      <div className="request-languages" role="group" aria-label="ភាសា / Language">
        <button type="button" lang="km" aria-pressed={km} onClick={() => selectLanguage(true)}>ខ្មែរ</button>
        <button type="button" lang="en" aria-pressed={!km} onClick={() => selectLanguage(false)}>English</button>
      </div>
      <h2 id="dialog-title" tabIndex={-1} ref={title}>
        {stage === 1
          ? l("What do you need?", "តើអ្នកត្រូវការអ្វីខ្លះ?")
          : l("How can we reach you?", "តើយើងអាចទាក់ទងអ្នកតាមណា?")}
      </h2>
      <div hidden={stage !== 1}>
        <p className="input-hint">
          {l(
            "Describe your order in Khmer or English, or attach a file.",
            "ពណ៌នាទំនិញជាភាសាខ្មែរ ឬអង់គ្លេស ឬភ្ជាប់ឯកសារ។",
          )}
        </p>
        <label className="brief-label" htmlFor="brief">
          {kit?.[0] || l("Items and quantities", "ទំនិញ និងចំនួន")}
        </label>
        <textarea
          id="brief"
          value={brief}
          onChange={(e) => setBrief(e.target.value)}
          rows={4}
          maxLength={19800}
          placeholder={
            kit?.[2] ||
            l(
              "For example, 40 water dispensers for two schools in Phnom Penh, with a one-year warranty.",
              "ឧទាហរណ៍ ម៉ាស៊ីនទឹកក្តៅទឹកត្រជាក់ ៤០ គ្រឿង សម្រាប់សាលា ២ នៅភ្នំពេញ មានធានា ១ ឆ្នាំ។",
            )
          }
        />
        <input
          type="file"
          id="files"
          ref={input}
          multiple
          hidden
          onChange={(e) => add(e.target.files)}
        />
        {files.length < fileLimit && (
          <button
            type="button"
            className={"dropzone" + (drag ? " dragging" : "")}
            onClick={() => input.current?.click()}
            onDragEnter={() => setDrag(true)}
            onDragLeave={() => setDrag(false)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              add(e.dataTransfer.files);
            }}
          >
            <CloudUpload />
            <strong>
              {l("Attach files or drop them here", "ភ្ជាប់ ឬអូសឯកសារមកទីនេះ")}
            </strong>
            <span>
              {l(
                "Any document, photo or ZIP · 25 MB total",
                "ឯកសារ រូបភាព ឬ ZIP គ្រប់ប្រភេទ · សរុប 25 MB",
              )}
            </span>
          </button>
        )}
        {files.map((f, i) => (
          <div className="uploaded" key={i}>
            <FileText />
            <span>{f.name}</span>
            <button
              type="button"
              aria-label={l("Remove ", "ដកឯកសារ ") + f.name}
              onClick={() => {
                setFiles(files.filter((_, n) => n !== i));
                setErr("");
              }}
            >
              <X />
            </button>
          </div>
        ))}
      </div>
      <div hidden={stage !== 2}>
        <div className="summary-brief">
          <Paperclip />
          <span>
            {brief || files[0]?.name}
            {brief && !!files.length
              ? " · " + files.length + " " + l("attached", "ឯកសារ")
              : ""}
          </span>
          <button
            className="text-link"
            type="button"
            disabled={sending}
            onClick={() => {
              setStage(1);
              setErr("");
            }}
          >
            {l("Edit", "កែប្រែ")}
          </button>
        </div>
        <div className="form-grid">
          <label>
            {l("Name", "ឈ្មោះ")}
            <input
              name="name"
              autoComplete="name"
              maxLength={120}
              required={stage === 2}
            />
          </label>
          <label>
            {l("Organization", "ស្ថាប័ន")}
            <input
              name="organization"
              autoComplete="organization"
              placeholder={l("Optional", "បើមាន")}
              maxLength={160}
            />
          </label>
          <label className="wide">
            {l("Phone, email, or Telegram", "ទូរសព្ទ អ៊ីមែល ឬ Telegram")}
            <input
              name="contact"
              autoComplete="off"
              placeholder={l(
                "Your preferred contact or @username",
                "លេខទូរសព្ទ អ៊ីមែល ឬ @username",
              )}
              maxLength={180}
              required={stage === 2}
            />
          </label>
          <label>
            {l("Deliver to", "ទីតាំងដឹកជញ្ជូន")}
            <input
              name="delivery"
              placeholder={l(
                "City or province (optional)",
                "ក្រុង ឬខេត្ត (បើមាន)",
              )}
              maxLength={240}
            />
          </label>
          <label>
            {l("Needed by", "កាលបរិច្ឆេទ")}{" "}
            <span className="optional">{l("(optional)", "(បើមាន)")}</span>
            <input type="date" name="neededBy" min={localDate()} />
          </label>
        </div>
        <input
          type="text"
          tabIndex={-1}
          autoComplete="off"
          name="website"
          hidden
        />
        <p className="muted-note">
          {l(
            "Keoyet, and the AI tools we use to sort it and search, read this request. We’ll confirm scope, delivery rules, target date and the $99 pay-on-delivery pilot before contacting suppliers.",
            "Keoyet និងឧបករណ៍ AI ដែលយើងប្រើដើម្បីរៀបចំ និងស្វែងរក មើលសំណើនេះ។ យើងនឹងបញ្ជាក់វិសាលភាព លក្ខខណ្ឌប្រគល់ឯកសារ កាលបរិច្ឆេទ និងតម្លៃសាកល្បង $99 មុនទាក់ទងអ្នកផ្គត់ផ្គង់។",
          )}
        </p>
      </div>
      {err && (
        <p role="alert" className="error">
          {refused && refused + ": "}
          {messages[err] || messages.unavailable}
        </p>
      )}
      <div className="dialog-actions">
        {stage === 1 ? (
          <span className="muted-note">
            {l("No purchase commitment", "មិនតម្រូវឱ្យទិញទេ")}
          </span>
        ) : (
          <button
            className="icon-text"
            disabled={sending}
            type="button"
            onClick={() => {
              setStage(1);
              setErr("");
            }}
          >
            {l("Back", "ត្រឡប់")}
          </button>
        )}
        <button type="submit" className="primary" disabled={sending}>
          {sending ? (
            <>
              <LoaderCircle className="spin" />
              {l("Sending…", "កំពុងផ្ញើ…")}
            </>
          ) : stage === 1 ? (
            l("Continue", "បន្ត")
          ) : (
            l("Send request", "ផ្ញើសំណើ")
          )}
        </button>
      </div>
    </form>
  );
}
