import { useEffect, useState, type FormEvent } from "react"

import { Button } from "@/components/ui/button"
import { Card, Empty, ErrorNote, Stat } from "@/components/ui-bits"
import {
  adjustCredits,
  confirmModel,
  createModel,
  createPack,
  deletePack,
  getAccounts,
  getBilling,
  getPayments,
  grantNewcomers,
  saveBillingSettings,
  updateModel,
  updatePack,
  type AccountRow,
  type AiModel,
  type Billing,
  type CreditPack,
} from "@/lib/api"
import { ago, num, usd } from "@/lib/format"
import { usePoll } from "@/lib/use-poll"

const field =
  "h-10 rounded-2xl border-2 bg-white px-3 text-sm tabular-nums outline-none focus-visible:border-[#0561e6]"
const credits = (n: number) => (Math.abs(n) >= 100 ? Math.round(n).toLocaleString("en-GB") : n.toFixed(2))
const money = (n: number) => `$${n.toFixed(n < 1 ? 4 : 2)}`

/** Runs a save, reports success or the server's message. */
function useAction() {
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  /** `fn` may return its own success message; otherwise `done` is shown. */
  async function run(fn: () => Promise<unknown>, done = "Saved") {
    setBusy(true)
    setNote(null)
    try {
      const result = await fn()
      setNote({ ok: true, text: typeof result === "string" ? result : done })
    } catch (e) {
      setNote({ ok: false, text: e instanceof Error ? e.message : "Could not save" })
    } finally {
      setBusy(false)
    }
  }
  return { busy, note, run }
}

const Note = ({ note }: { note: { ok: boolean; text: string } | null }) =>
  note ? <span className={`text-sm font-semibold ${note.ok ? "text-green-700" : "text-destructive"}`}>{note.text}</span> : null

export function BillingPage() {
  const billing = usePoll(getBilling, null)
  if (!billing.data) {
    return billing.error ? <ErrorNote message={billing.error} onRetry={billing.reload} /> : <Empty>Loading…</Empty>
  }
  const b = billing.data
  const unreviewed = b.models.filter((m) => m.needsReview)
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Credits sold (30 days)" value={credits(b.payments.creditsSold30)} hint={`${b.payments.paidCount30} payments`} accent="yellow" />
        <Stat
          label="Paid in (30 days)"
          value={usd(b.payments.paidUsd30)}
          hint={`GHS ${b.payments.paidGhs30.toFixed(2)}`}
          accent="green"
        />
        <Stat label="AI cost (30 days)" value={usd(b.usage30.costUsd)} hint={`${num(b.usage30.inputTokens + b.usage30.outputTokens)} tokens`} accent="blue" />
        <Stat label="Credits used (30 days)" value={credits(b.usage30.credits)} hint={`${num(b.usage30.cachedTokens)} cached tokens`} accent="purple" />
      </div>

      {unreviewed.length > 0 && (
        <div className="rounded-2xl bg-orange-50 p-4 text-sm font-semibold text-orange-900">
          {unreviewed.length} model price{unreviewed.length > 1 ? "s are" : " is"} marked "check price" (
          {unreviewed.map((m) => m.model).join(", ")}). These were guessed or added automatically: confirm them in the table
          below so learners are charged correctly.
        </div>
      )}

      <SettingsCard b={b} onSaved={billing.reload} />
      <ModelsCard models={b.models} onChanged={billing.reload} />
      <PacksCard b={b} onChanged={billing.reload} />
      <PaymentsCard />
      <AccountsCard />
    </div>
  )
}

