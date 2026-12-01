import { A } from "./A"

export function SiteHeader() {
  return (
    <header className="top"><div className="wrap">
  <A className="brand" href="/"><img className="mark" src="/img/logo.png" alt="" width="40" height="40"/><span>Tutoria</span></A>
  <nav><A href="/#why">Why Tutoria</A><A href="/#features">Features</A><A href="/#how">How it works</A><A href="/#pricing">Pricing</A><A href="/app/">Web app</A></nav>
  <A className="btn btn-cta btn-sm" href="/app/">Get Started &rarr;</A>
</div></header>
  )
}

export function SiteFooter() {
  return (
    <footer><div className="wrap">
  <A className="brand" href="/"><img className="mark" src="/img/logo.png" alt="" width="40" height="40"/><span>Tutoria</span></A>
  <div><A href="/#features">Features</A><A href="/#pricing">Pricing</A><A href="/privacy/">Privacy Policy</A><A href="/terms/">Terms and Conditions</A><A href="/delete-account/">Delete account</A></div>
  <div>&copy; 2026 Tutoria &middot; Personalised learning support for Ghanaian children.</div>
</div></footer>
  )
}
