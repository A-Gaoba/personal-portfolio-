"use client"

import type React from "react"
import { useState } from "react"
import type { Locale } from "@/lib/i18n/config"
import { content } from "./content"

// Example videos in public/skill/, in the order of content.videos.
const DEMOS = ["best", "promo", "car", "ad", "cinematic", "faceless"]

// Separate Formspree form, so the sign-up list never mixes with contact messages.
const ENDPOINT = "https://formspree.io/f/xbgyedzv"

export default function SkillSignup({ locale }: { locale: Locale }) {
  const t = content[locale]
  const [status, setStatus] = useState<"idle" | "loading" | "done">("idle")
  const [error, setError] = useState("")

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const email = String(data.get("email") ?? "").trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setError(t.badEmail)
    setError("")
    setStatus("loading")
    try {
      const res = await fetch(ENDPOINT, { method: "POST", body: data, headers: { Accept: "application/json" } })
      if (!res.ok) throw new Error()
      setStatus("done")
    } catch {
      setStatus("idle")
      setError(t.failed)
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="display">{t.title}</h1>
      <p className="lede">{t.lede}</p>
      {status === "done" ? (
        <p role="status" className="card-paper p-5 text-lg font-semibold text-fg sm:p-7">{t.done}</p>
      ) : (
        <form onSubmit={onSubmit} action={ENDPOINT} method="POST" noValidate className="card-paper space-y-4 p-5 sm:p-7">
          <input
            type="email"
            name="email"
            required
            aria-label={t.email}
            autoComplete="email"
            inputMode="email"
            dir="ltr"
            placeholder="you@email.com"
            className="w-full rounded-xl border border-fg/20 bg-canvas px-4 py-3 text-base text-fg placeholder:text-fg-muted focus-visible:border-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
          />
          <input type="hidden" name="_subject" value="SKILL: new sign-up" />
          {/* Honeypot for spam bots (Formspree drops filled ones). */}
          <input type="text" name="_gotcha" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
          <button type="submit" disabled={status === "loading"} className="btn btn-brand h-auto w-full text-base">
            {status === "loading" ? t.sending : t.submit}
          </button>
          <p aria-live="polite" className="text-sm font-semibold text-brand-text empty:hidden">{error}</p>
        </form>
      )}
      <p className="text-fg-muted">{t.price}</p>

      <section className="space-y-5 pt-6">
        <h2 className="title">{t.examples}</h2>
        <div className="grid grid-cols-2 gap-4 sm:gap-5">
          {DEMOS.map((name, i) => (
            <figure key={name}>
              <video
                controls
                playsInline
                preload="none"
                poster={`/skill/demo-${name === "faceless" ? "cover" : name}.jpg`}
                src={`/skill/demo-${name}.mp4`}
                aria-label={t.videos[i]}
                className="aspect-[9/16] w-full rounded-2xl bg-black object-cover"
              />
              <figcaption className="mt-2 font-semibold text-fg">{t.videos[i]}</figcaption>
            </figure>
          ))}
        </div>
        <p className="text-sm text-fg-muted">{t.voices}</p>
      </section>
    </div>
  )
}