function SettingsCard({ b, onSaved }: { b: Billing; onSaved: () => void }) {
  const s = b.settings
  const [d, setD] = useState({
    creditsPerUsd: String(s.creditsPerUsd),
    usdToGhs: String(s.usdToGhs),
    signupBonusCredits: String(s.signupBonusCredits),
    creditsEnforced: s.creditsEnforced === 1,
  })
  const save = useAction()
  const launch = useAction()
  const [launchCredits, setLaunchCredits] = useState("50")

  function submit(e: FormEvent) {
    e.preventDefault()
    void save.run(async () => {
      await saveBillingSettings({
        creditsPerUsd: Number(d.creditsPerUsd),
        usdToGhs: Number(d.usdToGhs),
        signupBonusCredits: Number(d.signupBonusCredits),
        creditsEnforced: d.creditsEnforced ? 1 : 0,
      })
      onSaved()
    })
  }

  return (
    <Card title="Credits">
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block text-sm">
            Credits per US dollar
            <input className={`${field} mt-1 w-full`} type="number" min={0.0001} step="any" value={d.creditsPerUsd} onChange={(e) => setD({ ...d, creditsPerUsd: e.target.value })} required />
            <span className="mt-1 block text-xs text-muted-foreground">
              $1 of AI cost, or $1 paid, is this many credits. Prices stay in USD.
            </span>
          </label>
          <label className="block text-sm">
            Cedis per US dollar (GHS)
            <input className={`${field} mt-1 w-full`} type="number" min={0.01} step="any" value={d.usdToGhs} onChange={(e) => setD({ ...d, usdToGhs: e.target.value })} required />
            <span className="mt-1 block text-xs text-muted-foreground">
              Used to charge a USD pack in cedis. Keep it near the real rate; it is fixed on each payment when checkout starts.
            </span>
          </label>
          <label className="block text-sm">
            Welcome credits for new accounts
            <input className={`${field} mt-1 w-full`} type="number" min={0} step="any" value={d.signupBonusCredits} onChange={(e) => setD({ ...d, signupBonusCredits: e.target.value })} required />
            <span className="mt-1 block text-xs text-muted-foreground">0 gives none.</span>
          </label>
        </div>
        <label className="flex items-start gap-3 rounded-2xl bg-[#f6f9ff] p-4 text-sm">
          <input type="checkbox" className="mt-1 size-4" checked={d.creditsEnforced} onChange={(e) => setD({ ...d, creditsEnforced: e.target.checked })} />
          <span>
            <b>Charge credits</b>: take each request's cost from the account and stop it when the balance reaches zero.
            While this is off, usage is still measured and priced but nothing is deducted and nobody is blocked. Before turning
            it on, give existing accounts some credits below, or they will be blocked straight away.
          </span>
        </label>
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={save.busy}>{save.busy ? "Saving…" : "Save"}</Button>
          <Note note={save.note} />
        </div>
      </form>

      <div className="mt-6 border-t pt-4 text-sm">
        <div className="font-bold">Give credits to existing accounts</div>
        <p className="mt-1 text-xs text-muted-foreground">
          Gives this many credits to every account that has never had any (use it once, before charging starts).
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <input className={`${field} w-32`} type="number" min={1} step="any" value={launchCredits} onChange={(e) => setLaunchCredits(e.target.value)} />
          <Button
            variant="outline"
            disabled={launch.busy}
            onClick={() =>
              void launch.run(async () => {
                const r = await grantNewcomers(Number(launchCredits), "Launch credits")
                onSaved()
                return `Gave ${r.credits} credits to ${r.granted} account${r.granted === 1 ? "" : "s"}.`
              })
            }
          >
            Give credits
          </Button>
          <Note note={launch.note} />
        </div>
      </div>

      <div className="mt-6 border-t pt-4 text-sm">
        <div className="font-bold">Payments (theTeller)</div>
        <p className="mt-1">
          {b.payments.configured ? (
            <>
              Keys are set. Mode: <b>{b.payments.mode}</b>.
            </>
          ) : (
            <>
              <b className="text-orange-700">Not set up.</b> Add THETELLER_MERCHANT_ID, THETELLER_API_USER and THETELLER_API_KEY to the
              server's .env, then redeploy. Buying is switched off in the app until then.
            </>
          )}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Customers return to {b.payments.returnUrl}. Open payments waiting for confirmation: {b.payments.open}.
        </p>
      </div>
    </Card>
  )
}

