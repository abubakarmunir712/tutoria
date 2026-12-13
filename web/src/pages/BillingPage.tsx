import { useEffect, useState, type FormEvent } from "react"

import { Button } from "@/components/ui/button"
import { Card, Empty, ErrorNote, Stat } from "@/components/ui-bits"
import {
  adjustCredits,
  confirmModel,
  createModel,
  createPack,
  deleteCode,
  deletePack,
  generateCodes,
  getCodes,
  importCodes,
  setCodeActive,
  getAccount,
  getAccounts,
  getBilling,
  getPayments,
  grantNewcomers,
  saveBillingSettings,
  updateModel,
  updatePack,
  type AccountDetail,
  type AccountRow,
  type AiModel,
  type Billing,
  type CodeImportResult,
  type CreditPack,
  type RedeemCodeRow,
} from "@/lib/api"
import { ago, gradeLabel, num, usd } from "@/lib/format"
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
  const [openId, setOpenId] = useState<string | null>(null)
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
      <CodesCard />
      <PaymentsCard onOpen={setOpenId} />
      <AccountsCard onOpen={setOpenId} />
      {openId && <AccountDialog id={openId} onClose={() => setOpenId(null)} />}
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

const Phone = ({ n }: { n: string }) => (
  <a href={`tel:${n}`} className="text-xs font-semibold text-[#0561e6] hover:underline" onClick={(e) => e.stopPropagation()}>{n}</a>
)

const STATUS_STYLE = { PAID: "bg-green-100 text-green-800", FAILED: "bg-red-100 text-red-800", PENDING: "bg-yellow-100 text-yellow-800" }

