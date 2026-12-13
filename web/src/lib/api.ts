// Talks to the Tutoria server. Signs in with the same /auth/login the app uses; the account
// must be an admin (see `npm run admin:create` in server/) or every /admin call is refused.

// In production the dashboard shares the site's domain and reaches the API through nginx at /api.
const BASE =
  (import.meta.env.VITE_API_URL as string | undefined) ?? (import.meta.env.PROD ? "/api" : "http://localhost:3001")
const KEY = "tutoria-admin-session"

interface Session {
  accessToken: string
  refreshToken: string
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

function load(): Session | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null") as Session | null
  } catch {
    return null
  }
}

function save(session: Session | null) {
  try {
    if (session) localStorage.setItem(KEY, JSON.stringify(session))
    else localStorage.removeItem(KEY)
  } catch {
    // Private mode: the session just lasts until the page is closed.
  }
}

let session = load()
let onSignedOut: (() => void) | undefined

export function setSignedOutHandler(fn: () => void) {
  onSignedOut = fn
}

export const hasSession = () => session !== null

async function parse(res: Response) {
  const text = await res.text()
  const body: unknown = text ? JSON.parse(text) : null
  if (!res.ok) {
    const message = (body as { message?: string | string[] } | null)?.message
    throw new ApiError(
      res.status,
      (Array.isArray(message) ? message.join(", ") : message) ?? "Request failed"
    )
  }
  return body
}

async function refresh(): Promise<boolean> {
  if (!session) return false
  try {
    const res = await fetch(`${BASE}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: session.refreshToken }),
    })
    if (!res.ok) return false
    session = (await res.json()) as Session
    save(session)
    return true
  } catch {
    return false
  }
}

export async function request<T>(
  path: string,
  init: { method?: string; body?: unknown } = {}
): Promise<T> {
  const send = () =>
    fetch(`${BASE}${path}`, {
      method: init.method ?? "GET",
      headers: {
        "Content-Type": "application/json",
        ...(session ? { Authorization: `Bearer ${session.accessToken}` } : {}),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    })
  let res = await send()
  // Access tokens last 15 minutes: renew once and retry.
  if (res.status === 401 && (await refresh())) res = await send()
  if (res.status === 401) {
    session = null
    save(null)
    onSignedOut?.()
  }
  return (await parse(res)) as T
}

export async function signIn(identifier: string, password: string) {
  const res = await fetch(`${BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier, password }),
  })
  session = (await parse(res)) as Session
  save(session)
  try {
    return await request<{ id: string; fullName: string; email: string }>("/admin/me")
  } catch (e) {
    signOut()
    if (e instanceof ApiError && e.status === 403) {
      throw new ApiError(403, "This account is not an admin.")
    }
    throw e
  }
}

export function signOut() {
  session = null
  save(null)
}

// --- Shapes returned by /admin/*

export interface Alert {
  id: "cap-reached" | "near-cap" | "spike" | "failures"
  level: "critical" | "warning"
  title: string
  detail: string
}

export interface Overview {
  generatedAt: string
  people: { parents: number; learners: number }
  active: { today: number; last7Days: number; last30Days: number }
  questions: { today: number; last7Days: number }
  quizzes: { today: number; last7Days: number; averageScore7Days: number | null; masteredUnits: number }
  alerts: Alert[]
  xpAwarded: number
  cost: {
    today: number
    last7Days: number
    last30Days: number
    callsToday: number
    errorsToday: number
    perSession7Days: number
  }
  limits: {
    dailyQuestionLimit: number
    dailyCostCapUsd: number
    dailyMarkingLimit: number
    costAlertPercent: number
    costTodayPercent: number | null
  }
  recent: {
    id: string
    kind: "QUESTION" | "PHOTO" | "VOICE"
    subject: string
    topic: string | null
    xp: number
    at: string
    learner: string
    grade: string | null
  }[]
}

export interface Usage {
  days: number
  daily: { day: string; calls: number; cost: number; errors: number; sessions: number }[]
  totals: { calls: number; cost: number; errors: number; sessions: number; costPerSession: number }
  byKind: { kind: string; calls: number; cost: number; avgMs: number; errors: number }[]
  bySubject: { subject: string; questions: number; learners: number }[]
  byHour: { hour: number; questions: number }[]
}