function ModelRow({ m, onChanged }: { m: AiModel; onChanged: () => void }) {
  const [d, setD] = useState({ inputPerM: String(m.inputPerM), outputPerM: String(m.outputPerM), cachedPerM: String(m.cachedPerM) })
  const act = useAction()
  const cell = `${field} h-9 w-24`
  return (
    <tr className="border-t align-middle">
      <td className="py-2 pr-3">
        <div className="font-bold">{m.label}</div>
        <div className="text-xs text-muted-foreground">
          {m.model} · {m.provider} · {m.kind.toLowerCase()}
        </div>
        {m.needsReview && <span className="mt-1 inline-block rounded-full bg-orange-100 px-2 py-0.5 text-xs font-bold text-orange-800">check price</span>}
      </td>
      {(["inputPerM", "outputPerM", "cachedPerM"] as const).map((k) => (
        <td key={k} className="px-1 py-2">
          <input className={cell} type="number" min={0} step="any" value={d[k]} onChange={(e) => setD({ ...d, [k]: e.target.value })} />
        </td>
      ))}
      <td className="py-2 pl-2 text-right">
        <div className="flex items-center justify-end gap-2">
          <Note note={act.note} />
          <Button
            size="sm"
            disabled={act.busy}
            onClick={() =>
              void act.run(async () => {
                await updateModel(m.id, {
                  inputPerM: Number(d.inputPerM),
                  outputPerM: Number(d.outputPerM),
                  cachedPerM: Number(d.cachedPerM),
                })
                onChanged()
              })
            }
          >
            Save
          </Button>
          {m.needsReview && (
            <Button size="sm" variant="outline" disabled={act.busy} onClick={() => void act.run(async () => { await confirmModel(m.id); onChanged() }, "Confirmed")}>
              Price is right
            </Button>
          )}
        </div>
      </td>
    </tr>
  )
}

function ModelsCard({ models, onChanged }: { models: AiModel[]; onChanged: () => void }) {
  const [adding, setAdding] = useState({ model: "", label: "", provider: "openai", kind: "CHAT" })
  const add = useAction()
  return (
    <Card title="Model prices (USD per million tokens)">
      <p className="mb-3 text-xs text-muted-foreground">
        A request is billed at the price here when it happens (history keeps what it was billed at). Cached is the price of input the
        provider served from its prompt cache. A model the AI service reports that isn't listed is added with default prices and flagged.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr>
              <th className="py-1 font-bold">Model</th>
              <th className="px-1 py-1 font-bold">Input</th>
              <th className="px-1 py-1 font-bold">Output</th>
              <th className="px-1 py-1 font-bold">Cached input</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {models.map((m) => (
              <ModelRow key={m.id + m.updatedAt} m={m} onChanged={onChanged} />
            ))}
          </tbody>
        </table>
      </div>
      <form
        className="mt-4 flex flex-wrap items-end gap-2 border-t pt-4"
        onSubmit={(e) => {
          e.preventDefault()
          void add.run(async () => {
            await createModel({ model: adding.model, label: adding.label || adding.model, provider: adding.provider, kind: adding.kind as AiModel["kind"] })
            setAdding({ ...adding, model: "", label: "" })
            onChanged()
          }, "Added: now set its prices")
        }}
      >
        <label className="text-xs font-bold">
          Model id
          <input className={`${field} mt-1 block w-48`} value={adding.model} onChange={(e) => setAdding({ ...adding, model: e.target.value })} placeholder="gpt-5-mini" required />
        </label>
        <label className="text-xs font-bold">
          Name
          <input className={`${field} mt-1 block w-40`} value={adding.label} onChange={(e) => setAdding({ ...adding, label: e.target.value })} />
        </label>
        <label className="text-xs font-bold">
          Provider
          <select className={`${field} mt-1 block`} value={adding.provider} onChange={(e) => setAdding({ ...adding, provider: e.target.value })}>
            <option value="openai">OpenAI</option>
            <option value="gemini">Gemini</option>
          </select>
        </label>
        <label className="text-xs font-bold">
          Kind
          <select className={`${field} mt-1 block`} value={adding.kind} onChange={(e) => setAdding({ ...adding, kind: e.target.value })}>
            <option value="CHAT">Chat</option>
            <option value="TRANSCRIBE">Speech to text</option>
            <option value="SPEECH">Text to speech</option>
          </select>
        </label>
        <Button type="submit" variant="outline" disabled={add.busy}>Add model</Button>
        <Note note={add.note} />
      </form>
    </Card>
  )
}

