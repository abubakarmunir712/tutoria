import { useEffect, useState, type FormEvent } from "react"

import { api, type PaymentState } from "../api"
import { Button, Card, ErrorNote, Field, Heading, Loader, Spinner, TextInput, useLoad } from "../ui"

const PENDING_KEY = "tutoria-pending-payment"

const TYPE_LABEL: Record<string, string> = {
  SIGNUP_BONUS: "Welcome credits",
  PURCHASE: "Credits bought",
  REDEMPTION: "Code redeemed",
  USAGE: "Used for learning",
  ADJUSTMENT: "Adjustment",
  REFUND: "Refund",
}

export function CreditsPage() {
  const summary = useLoad(() => api.credits(), [])
  const packs = useLoad(() => api.packs(), [])
  return (
    <div className="mx-auto max-w-3xl">
      <Heading sub="Credits pay for the AI tutor. Every question, photo and voice answer uses a few.">Credits</Heading>
      <Loader state={summary}>
        {(s) => (
          <div className="grid gap-5">
            <Card className="flex items-center justify-between bg-gradient-to-br from-[#0561e6] to-[#0245b0] !text-white">
              <div>
                <div className="text-sm font-bold text-white/80">Your balance</div>
                <div className="text-4xl font-black">{Math.floor(s.balance)}</div>
              </div>
              <span className="text-5xl">🪙</span>
            </Card>

            <PendingPayment onSettled={summary.reload} />

            <RedeemCard onDone={summary.reload} />

            <Card>
              <h2 className="mb-3 text-lg font-black text-[#08185b]">Buy credits</h2>
              <Loader state={packs}>
                {(p) =>
                  !p.paymentsEnabled || p.packs.length === 0 ? (
                    <p className="text-sm font-semibold text-[#61759f]">Buying credits is not switched on yet. If you have a code, redeem it above.</p>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-3">
                      {p.packs.map((pack) => (
                        <PackButton key={pack.id} pack={pack} />
                      ))}
                    </div>
                  )
                }
              </Loader>
            </Card>

            <Card>
              <h2 className="mb-3 text-lg font-black text-[#08185b]">Recent activity</h2>
              {s.history.length === 0 ? (
                <p className="text-sm font-semibold text-[#61759f]">Nothing yet.</p>
              ) : (
                <ul className="divide-y divide-[#eef3fb]">
                  {s.history.slice(0, 20).map((h) => (
                    <li key={h.id} className="flex items-center justify-between py-2.5 text-sm">
                      <div>
                        <div className="font-extrabold text-[#08185b]">{TYPE_LABEL[h.type] ?? h.type}</div>
                        <div className="text-xs font-semibold text-[#61759f]">{new Date(h.createdAt).toLocaleString()}</div>
                      </div>
                      <div className={`font-black ${h.credits >= 0 ? "text-[#0b8a63]" : "text-[#61759f]"}`}>
                        {h.credits >= 0 ? "+" : ""}
                        {Math.round(h.credits * 100) / 100}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        )}
      </Loader>
    </div>
  )
}

function PackButton({ pack }: { pack: { id: string; name: string; credits: number; amountGhs: number; bonusPercent: number } }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function buy() {
    setBusy(true)
    setError(null)
    try {
      const c = await api.checkout(pack.id)
      try {
        sessionStorage.setItem(PENDING_KEY, c.paymentId)
      } catch {
        // Without storage the page just will not show the result when the customer comes back.
      }
      window.location.href = c.checkoutUrl
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start the payment.")
      setBusy(false)
    }
  }
  return (
    <div className="rounded-2xl border-2 border-[#dce8f8] p-4 text-center">
      <div className="font-black text-[#08185b]">{pack.name}</div>
      <div className="my-1 text-2xl font-black text-[#0561e6]">{pack.credits}</div>
      <div className="text-xs font-bold text-[#61759f]">credits{pack.bonusPercent ? ` · +${pack.bonusPercent}% bonus` : ""}</div>
      <Button className="mt-3 w-full" onClick={buy} busy={busy}>
        GH₵ {pack.amountGhs}
      </Button>
      {error ? <p className="mt-2 text-xs font-bold text-[#b3343a]">{error}</p> : null}
    </div>
  )
}

function RedeemCard({ onDone }: { onDone: () => void }) {
  const [code, setCode] = useState("")
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ text: string; bad: boolean } | null>(null)
  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    try {
      const r = await api.redeem(code.trim())
      setMsg({ text: `Done! ${r.credits} credits added.`, bad: false })
      setCode("")
      onDone()
    } catch (err) {
      setMsg({ text: err instanceof Error ? err.message : "That code did not work.", bad: true })
    }
    setBusy(false)
  }
  return (
    <Card>
      <h2 className="mb-3 text-lg font-black text-[#08185b]">Have a code?</h2>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <Field label="Enter your code">
          <TextInput value={code} onChange={(e) => setCode(e.target.value)} placeholder="XXXX-XXXX-XXXX" autoCapitalize="characters" />
        </Field>
        <Button type="submit" busy={busy} disabled={!code.trim()}>
          Redeem
        </Button>
      </form>
      {msg ? (msg.bad ? <div className="mt-3"><ErrorNote message={msg.text} /></div> : <p className="mt-3 text-sm font-extrabold text-[#0b8a63]">{msg.text}</p>) : null}
    </Card>
  )
}

/** Shown after a customer comes back from the payment page: checks with the server whether it went through. */
function PendingPayment({ onSettled }: { onSettled: () => void }) {
  const [state, setState] = useState<PaymentState | null>(null)
  useEffect(() => {
    let id: string | null = null
    try {
      id = sessionStorage.getItem(PENDING_KEY)
    } catch {
      id = null
    }
    if (!id) return
    let live = true
    let tries = 0
    const check = async () => {
      try {
        const p = await api.payment(id!)
        if (!live) return
        setState(p)
        if (p.status === "PAID") {
          sessionStorage.removeItem(PENDING_KEY)
          onSettled()
        } else if (p.status === "PENDING" && tries++ < 20) {
          setTimeout(check, 3000)
        } else {
          sessionStorage.removeItem(PENDING_KEY)
        }
      } catch {
        // Try again on the next visit.
      }
    }
    void check()
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  if (!state) return null
  if (state.status === "PAID") return <Card className="!bg-[#d4f7ee] font-extrabold text-[#0b6e4f]">Payment received. {state.credits} credits were added.</Card>
  if (state.status === "PENDING")
    return (
      <Card className="flex items-center gap-3 !bg-[#fff6c9] font-extrabold text-[#6b5500]">
        <Spinner small /> Waiting for your payment to be confirmed…
      </Card>
    )
  return <Card className="!bg-[#fdecec] font-extrabold text-[#b3343a]">The payment did not go through{state.reason ? `: ${state.reason}` : ""}. You were not charged.</Card>
}
