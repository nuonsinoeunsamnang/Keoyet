"use client";
import { useState } from "react";
import type { Entry, Update } from "@/lib/pilot";
import {
  link,
  registrationBadge,
  registrationText,
  type Research,
} from "@/lib/research";

type Correction = NonNullable<Entry["registration"]>;
export type SaveRegistration = (
  supplier: string,
  registration: Correction,
  source: string,
) => Promise<void>;

// The register check, and the owner's own finding, which takes precedence.
export function Registration({
  lead: { supplier, registration: found },
  correction,
  save,
}: {
  lead: Research["leads"][number];
  correction?: Update;
  save: SaveRegistration;
}) {
  const [editing, edit] = useState(false);
  const [message, notify] = useState("");
  const [busy, lock] = useState(false);
  const own = correction?.entry.registration;
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const read = (key: string) => String(fields.get(key) ?? "").trim();
    const proof = read("proof");
    const number = proof.replace(/[\s-]/g, "");
    const isNumber = /^\d{6,12}$/.test(number);
    if (
      !read("source") ||
      (proof && !isNumber && !link.safeParse(proof).success)
    ) {
      notify(
        "Enter a 6 to 12 digit number or an https link, and how you know.",
      );
      return;
    }
    lock(true);
    try {
      await save(
        supplier,
        {
          status: read("status") as Correction["status"],
          ...(proof && (isNumber ? { number } : { url: proof })),
        },
        read("source"),
      );
      edit(false);
      notify("");
    } catch {
      notify("Could not confirm the save. Check the badge before retrying.");
    } finally {
      lock(false);
    }
  }
  return (
    <>
      {own && correction && (
        <p>
          {correction.entry.note}
          {own.number && " · No. " + own.number}
          {own.url && (
            <>
              {" · "}
              <a href={own.url} target="_blank" rel="noreferrer">
                Your link
              </a>
            </>
          )}
          <small>
            Set by you on{" "}
            {new Date(correction.created).toLocaleDateString("en-GB", {
              timeZone: "Asia/Phnom_Penh",
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </small>
        </p>
      )}
      {found && (
        <p>
          {own && "Register check: "}
          {own ? (found.name ?? "not found") : registrationText(found)}
          {found.url && (
            <>
              {" · "}
              <a href={found.url} target="_blank" rel="noreferrer">
                Register entry {found.number}
              </a>
            </>
          )}
          <small>
            {found.note && found.note + " · "}
            Checked {found.checkedOn}
          </small>
        </p>
      )}
      <button
        type="button"
        aria-expanded={editing}
        disabled={busy}
        onClick={() => {
          edit(!editing);
          notify("");
        }}
      >
        {editing ? "Cancel" : "Correct registration"}
      </button>
      {editing && (
        <form style={{ margin: "0 0 12px" }} onSubmit={submit}>
          <p>
            <a
              href="https://businessregistration.moc.gov.kh/en/view-instance"
              target="_blank"
              rel="noreferrer"
            >
              Search the official register
            </a>
          </p>
          <div className="pair">
            <label>
              This supplier is
              <select
                name="status"
                defaultValue={own?.status ?? found?.status ?? "confirmed"}
              >
                {(["confirmed", "likely", "not found"] as const).map((s) => (
                  <option key={s} value={s}>
                    {registrationBadge[s]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Number or link (optional)
              <input
                name="proof"
                maxLength={1000}
                defaultValue={own?.url ?? own?.number ?? ""}
              />
            </label>
          </div>
          <label>
            How do you know?
            <input
              name="source"
              required
              maxLength={500}
              defaultValue={correction?.entry.note}
              placeholder="Saw the certificate, or the supplier told me"
            />
          </label>
          <small>
            Your answer replaces the badge wherever this supplier name appears.
            New research will not change it.
          </small>
          <div className="line">
            <button type="submit" className="action" disabled={busy}>
              {busy ? "Saving…" : "Save"}
            </button>
            <span role="status">{message}</span>
          </div>
        </form>
      )}
    </>
  );
}