/** Everything about one account, so staff can call someone who did not finish paying. */
function AccountDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const { data, error, reload } = usePoll(() => getAccount(id), null, [id])
  const d: AccountDetail | null = data ?? null
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose()
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose])
  const row = (label: string, value: React.ReactNode) => (
    <div className="flex justify-between gap-4 border-t py-2 text-sm first:border-t-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-semibold">{value}</span>
    </div>
  )
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={onClose}>
      <aside role="dialog" aria-label="Account details" className="h-full w-full max-w-xl overflow-y-auto bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-extrabold text-[#08185b]">{d?.fullName ?? "Account"}</h2>
            {d && <span className="text-sm text-muted-foreground">{d.role === "PARENT" ? "Parent" : d.role === "STUDENT" ? "Learner" : d.role}</span>}
          </div>
          <Button variant="outline" size="sm" onClick={onClose}>Close</Button>
        </div>
        {error && <ErrorNote message={error} onRetry={reload} />}
        {!d ? (
          <Empty>Loading…</Empty>
        ) : (
          <div className="space-y-6">
            <div>
              <a href={`tel:${d.phone}`} className="inline-flex h-11 items-center rounded-full bg-[#0561e6] px-5 text-base font-bold text-white">Call {d.phone}</a>
              <div className="mt-3">
                {row("Phone", <a href={`tel:${d.phone}`} className="text-[#0561e6] hover:underline">{d.phone}</a>)}
                {row("Email", <a href={`mailto:${d.email}`} className="text-[#0561e6] hover:underline">{d.email}</a>)}
                {row("Credits", credits(d.balance))}
                {row("Joined", new Date(d.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }))}
                {row("Accepted terms", d.consentAt ? new Date(d.consentAt).toLocaleDateString("en-GB") : "No record")}
              </div>
            </div>

            <section>
              <h3 className="mb-1 font-bold">Payments</h3>
              {d.payments.length === 0 ? (
                <p className="text-sm text-muted-foreground">No payments.</p>
              ) : (
                <div className="space-y-2">
                  {d.payments.map((p) => (
                    <div key={p.id} className="flex items-start justify-between gap-3 rounded-2xl bg-[#f6f9ff] p-3 text-sm">
                      <div>
                        <b>{p.packName}</b> · {credits(p.credits)} credits
                        <div className="text-xs text-muted-foreground">{ago(p.createdAt)} · ref <span className="font-mono">{p.transactionId}</span></div>
                        {p.reason && <div className="text-xs text-muted-foreground">{p.reason}</div>}
                      </div>
                      <div className="text-right">
                        <div className="font-bold tabular-nums">GHS {p.amountGhs.toFixed(2)}</div>
                        <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${STATUS_STYLE[p.status]}`}>{p.status}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section>
              <h3 className="mb-1 font-bold">Learners</h3>
              {d.learners.length === 0 ? (
                <p className="text-sm text-muted-foreground">No learners added.</p>
              ) : (
                d.learners.map((l) => (
                  <div key={l.id} className="flex justify-between gap-3 border-t py-2 text-sm first:border-t-0">
                    <span><b>{l.name}</b> <span className="text-muted-foreground">{gradeLabel(l.grade)}</span></span>
                    <span className="text-muted-foreground">{num(l.xp)} XP · {num(l.questions)} questions · {ago(l.lastActiveAt)}</span>
                  </div>
                ))
              )}
            </section>

            <section>
              <h3 className="mb-1 font-bold">Use in the last 30 days</h3>
              {d.usage30.length === 0 ? (
                <p className="text-sm text-muted-foreground">None.</p>
              ) : (
                d.usage30.map((u) => (
                  <div key={u.kind} className="flex justify-between border-t py-2 text-sm first:border-t-0">
                    <span>{u.kind}</span>
                    <span className="tabular-nums text-muted-foreground">{num(u.requests)} requests · {credits(u.credits)} credits · {money(u.costUsd)}</span>
                  </div>
                ))
              )}
            </section>

            <section>
              <h3 className="mb-1 font-bold">Credit history</h3>
              {d.history.length === 0 ? (
                <p className="text-sm text-muted-foreground">No movements.</p>
              ) : (
                d.history.slice(0, 20).map((h) => (
                  <div key={h.id} className="flex justify-between gap-3 border-t py-2 text-sm first:border-t-0">
                    <span>{h.note || h.type}<div className="text-xs text-muted-foreground">{ago(h.createdAt)}</div></span>
                    <span className={`font-bold tabular-nums ${h.credits < 0 ? "text-destructive" : "text-green-700"}`}>{h.credits > 0 ? "+" : ""}{credits(h.credits)}</span>
                  </div>
                ))
              )}
            </section>
          </div>
        )}
      </aside>
    </div>
  )
}

function PaymentsCard({ onOpen }: { onOpen: (id: string) => void }) {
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
                  <td className="py-2">{p.user ? <><button type="button" className="text-left font-semibold text-[#0561e6] hover:underline" onClick={() => onOpen(p.user!.id)}>{p.user.fullName}</button><div className="text-xs text-muted-foreground">{p.user.email}</div><Phone n={p.user.phone} /></> : <span className="text-muted-foreground">Deleted account</span>}</td>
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

function AccountRowView({ a, onChanged, onOpen }: { a: AccountRow; onChanged: () => void; onOpen: (id: string) => void }) {
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState("")
  const [note, setNote] = useState("")
  const act = useAction()
  return (
    <>
      <tr className="border-t">
        <td className="py-2"><button type="button" className="text-left font-semibold text-[#0561e6] hover:underline" onClick={() => onOpen(a.id)}>{a.fullName}</button><div className="text-xs text-muted-foreground">{a.email}</div><Phone n={a.phone} /></td>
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

function AccountsCard({ onOpen }: { onOpen: (id: string) => void }) {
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
                <AccountRowView key={a.id} a={a} onChanged={reload} onOpen={onOpen} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}

const dateOnly = (v: string) => (v ? new Date(`${v}T23:59:59`).toISOString() : undefined)

/** Download text as a file (a CSV of the codes just made, so they can be printed or sent). */
function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }))
  const a = document.createElement("a")
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

function CodeRowView({ c, onChanged }: { c: RedeemCodeRow; onChanged: () => void }) {
  const act = useAction()
  const expired = c.expiresAt !== null && new Date(c.expiresAt) < new Date()
  const left = c.maxUses - c.uses
  return (
    <tr className="border-t">
      <td className="py-2 font-mono text-xs">{c.code}</td>
      <td className="py-2 text-right tabular-nums">{credits(c.credits)}</td>
      <td className="py-2 text-right tabular-nums">{c.uses} / {c.maxUses}</td>
      <td className="py-2">{c.batch ?? "–"}</td>
      <td className="py-2">
        {!c.active ? (
          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-bold text-gray-700">Off</span>
        ) : expired ? (
          <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-800">Expired</span>
        ) : left <= 0 ? (
          <span className="rounded-full bg-yellow-100 px-2 py-0.5 text-xs font-bold text-yellow-800">Used up</span>
        ) : (
          <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-bold text-green-800">Ready</span>
        )}
        {c.expiresAt && <div className="text-xs text-muted-foreground">until {new Date(c.expiresAt).toLocaleDateString("en-GB")}</div>}
      </td>
      <td className="py-2 text-right">
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button type="button" variant="outline" disabled={act.busy} onClick={() => void act.run(async () => { await setCodeActive(c.id, !c.active); onChanged() }, "Saved")}>
            {c.active ? "Switch off" : "Switch on"}
          </Button>
          {c.uses === 0 && (
            <Button type="button" variant="outline" disabled={act.busy} onClick={() => void act.run(async () => { await deleteCode(c.id); onChanged() }, "Deleted")}>
              Delete
            </Button>
          )}
        </div>
        <Note note={act.note} />
      </td>
    </tr>
  )
}

function CodesCard() {
  const [text, setText] = useState("")
  const [opts, setOpts] = useState({ batch: "", maxUses: "1", expires: "" })
  const [result, setResult] = useState<CodeImportResult | null>(null)
  const [gen, setGen] = useState({ count: "20", credits: "50" })
  const [made, setMade] = useState<string[]>([])
  const [search, setSearch] = useState("")
  const [term, setTerm] = useState("")
  const [status, setStatus] = useState("")
  const [batch, setBatch] = useState("")
  const imp = useAction()
  const mk = useAction()
  useEffect(() => {
    const id = setTimeout(() => setTerm(search.trim()), 300)
    return () => clearTimeout(id)
  }, [search])
  const list = usePoll(() => getCodes({ search: term, status, batch }), 30_000, [term, status, batch])
  const options = () => ({
    batch: opts.batch.trim() || undefined,
    maxUses: Math.max(1, Math.round(Number(opts.maxUses) || 1)),
    expiresAt: dateOnly(opts.expires),
  })

  return (
    <Card title="Redeem codes">
      <p className="mb-3 text-xs text-muted-foreground">
        Learners type a code in the app (Credits → Redeem a code) and get its credits once. Import codes you already have, or make new ones.
      </p>
      {list.data && (
        <p className="mb-3 text-sm font-semibold">
          {num(list.data.redeemed)} redeemed · {credits(list.data.creditsRedeemed)} credits given out
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault()
            void imp.run(async () => {
              const r = await importCodes(text, options())
              setResult(r)
              if (r.created > 0) {
                setText("")
                list.reload()
              }
              return `${r.created} code${r.created === 1 ? "" : "s"} saved (${credits(r.credits)} credits)`
            })
          }}
        >
          <h3 className="text-sm font-extrabold">Import a list</h3>
          <textarea
            className="h-32 w-full rounded-2xl border-2 bg-white p-3 font-mono text-xs outline-none focus-visible:border-[#0561e6]"
            placeholder={"One per line: CODE,credits\nWELCOME-2026,50\nSCHOOL-ABCD,100,30   (the 3rd number is how many learners can use it)"}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <label className="block text-xs font-bold">
            Or choose a .csv or .txt file
            <input
              type="file"
              accept=".csv,.txt,text/csv,text/plain"
              className="mt-1 block text-xs"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void f.text().then(setText)
              }}
            />
          </label>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs font-bold">Batch name<input className={`${field} mt-1 block w-32`} value={opts.batch} onChange={(e) => setOpts({ ...opts, batch: e.target.value })} placeholder="optional" /></label>
            <label className="text-xs font-bold">Uses per code<input className={`${field} mt-1 block w-24`} type="number" min={1} value={opts.maxUses} onChange={(e) => setOpts({ ...opts, maxUses: e.target.value })} /></label>
            <label className="text-xs font-bold">Expires<input className={`${field} mt-1 block`} type="date" value={opts.expires} onChange={(e) => setOpts({ ...opts, expires: e.target.value })} /></label>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={imp.busy || !text.trim()}>Import codes</Button>
            <Note note={imp.note} />
          </div>
          {result && (result.problems.length > 0 || result.alreadyExisted.length > 0) && (
            <div className="rounded-2xl bg-orange-50 p-3 text-xs text-orange-900">
              {result.alreadyExisted.length > 0 && <p className="font-semibold">Already in the system, skipped: {result.alreadyExisted.slice(0, 8).join(", ")}{result.alreadyExisted.length > 8 ? ` and ${result.alreadyExisted.length - 8} more` : ""}</p>}
              {result.problems.slice(0, 8).map((p) => (
                <p key={p.line}>Line {p.line} ({p.text}): {p.reason}</p>
              ))}
              {result.problems.length > 8 && <p>…and {result.problems.length - 8} more lines skipped.</p>}
            </div>
          )}
        </form>

        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault()
            void mk.run(async () => {
              const r = await generateCodes(Number(gen.count), Number(gen.credits), options())
              setMade(r.codes)
              list.reload()
              return `${r.created} codes made`
            })
          }}
        >
          <h3 className="text-sm font-extrabold">Or make new codes</h3>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs font-bold">How many<input className={`${field} mt-1 block w-24`} type="number" min={1} max={2000} value={gen.count} onChange={(e) => setGen({ ...gen, count: e.target.value })} required /></label>
            <label className="text-xs font-bold">Credits each<input className={`${field} mt-1 block w-28`} type="number" min={0.01} step="any" value={gen.credits} onChange={(e) => setGen({ ...gen, credits: e.target.value })} required /></label>
          </div>
          <p className="text-xs text-muted-foreground">Uses the batch name, uses per code and expiry from the left.</p>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant="outline" disabled={mk.busy}>Make codes</Button>
            <Note note={mk.note} />
          </div>
          {made.length > 0 && (
            <div className="space-y-2">
              <textarea readOnly className="h-24 w-full rounded-2xl border-2 bg-white p-3 font-mono text-xs" value={made.join("\n")} />
              <Button type="button" variant="outline" onClick={() => download("tutoria-codes.csv", `code,credits\n${made.map((c) => `${c},${gen.credits}`).join("\n")}\n`)}>
                Download CSV
              </Button>
            </div>
          )}
        </form>
      </div>

      <div className="mt-6 border-t pt-4">
        <div className="mb-3 flex flex-wrap gap-2">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search a code" className={`${field} w-48`} />
          <select className={field} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All</option>
            <option value="inactive">Switched off</option>
            <option value="expired">Expired</option>
          </select>
          <select className={field} value={batch} onChange={(e) => setBatch(e.target.value)}>
            <option value="">Any batch</option>
            {(list.data?.batches ?? []).map((b) => (b ? <option key={b} value={b}>{b}</option> : null))}
          </select>
        </div>
        {list.error && <ErrorNote message={list.error} onRetry={list.reload} />}
        {!list.data ? (
          <Empty>Loading…</Empty>
        ) : list.data.codes.length === 0 ? (
          <Empty>No codes yet.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className="py-1 font-bold">Code</th>
                  <th className="py-1 text-right font-bold">Credits</th>
                  <th className="py-1 text-right font-bold">Used</th>
                  <th className="py-1 font-bold">Batch</th>
                  <th className="py-1 font-bold">Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {list.data.codes.map((c) => (
                  <CodeRowView key={c.id + c.active + c.uses} c={c} onChanged={list.reload} />
                ))}
              </tbody>
            </table>
            {list.data.total > list.data.codes.length && (
              <p className="mt-2 text-xs text-muted-foreground">Showing the newest {list.data.codes.length} of {num(list.data.total)}. Search to find others.</p>
            )}
          </div>
        )}
      </div>
    </Card>
  )
}
