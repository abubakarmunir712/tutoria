import { useEffect, useState, type FormEvent } from "react"

import { API_BASE } from "@/lib/config"
import { SiteFooter, SiteHeader } from "./SiteChrome"
import "./site.css"

/** Lets someone delete their account without the app; Google Play asks for this page. */
export function DeleteAccountPage() {
  const [identifier, setIdentifier] = useState("")
  const [password, setPassword] = useState("")
  const [sure, setSure] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null)

  useEffect(() => {
    document.title = "Delete your account · Tutoria"
    window.scrollTo(0, 0)
  }, [])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!identifier.trim() || !password) {
      return setMessage({ text: "Enter your email or phone number and your password.", bad: true })
    }
    if (!sure) return setMessage({ text: "Tick the box to confirm.", bad: true })
    setBusy(true)
    setMessage({ text: "Deleting…", bad: false })
    try {
      const res = await fetch(`${API_BASE}/auth/delete-account`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      })
      if (res.ok) {
        setIdentifier("")
        setPassword("")
        setSure(false)
        setMessage({ text: "Your account has been deleted.", bad: false })
      } else {
        setMessage({
          text:
            res.status === 401
              ? "That email, phone number or password is not right."
              : res.status === 403
                ? "This account cannot be deleted here."
                : "Something went wrong. Please try again.",
          bad: true,
        })
      }
    } catch {
      setMessage({ text: "Could not reach Tutoria. Check your connection and try again.", bad: true })
    }
    setBusy(false)
  }

  return (
    <div className="site">
      <SiteHeader />
      <main className="legal">
        <div className="wrap">
          <article className="paper">
            <h1>Delete your Tutoria account</h1>
            <p className="sub">You can delete your account and everything in it at any time.</p>

            <h2>In the app</h2>
            <p>
              Open Tutoria, go to <strong>Profile</strong>, scroll to the bottom and tap <strong>Delete my account</strong>. Enter
              your password to confirm.
            </p>

            <h2>On this page</h2>
            <p>If you no longer have the app, enter the email or phone number you signed up with and your password.</p>
            <form className="delform" onSubmit={submit} noValidate>
              <label>
                Email or phone number
                <input value={identifier} onChange={(e) => setIdentifier(e.target.value)} autoComplete="username" required />
              </label>
              <label>
                Password
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
              </label>
              <label className="check">
                <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} /> I understand this cannot be undone.
              </label>
              <button className="btn btn-cta" type="submit" disabled={busy}>
                Delete my account
              </button>
              <p role="status" aria-live="polite" className={message ? (message.bad ? "bad" : "good") : undefined}>
                {message?.text}
              </p>
            </form>

            <h2>What is deleted</h2>
            <p>
              Your account and sign-in details; every learner profile under it (for a parent, this includes your children's
              profiles); their progress, XP, badges, quiz and assignment results; saved tutor conversations; profile pictures; and
              your credit balance and history. Deletion happens straight away.
            </p>

            <h2>What we keep</h2>
            <p>
              Records of payments are kept for our accounts, but they are no longer linked to you. Usage figures (for example, how
              many AI requests were made) stay without any name or account attached.
            </p>

            <h2>Cannot sign in?</h2>
            <p>
              Email <span className="tbd">[Insert privacy email]</span> from the address you signed up with, with the subject "Delete
              my Tutoria account", and we will delete it after confirming it is you. For a child's information, a parent or guardian
              can ask.
            </p>
          </article>
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}