export interface Learning {
  days: number
  totals: { quizzes: number; checks: number; learners: number; averageScore: number; assignments: number }
  daily: { day: string; quizzes: number; avg: number }[]
  bySubject: { subject: string; quizzes: number; avg: number }[]
  hardest: { name: string; subject: string; grade: string; quizzes: number; avg: number }[]
  mastery: { state: string; units: number }[]
}

export interface LearnerRow {
  id: string
  name: string
  grade: string | null
  joinedAt: string
  account: string
  email: string
  selfSignedUp: boolean
  xp: number
  level: number
  streak: number
  questions: number
  lastActiveAt: string | null
  aiCalls30Days: number
  cost30Days: number
}

export interface Limits {
  dailyQuestionLimit: number
  dailyCostCapUsd: number
  dailyMarkingLimit: number
  costAlertPercent: number
}

export interface LearnerDetail {
  id: string
  name: string
  grade: string | null
  joinedAt: string
  account: string
  email: string
  selfSignedUp: boolean
  subjects: string[]
  hiddenFromLeaderboard: boolean
  stats: {
    xp: number
    level: number
    streak: number
    bestStreak: number
    questions: number
    quizzes: number
    assignments: number
    masteredTopics: number
    lastActiveAt: string | null
  }
  badges: { code: string; earnedAt: string }[]
  conversations: number
  aiCalls30Days: number
  cost30Days: number
  mastery: {
    topic: string
    subject: string
    code: string
    state: string
    attempts: number
    bestScore: number
    lastScore: number
    lastAttemptAt: string
  }[]
  attempts: { id: string; topic: string; subject: string; mode: "QUIZ" | "CHECK"; score: number | null; finishedAt: string }[]
  assignments: { topic: string; subject: string; verdict: string; at: string }[]
}

export const getOverview = () => request<Overview>("/admin/overview")
export const getUsage = (days: number) => request<Usage>(`/admin/usage?days=${days}`)
export const getLearning = (days: number) => request<Learning>(`/admin/learning?days=${days}`)
export const getLearners = (search: string, skip: number, take: number) =>
  request<{ total: number; students: LearnerRow[] }>(
    `/admin/students?take=${take}&skip=${skip}${search ? `&search=${encodeURIComponent(search)}` : ""}`
  )
export const getLearner = (id: string) => request<LearnerDetail>(`/admin/students/${id}`)
export const getLimits = () => request<Limits>("/admin/settings")
export const saveLimits = (limits: Limits) =>
  request<Limits>("/admin/settings", { method: "PUT", body: limits })

// --- Billing: credits, model prices, packs, payments

export interface BillingSettings {
  creditsPerUsd: number
  usdToGhs: number
  signupBonusCredits: number
  /** 1 = requests are charged and blocked at zero; 0 = usage is only measured */
  creditsEnforced: number
}

export interface AiModel {
  id: string
  provider: string
  model: string
  label: string
  kind: "CHAT" | "TRANSCRIBE" | "SPEECH"
  inputPerM: number
  outputPerM: number
  cachedPerM: number
  active: boolean
  needsReview: boolean
  updatedAt: string
}

export interface CreditPack {
  id: string
  name: string
  usd: number
  bonusPercent: number
  active: boolean
  sortOrder: number
}

export interface Billing {
  settings: BillingSettings
  payments: {
    mode: "test" | "live"
    configured: boolean
    returnUrl: string
    paidCount30: number
    paidUsd30: number
    paidGhs30: number
    creditsSold30: number
    open: number
  }
  usage30: {
    costUsd: number
    credits: number
    inputTokens: number
    outputTokens: number
    cachedTokens: number
  }
  models: AiModel[]
  packs: CreditPack[]
}

export interface PaymentRow {
  id: string
  transactionId: string
  status: "PENDING" | "PAID" | "FAILED"
  packName: string
  usd: number
  credits: number
  amountGhs: number
  usdToGhs: number
  reason: string | null
  user: { id: string; fullName: string; email: string; phone: string } | null
  createdAt: string
  paidAt: string | null
}

export interface AccountRow {
  id: string
  fullName: string
  email: string
  phone: string
  role: string
  balance: number
  requests30: number
  inputTokens30: number
  outputTokens30: number
  cachedTokens30: number
  credits30: number
  costUsd30: number
}

