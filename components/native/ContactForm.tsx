"use client";

import { useState, type FormEvent } from "react";
import type { UiStrings } from "../../lib/ui-strings";

export default function ContactForm({ t }: { t: UiStrings }) {
  const [state, setState] = useState<"idle" | "working" | "success" | "error">("idle");
  const [status, setStatus] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const message = String(data.get("message") || "").trim();
    const email = String(data.get("email") || "").trim();
    if (message.length < 10) {
      setState("error");
      setStatus(t.contactMessageError);
      form.querySelector<HTMLTextAreaElement>("textarea")?.focus();
      return;
    }
    setState("working");
    setStatus(t.contactSending);
    try {
      const response = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: data.get("name"), email, subject: data.get("subject"), message }),
      });
      const result = await response.json().catch(() => ({})) as { ok?: boolean };
      if (!response.ok || !result.ok) throw new Error("contact_failed");
      setState("success");
      setStatus(t.contactSuccess);
      form.reset();
    } catch {
      setState("error");
      setStatus(t.contactError);
    }
  }

  return <form className="contact-form" data-shipsite-contact onSubmit={submit}>
    <div className="contact-form__row">
      <label><span>{t.contactName}</span><input name="name" autoComplete="name" required maxLength={120} /></label>
      <label><span>{t.contactEmail}</span><input type="email" name="email" autoComplete="email" required maxLength={160} /></label>
    </div>
    <label><span>{t.contactSubject}</span><select name="subject" defaultValue="editor">
      <option value="editor">{t.contactEditor}</option>
      <option value="design">{t.contactDesign}</option>
      <option value="billing">{t.contactBilling}</option>
      <option value="privacy">{t.contactPrivacy}</option>
      <option value="other">{t.contactOther}</option>
    </select></label>
    <label><span>{t.contactMessage}</span><textarea name="message" required minLength={10} maxLength={4000} rows={7} /></label>
    <div className="contact-form__submit">
      <button className="ss-primary" type="submit" disabled={state === "working"} aria-busy={state === "working"}>{state === "working" ? t.contactSending : t.contactSend}</button>
      <p data-shipsite-status role="status" aria-live="polite" data-state={state}>{status}</p>
    </div>
  </form>;
}
