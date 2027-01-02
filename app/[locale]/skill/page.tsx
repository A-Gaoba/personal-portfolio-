import type { Metadata } from "next"
import { notFound } from "next/navigation"
import SkillSignup from "./SkillSignup"
import { isLocale, localizePath } from "@/lib/i18n/config"
import { languageAlternates } from "@/lib/i18n/metadata"

type PageProps = { params: Promise<{ locale: string }> }

// Lead page for «استوديو المحتوى» (the SKILL reel): email in, the link is sent later.
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params
  if (!isLocale(locale)) return {}
  const title = locale === "ar" ? "استوديو المحتوى: تريد السكيل؟" : "Content Studio: want the Skill?"
  const description =
    locale === "ar"
      ? "اكتب إيميلك ونرسل لك رابط السكيل."
      : "Leave your email and we will send you the Skill link."
  return {
    title,
    description,
    alternates: { canonical: localizePath(locale, "/skill"), languages: languageAlternates("/skill") },
    openGraph: { title, description, url: localizePath(locale, "/skill"), type: "website" },
  }
}

export default async function SkillPage({ params }: PageProps) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  return (
    <main className="relative min-h-screen overflow-hidden bg-canvas pt-24 pb-20 sm:pt-28">
      <div aria-hidden="true" className="paper-grid pointer-events-none absolute inset-x-0 top-0 h-[32rem] [mask-image:linear-gradient(to_bottom,black,transparent)]" />
      <div className="container-page relative max-w-2xl">
        <SkillSignup locale={locale} />
      </div>
    </main>
  )
}