export interface AccountDetail {
  id: string
  fullName: string
  email: string
  phone: string
  role: string
  createdAt: string
  consentAt: string | null
  balance: number
  learners: { id: string; name: string; grade: string | null; xp: number; questions: number; lastActiveAt: string | null }[]
  payments: {
    id: string
    transactionId: string
    status: "PENDING" | "PAID" | "FAILED"
    packName: string
    credits: number
    amountGhs: number
    reason: string | null
    createdAt: string
    paidAt: string | null
  }[]
  history: { id: string; type: string; credits: number; balanceAfter: number; note: string | null; createdAt: string }[]
  usage30: { kind: string; requests: number; credits: number; costUsd: number }[]
}

export const getBilling = () => request<Billing>("/admin/billing")
export const saveBillingSettings = (s: Partial<BillingSettings>) =>
  request<BillingSettings>("/admin/billing/settings", { method: "PUT", body: s })
export const createModel = (m: Partial<AiModel>) =>
  request<AiModel>("/admin/billing/models", { method: "POST", body: m })
export const updateModel = (id: string, m: Partial<AiModel>) =>
  request<AiModel>(`/admin/billing/models/${id}`, { method: "PUT", body: m })
export const confirmModel = (id: string) =>
  request<AiModel>(`/admin/billing/models/${id}/confirm`, { method: "POST" })
export const createPack = (p: Partial<CreditPack>) =>
  request<CreditPack>("/admin/billing/packs", { method: "POST", body: p })
export const updatePack = (id: string, p: Partial<CreditPack>) =>
  request<CreditPack>(`/admin/billing/packs/${id}`, { method: "PUT", body: p })
export const deletePack = (id: string) =>
  request<{ ok: boolean }>(`/admin/billing/packs/${id}`, { method: "DELETE" })
export const getPayments = () => request<PaymentRow[]>("/admin/billing/payments?take=30")
export const getAccounts = (search: string) =>
  request<AccountRow[]>(`/admin/billing/accounts?take=30${search ? `&search=${encodeURIComponent(search)}` : ""}`)
export const getAccount = (id: string) => request<AccountDetail>(`/admin/billing/accounts/${id}`)
export const adjustCredits = (id: string, credits: number, note: string) =>
  request<{ balance: number }>(`/admin/billing/accounts/${id}/credits`, { method: "POST", body: { credits, note } })
export const grantNewcomers = (credits: number, note: string) =>
  request<{ granted: number; credits: number }>("/admin/billing/grant-newcomers", {
    method: "POST",
    body: { credits, note },
  })

export interface RedeemCodeRow {
  id: string
  code: string
  credits: number
  maxUses: number
  uses: number
  batch: string | null
  active: boolean
  expiresAt: string | null
  createdAt: string
}
export interface CodeList {
  total: number
  redeemed: number
  creditsRedeemed: number
  batches: (string | null)[]
  codes: RedeemCodeRow[]
}
export interface CodeImportResult {
  created: number
  credits: number
  alreadyExisted: string[]
  problems: { line: number; text: string; reason: string }[]
}
export interface CodeOptions {
  batch?: string
  maxUses?: number
  expiresAt?: string
}
export const getCodes = (q: { search?: string; batch?: string; status?: string }) => {
  const p = new URLSearchParams({ take: "50" })
  for (const [k, v] of Object.entries(q)) if (v) p.set(k, v)
  return request<CodeList>(`/admin/billing/codes?${p}`)
}
export const importCodes = (text: string, o: CodeOptions) =>
  request<CodeImportResult>("/admin/billing/codes/import", { method: "POST", body: { text, ...o } })
export const generateCodes = (count: number, credits: number, o: CodeOptions) =>
  request<{ created: number; codes: string[] }>("/admin/billing/codes/generate", {
    method: "POST",
    body: { count, credits, ...o },
  })
export const setCodeActive = (id: string, active: boolean) =>
  request<{ ok: boolean }>(`/admin/billing/codes/${id}`, { method: "PATCH", body: { active } })
export const deleteCode = (id: string) => request<{ ok: boolean }>(`/admin/billing/codes/${id}`, { method: "DELETE" })