function PackRow({ p, b, onChanged }: { p: CreditPack; b: Billing; onChanged: () => void }) {
  const [d, setD] = useState({ name: p.name, usd: String(p.usd), bonusPercent: String(p.bonusPercent), active: p.active })
  const act = useAction()
  const base = Number(d.usd) * b.settings.creditsPerUsd * (1 + Number(d.bonusPercent) / 100)
  const ghs = Math.ceil(Number(d.usd) * b.settings.usdToGhs * 100) / 100
  return (
    <tr className="border-t align-middle">
      <td className="py-2 pr-2"><input className={`${field} h-9 w-36`} value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} /></td>
      <td className="px-1"><input className={`${field} h-9 w-24`} type="number" min={0.01} step="any" value={d.usd} onChange={(e) => setD({ ...d, usd: e.target.value })} /></td>
      <td className="px-1"><input className={`${field} h-9 w-20`} type="number" min={0} step={1} value={d.bonusPercent} onChange={(e) => setD({ ...d, bonusPercent: e.target.value })} /></td>
      <td className="px-2 tabular-nums">{credits(base)} credits<div className="text-xs text-muted-foreground">GHS {ghs.toFixed(2)}</div></td>
      <td className="px-1"><input type="checkbox" className="size-4" checked={d.active} onChange={(e) => setD({ ...d, active: e.target.checked })} aria-label="On sale" /></td>
      <td className="py-2 pl-2 text-right">
        <div className="flex items-center justify-end gap-2">
          <Note note={act.note} />
          <Button size="sm" disabled={act.busy} onClick={() => void act.run(async () => { await updatePack(p.id, { name: d.name, usd: Number(d.usd), bonusPercent: Math.round(Number(d.bonusPercent)), active: d.active }); onChanged() })}>Save</Button>
          <Button size="sm" variant="outline" disabled={act.busy} onClick={() => void act.run(async () => { await deletePack(p.id); onChanged() }, "Deleted")}>Delete</Button>
        </div>
      </td>
    </tr>
  )
}

function PacksCard({ b, onChanged }: { b: Billing; onChanged: () => void }) {
  const [n, setN] = useState({ name: "", usd: "", bonusPercent: "0" })
  const add = useAction()
  return (
    <Card title="Credit packs">
      <p className="mb-3 text-xs text-muted-foreground">
        Priced in USD. Credits = price × credits per dollar, plus the bonus. The cedi amount is what theTeller charges.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr>
              <th className="py-1 font-bold">Name</th>
              <th className="px-1 py-1 font-bold">Price (USD)</th>
              <th className="px-1 py-1 font-bold">Bonus %</th>
              <th className="px-2 py-1 font-bold">Buyer gets</th>
              <th className="px-1 py-1 font-bold">On sale</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {b.packs.map((p) => (
              <PackRow key={p.id + p.name + p.usd + p.bonusPercent + p.active} p={p} b={b} onChanged={onChanged} />
            ))}
          </tbody>
        </table>
      </div>
      <form
        className="mt-4 flex flex-wrap items-end gap-2 border-t pt-4"
        onSubmit={(e) => {
          e.preventDefault()
          void add.run(async () => {
            await createPack({ name: n.name, usd: Number(n.usd), bonusPercent: Math.round(Number(n.bonusPercent)), sortOrder: b.packs.length + 1 })
            setN({ name: "", usd: "", bonusPercent: "0" })
            onChanged()
          }, "Added")
        }}
      >
        <label className="text-xs font-bold">Name<input className={`${field} mt-1 block w-36`} value={n.name} onChange={(e) => setN({ ...n, name: e.target.value })} required /></label>
        <label className="text-xs font-bold">Price (USD)<input className={`${field} mt-1 block w-24`} type="number" min={0.01} step="any" value={n.usd} onChange={(e) => setN({ ...n, usd: e.target.value })} required /></label>
        <label className="text-xs font-bold">Bonus %<input className={`${field} mt-1 block w-20`} type="number" min={0} step={1} value={n.bonusPercent} onChange={(e) => setN({ ...n, bonusPercent: e.target.value })} /></label>
        <Button type="submit" variant="outline" disabled={add.busy}>Add pack</Button>
        <Note note={add.note} />
      </form>
    </Card>
  )
}

