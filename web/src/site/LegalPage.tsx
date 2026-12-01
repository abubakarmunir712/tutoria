import { useEffect } from "react"

import privacy from "./content/privacy.html?raw"
import terms from "./content/terms.html?raw"
import { SiteFooter, SiteHeader } from "./SiteChrome"
import "./site.css"

const PAGES = {
  privacy: { html: privacy, title: "Privacy Policy" },
  terms: { html: terms, title: "Terms and Conditions" },
} as const

/** Privacy Policy and Terms. The text is our own static content, kept as HTML. */
export function LegalPage({ page }: { page: keyof typeof PAGES }) {
  const { html, title } = PAGES[page]
  useEffect(() => {
    document.title = `${title} · Tutoria`
    window.scrollTo(0, 0)
  }, [title])
  return (
    <div className="site">
      <SiteHeader />
      <main className="legal">
        <div className="wrap" dangerouslySetInnerHTML={{ __html: html }} />
      </main>
      <SiteFooter />
    </div>
  )
}
