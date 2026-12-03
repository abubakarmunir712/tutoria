// The web app's connection to the Tutoria server: the same API the phone app uses.
import { API_BASE } from "@/lib/config"

const KEY = "tutoria-web-session"

export interface Session {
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

// ---- session (kept in this browser only)

function load(): Session | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null") as Session | null
  } catch {
    return null
  }
}

function save(s: Session | null) {
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s))
    else localStorage.removeItem(KEY)
  } catch {
    // Private mode: the sign-in lasts until the tab is closed.
  }
}

let session = load()
let onSignedOut: (() => void) | undefined

export const hasSession = () => session !== null
export const setSignedOutHandler = (fn: () => void) => {
  onSignedOut = fn
}
export function signOut() {
  session = null
  save(null)
}

// ---- requests

async function parse(res: Response): Promise<unknown> {
  const text = await res.text()
  const body = ((): unknown => {
    try {
      return text ? JSON.parse(text) : null
    } catch {
      return null
    }
  })()
  if (!res.ok) {
    const message = (body as { message?: string | string[] } | null)?.message
    throw new ApiError(res.status, (Array.isArray(message) ? message.join(", ") : message) ?? "Something went wrong. Please try again.")
  }
  return body
}

async function refresh(): Promise<boolean> {
  if (!session) return false
  try {
    const res = await fetch(`${API_BASE}/auth/refresh`, {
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

type Init = { method?: string; body?: unknown; form?: FormData; query?: Record<string, string | undefined>; raw?: boolean }

async function send(path: string, init: Init, authed: boolean): Promise<Response> {
  const url = new URL(`${API_BASE}${path}`, window.location.origin)
  for (const [k, v] of Object.entries(init.query ?? {})) if (v !== undefined) url.searchParams.set(k, v)
  const headers: Record<string, string> = {}
  if (init.body !== undefined) headers["Content-Type"] = "application/json"
  if (authed && session) headers.Authorization = `Bearer ${session.accessToken}`
  try {
    return await fetch(url, {
      method: init.method ?? (init.body !== undefined || init.form ? "POST" : "GET"),
      headers,
      body: init.form ?? (init.body !== undefined ? JSON.stringify(init.body) : undefined),
    })
  } catch {
    throw new ApiError(0, "Could not reach Tutoria. Check your connection and try again.")
  }
}

export async function request<T>(path: string, init: Init = {}): Promise<T> {
  let res = await send(path, init, true)
  if (res.status === 401 && (await refresh())) res = await send(path, init, true)
  if (res.status === 401) {
    signOut()
    onSignedOut?.()
  }
  return (await parse(res)) as T
}

async function publicRequest<T>(path: string, body: unknown): Promise<T> {
  return (await parse(await send(path, { body }, false))) as T
}

// ---- types

export type Grade = "B4" | "B5" | "B6" | "B7" | "B8" | "B9" | "SHS1" | "SHS2" | "SHS3"
export const GRADES: Grade[] = ["B4", "B5", "B6", "B7", "B8", "B9", "SHS1", "SHS2", "SHS3"]
export const gradeLabel = (g: string | null | undefined) => {
  if (!g) return "No class yet"
  if (g.startsWith("SHS")) return `SHS ${g.slice(3)}`
  return g.startsWith("B") ? (+g.slice(1) <= 6 ? `Class ${g.slice(1)}` : `JHS ${+g.slice(1) - 6}`) : g
}

export interface Subject {
  id: string
  name: string
  phase: string
}

export interface Learner {
  id: string
  name: string
  grade: string | null
  schoolType: "PUBLIC" | "PRIVATE" | null
  hideFromLeaderboard: boolean
  photoMime: string | null
  photoUpdatedAt: string | null
  enrollments: { subject: Subject }[]
}

export interface Me {
  id: string
  fullName: string
  email: string
  phone: string
  role: "PARENT" | "STUDENT"
  students: Learner[]
}

export interface Badge {
  code: string
  name: string
  description: string
  earned: boolean
  earnedAt: string | null
}

export interface Progress {
  studentId: string
  name?: string
  grade?: string
  xp: number
  level: number
  levelStartXp: number
  nextLevelXp: number
  xpIntoLevel: number
  xpForLevel: number
  streak: number
  bestStreak: number
  questions: number
  photos: number
  voices: number
  quizzes: number
  assignments: number
  masteredTopics: number
  lastSubject: string | null
  lastTopic: string | null
  lastActiveAt: string | null
  week: { day: string; count: number; xp: number }[]
  questionsThisWeek: number
  xpThisWeek: number
  recentTopics: { subject: string; topic: string | null; at: string }[]
  badges: Badge[]
}

export interface Citation {
  indicator_code: string
  strand: string
  substrand: string
  images: string[]
}

export interface ChatResult {
  answer: string
  citations: Citation[]
  conversationId?: string
  credits?: { used: number; balance: number | null }
  progress?: {
    xpGained: number
    level: number
    leveledUp: boolean
    streak: number
    newBadges: { code: string; name: string; description: string }[]
  }
}

export interface ConversationSummary {
  id: string
  title: string
  subject: string
  grade: string
  topic: string | null
  messages: number
  lastMessageAt: string
}

export interface SavedMessage {
  id: string
  role: "user" | "assistant"
  content: string
  hasImage: boolean
  citations: Citation[]
  createdAt: string
}

export interface CreditSummary {
  balance: number
  enforced: boolean
  creditsPerUsd: number
  history: { id: string; type: string; credits: number; balanceAfter: number; note: string | null; createdAt: string }[]
  usage30: { requests: number; credits: number }
}

export interface Pack {
  id: string
  name: string
  usd: number
  bonusPercent: number
  credits: number
  amountGhs: number
}

export interface PaymentState {
  id: string
  status: "PENDING" | "PAID" | "FAILED" | "EXPIRED"
  packName: string
  credits: number
  amountGhs: number
  reason: string | null
}

export interface Strand {
  name: string
  topics: { name: string; lessons: number }[]
}

export type Mastery = "NOT_STARTED" | "NEEDS_REVISION" | "DEVELOPING" | "SECURE" | "MASTERED"
export type Verdict = "CORRECT" | "PARTIAL" | "INCORRECT"

export interface PracticeUnit {
  id: string
  name: string
  strand: string
  term: string
  week: number
  order: number
  state: Mastery
  stateLabel: string
  bestScore: number | null
  attempts: number
  checked: boolean
  assignment: Verdict | null
  recommended: boolean
}

export interface MasterySummary {
  total: number
  started: number
  mastered: number
  secure: number
  developing: number
  needsRevision: number
}

export interface QuizQuestion {
  id: string
  order: number
  levelLabel: string
  text: string
  tries: number
  settled: boolean
  yourAnswer?: string | null
  verdict?: Verdict | null
  feedback?: string | null
  correctAnswer?: string | null
  workedSolution?: string | null
}

export interface QuizResult {
  percent: number
  correct: number
  total: number
  mastery: { state: Mastery }
  masteryBefore?: Mastery | null
  review: { text: string; verdict: Verdict; yourAnswer?: string | null; correctAnswer?: string | null; workedSolution?: string | null }[]
  weakLevels?: string[]
  progress?: { xpGained: number; level: number; leveledUp: boolean; newBadges: { code: string; name: string }[] }
  next?: { id: string; name: string } | null
  mode: "QUIZ" | "CHECK"
}

export interface ChallengeInfo {
  id: string
  subject: string
  topic: string | null
  total: number
  questions: { question: string; options: string[] }[]
  /** The questions already answered, with the key. */
  review: { pick: number; correct: boolean; correctIndex: number; explanation: string }[]
  finished: boolean
  score: number | null
  xp: number
}

export interface ChallengeOutcome {
  index: number
  correct: boolean
  correctIndex: number
  explanation: string
  finished: boolean
  result: { score: number; total: number; xp: number; progress?: QuizResult["progress"] } | null
}

export interface QuizAttempt {
  attemptId: string
  mode: "QUIZ" | "CHECK"
  finished: boolean
  topic: { id: string; name: string; subject: string }
  total: number
  questions: QuizQuestion[]
  result?: QuizResult | null
}

export interface AnswerOutcome {
  questionId: string
  settled: boolean
  verdict: Verdict
  feedback: string
  triesLeft: number
  correctAnswer?: string | null
  workedSolution?: string | null
  done?: boolean
  result?: QuizResult | null
}

export interface AssignmentInfo {
  topicId: string
  topic: string
  subject: string
  task: string
  successCriteria: string[]
  reflectionPrompt: string
  minChars: number
  last: { verdict: Verdict; feedback: string } | null
}

export interface MasteryOverview {
  studentId: string
  name: string
  grade: string
  total: number
  started: number
  mastered: number
  secure: number
  developing: number
  bySubject: (MasterySummary & { subject: string; averageScore: number | null })[]
  needsRevision: { topicId: string; subject: string; name: string; state: Mastery }[]
}

// ---- calls

export const api = {
  // account
  login: (identifier: string, password: string) => publicRequest<Session>("/auth/login", { identifier, password }),
  signup: (b: { fullName: string; email: string; phone: string; password: string; role: "PARENT" | "STUDENT" }) =>
    publicRequest<Session>("/auth/signup", { ...b, acceptTerms: true }),
  me: () => request<Me>("/me"),
  deleteAccount: (identifier: string, password: string) => publicRequest<{ deleted: boolean }>("/auth/delete-account", { identifier, password }),
  setSession(s: Session) {
    session = s
    save(s)
  },

  // learners
  subjects: (grade: string) => request<Subject[]>("/me/subjects", { query: { grade } }),
  createLearner: (b: { name: string; grade: string; schoolType: string }) => request<Learner>("/me/students", { body: b }),
  updateLearner: (id: string, b: { name?: string; grade?: string; schoolType?: string }) =>
    request<Learner>(`/me/students/${id}`, { method: "PATCH", body: b }),
  deleteLearner: (id: string) => request<null>(`/me/students/${id}`, { method: "DELETE" }),
  setSubjects: (id: string, subjectIds: string[]) => request<Learner>(`/me/students/${id}/subjects`, { method: "PUT", body: { subjectIds } }),

  // progress
  progress: (id: string) => request<Progress>(`/me/students/${id}/progress`),
  allProgress: () => request<Progress[]>("/me/progress"),
  leaderboard: (id: string) =>
    request<{ week: string; hidden: boolean; top: { rank: number; name: string; xp: number; isYou?: boolean }[]; you: unknown }>(
      `/me/students/${id}/leaderboard`
    ),
  setLeaderboardVisible: (id: string, visible: boolean) =>
    request<unknown>(`/me/students/${id}/leaderboard`, { method: "PUT", body: { visible } }),

  // curriculum and chat
  topics: (grade: string, subject: string) => request<{ strands: Strand[] }>("/curriculum/topics", { query: { grade, subject } }),
  ask: (b: { question: string; grade: string; subject: string; history: { role: string; content: string }[]; studentId: string; topic?: string; conversationId?: string; via?: string }) =>
    request<ChatResult>("/chat/ask", { body: b }),
  askImage: (image: Blob, f: { grade: string; subject: string; studentId: string; topic?: string; conversationId?: string; history: unknown[] }) => {
    const form = new FormData()
    form.set("image", image, "homework.jpg")
    form.set("grade", f.grade)
    form.set("subject", f.subject)
    form.set("studentId", f.studentId)
    if (f.topic) form.set("topic", f.topic)
    if (f.conversationId) form.set("conversationId", f.conversationId)
    if (f.history.length) form.set("history", JSON.stringify(f.history))
    return request<ChatResult>("/chat/ask-image", { form })
  },
  transcribe: async (audio: Blob, studentId: string) => {
    const form = new FormData()
    form.set("audio", audio, "question.webm")
    form.set("studentId", studentId)
    const r = await request<{ text?: string }>("/chat/transcribe", { form })
    return (r.text ?? "").trim()
  },
  speak: async (text: string, studentId: string): Promise<Blob> => {
    const call = () => send("/chat/speak", { body: { text, studentId } }, true)
    let res = await call()
    if (res.status === 401 && (await refresh())) res = await call()
    if (!res.ok) throw new ApiError(res.status, "Could not read the answer aloud.")
    return res.blob()
  },
  conversations: (id: string, subject?: string) => request<ConversationSummary[]>(`/me/students/${id}/conversations`, { query: { subject } }),
  conversation: (id: string, cid: string) => request<{ id: string; messages: SavedMessage[] }>(`/me/students/${id}/conversations/${cid}`),
  deleteConversation: (id: string, cid: string) => request<null>(`/me/students/${id}/conversations/${cid}`, { method: "DELETE" }),

  // practice
  practice: (studentId: string, subject: string) =>
    request<{ subject: string; grade: string; summary: MasterySummary; units: PracticeUnit[] }>("/quiz/topics", { query: { studentId, subject } }),
  masteryOverview: (studentId: string) => request<MasteryOverview[]>("/quiz/overview", { query: { studentId } }),
  startQuiz: (studentId: string, topicId: string, mode: "QUIZ" | "CHECK") => request<QuizAttempt>("/quiz/attempts", { body: { studentId, topicId, mode } }),
  resumeQuiz: (attemptId: string) => request<QuizAttempt>(`/quiz/attempts/${attemptId}`),
  answerQuestion: (attemptId: string, questionId: string, answer: string) =>
    request<AnswerOutcome>(`/quiz/attempts/${attemptId}/answer`, { body: { questionId, answer } }),
  startChallenge: (studentId: string, subject: string, topic?: string) =>
    request<ChallengeInfo>("/challenge", { body: { studentId, subject, topic } }),
  answerChallenge: (id: string, pick: number) => request<ChallengeOutcome>(`/challenge/${id}/answer`, { body: { pick } }),
  assignment: (studentId: string, topicId: string) => request<AssignmentInfo>(`/quiz/topics/${topicId}/assignment`, { query: { studentId } }),
  submitAssignment: (studentId: string, topicId: string, response: string, reflection?: string) =>
    request<{ verdict: Verdict; feedback: string; progress?: QuizResult["progress"] }>(`/quiz/topics/${topicId}/assignment`, {
      body: { studentId, response, reflection },
    }),

  // photos need the sign-in header, so they come as a blob
  photo: async (id: string): Promise<Blob | null> => {
    const call = () => send(`/me/students/${id}/photo`, {}, true)
    let res = await call()
    if (res.status === 401 && (await refresh())) res = await call()
    return res.ok ? res.blob() : null
  },
  uploadPhoto: (id: string, file: Blob) => {
    const form = new FormData()
    form.set("photo", file, "photo.jpg")
    return request<Learner>(`/me/students/${id}/photo`, { method: "PUT", form })
  },

  // credits
  credits: () => request<CreditSummary>("/billing/credits"),
  packs: () => request<{ paymentsEnabled: boolean; currency: string; packs: Pack[] }>("/billing/packs"),
  checkout: (packId: string) => request<{ paymentId: string; checkoutUrl: string; credits: number; amountGhs: number }>("/billing/checkout", { body: { packId } }),
  payment: (id: string) => request<PaymentState>(`/billing/payments/${id}`),
  redeem: (code: string) => request<{ credits: number; balance: number }>("/billing/redeem", { body: { code } }),
}