function PaymentsCard() {
  const { data, error, reload } = usePoll(getPayments, 20_000)
  return (
    <Card title="Recent payments">
      {error && <ErrorNote message={error} onRetry={reload} />}
      {!data ? (
        <Empty>Loading…</Empty>
      ) : data.length === 0 ? (
        <Empty>No payments yet.</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th className="py-1 font-bold">When</th>
                <th className="py-1 font-bold">Account</th>
                <th className="py-1 font-bold">Pack</th>
                <th className="py-1 text-right font-bold">Credits</th>
                <th className="py-1 text-right font-bold">Charged</th>
                <th className="py-1 font-bold">Status</th>
                <th className="py-1 font-bold">Reference</th>
              </tr>
            </thead>
            <tbody>
              {data.map((p) => (
                <tr key={p.id} className="border-t">
                  <td className="py-2">{ago(p.createdAt)}</td>
                  <td className="py-2">{p.user.fullName}<div className="text-xs text-muted-foreground">{p.user.email}</div></td>
                  <td className="py-2">{p.packName}</td>
                  <td className="py-2 text-right tabular-nums">{credits(p.credits)}</td>
                  <td className="py-2 text-right tabular-nums">GHS {p.amountGhs.toFixed(2)}<div className="text-xs text-muted-foreground">{usd(p.usd)} at {p.usdToGhs}</div></td>
                  <td className="py-2">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${p.status === "PAID" ? "bg-green-100 text-green-800" : p.status === "FAILED" ? "bg-red-100 text-red-800" : "bg-yellow-100 text-yellow-800"}`}>{p.status}</span>
                    {p.reason && <div className="text-xs text-muted-foreground">{p.reason}</div>}
                  </td>
                  <td className="py-2 font-mono text-xs">{p.transactionId}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}

function AccountRowView({ a, onChanged }: { a: AccountRow; onChanged: () => void }) {
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState("")
  const [note, setNote] = useState("")
  const act = useAction()
  return (
    <>
      <tr className="border-t">
        <td className="py-2">{a.fullName}<div className="text-xs text-muted-foreground">{a.email}</div></td>
        <td className="py-2 text-right font-bold tabular-nums">{credits(a.balance)}</td>
        <td className="py-2 text-right tabular-nums">{num(a.requests30)}</td>
        <td className="py-2 text-right tabular-nums">{num(a.inputTokens30)}</td>
        <td className="py-2 text-right tabular-nums">{num(a.outputTokens30)}</td>
        <td className="py-2 text-right tabular-nums">{num(a.cachedTokens30)}</td>
        <td className="py-2 text-right tabular-nums">{credits(a.credits30)}</td>
        <td className="py-2 text-right tabular-nums">{money(a.costUsd30)}</td>
        <td className="py-2 text-right"><Button size="sm" variant="outline" onClick={() => setOpen(!open)}>{open ? "Close" : "Adjust"}</Button></td>
      </tr>
      {open && (
        <tr className="bg-[#f6f9ff]">
          <td colSpan={9} className="p-3">
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                void act.run(async () => {
                  await adjustCredits(a.id, Number(amount), note)
                  setAmount("")
                  setNote("")
                  onChanged()
                }, "Done")
              }}
            >
              <label className="text-xs font-bold">Credits (negative takes away)<input className={`${field} mt-1 block w-36`} type="number" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} required /></label>
              <label className="text-xs font-bold">Note<input className={`${field} mt-1 block w-64`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why" /></label>
              <Button type="submit" disabled={act.busy}>Apply</Button>
              <Note note={act.note} />
            </form>
          </td>
        </tr>
      )}
    </>
  )
}

function AccountsCard() {
  const [search, setSearch] = useState("")
  const [term, setTerm] = useState("")
  useEffect(() => {
    const id = setTimeout(() => setTerm(search.trim()), 300)
    return () => clearTimeout(id)
  }, [search])
  const { data, error, reload } = usePoll(() => getAccounts(term), 30_000, [term])
  return (
    <Card title="Accounts: balance and use (30 days)">
      <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name, email or phone" className={`${field} mb-3 w-full max-w-sm`} />
      {error && <ErrorNote message={error} onRetry={reload} />}
      {!data ? (
        <Empty>Loading…</Empty>
      ) : data.length === 0 ? (
        <Empty>No accounts match.</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th className="py-1 font-bold">Account</th>
                <th className="py-1 text-right font-bold">Balance</th>
                <th className="py-1 text-right font-bold">Requests</th>
                <th className="py-1 text-right font-bold">Input tokens</th>
                <th className="py-1 text-right font-bold">Output tokens</th>
                <th className="py-1 text-right font-bold">Cached tokens</th>
                <th className="py-1 text-right font-bold">Credits used</th>
                <th className="py-1 text-right font-bold">AI cost</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.map((a) => (
                <AccountRowView key={a.id} a={a} onChanged={reload} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}
