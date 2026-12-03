import { useEffect, useState, type FormEvent } from "react"
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom"

import { api, type AnswerOutcome, type AssignmentInfo, type Learner, type QuizAttempt, type QuizResult, type Verdict } from "../api"
import { Bar, Button, Card, Centered, ErrorNote, Spinner, TextInput, useLoad, cx } from "../ui"
import { Award } from "./widgets"

const VERDICT: Record<Verdict, { label: string; style: string }> = {
  CORRECT: { label: "Correct! 🎉", style: "bg-[#d4f7ee] text-[#0b6e4f]" },
  PARTIAL: { label: "Nearly there", style: "bg-[#fff6c9] text-[#6b5500]" },
  INCORRECT: { label: "Not quite", style: "bg-[#ffe5ef] text-[#b3343a]" },
}

/** A short quiz or quick check on one unit: one question at a time, with feedback after each. */
export function QuizPage({ learner }: { learner: Learner }) {
  const { unitId = "" } = useParams()
  const [params] = useSearchParams()
  const mode = params.get("mode") === "CHECK" ? "CHECK" : "QUIZ"
  const [attempt, setAttempt] = useState<QuizAttempt | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [index, setIndex] = useState(0)
  const [answer, setAnswer] = useState("")
  const [outcome, setOutcome] = useState<AnswerOutcome | null>(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<QuizResult | null>(null)
  const nav = useNavigate()

  useEffect(() => {
    let live = true
    api.startQuiz(learner.id, unitId, mode).then(
      (a) => {
        if (!live) return
        setAttempt(a)
        if (a.finished && a.result) setResult(a.result)
        else setIndex(Math.max(0, a.questions.findIndex((q) => !q.settled)))
      },
      (e: unknown) => live && setError(e instanceof Error ? e.message : "Could not start.")
    )
    return () => {
      live = false
    }
  }, [learner.id, unitId, mode])

  const back = `/app/learner/${learner.id}/learn`
  if (error) return <Centered><div className="grid gap-3"><ErrorNote message={error} /><Link to={back}><Button variant="ghost">Back</Button></Link></div></Centered>
  if (!attempt) return <Centered><Spinner /></Centered>
  if (result) return <Result result={result} topic={attempt.topic.name} back={`${back}/${encodeURIComponent(attempt.topic.subject)}`} />

  const q = attempt.questions[index]
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!answer.trim()) return
    setBusy(true)
    setError(null)
    try {
      const o = await api.answerQuestion(attempt!.attemptId, q.id, answer.trim())
      setOutcome(o)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check that answer.")
    }
    setBusy(false)
  }
  function next() {
    if (outcome?.done && outcome.result) return setResult(outcome.result)
    const following = attempt!.questions.findIndex((x, i) => i > index && !x.settled)
    setIndex(following >= 0 ? following : index + 1)
    setAnswer("")
    setOutcome(null)
  }
  const retry = outcome && !outcome.settled && outcome.triesLeft > 0

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-4 flex items-center justify-between">
        <Link to={`${back}/${encodeURIComponent(attempt.topic.subject)}`} className="text-sm font-extrabold text-[#0561e6]">← Leave</Link>
        <span className="text-sm font-extrabold text-[#61759f]">{attempt.mode === "CHECK" ? "Quick check" : "Quiz"} · {attempt.topic.name}</span>
      </div>
      <Bar value={index + (outcome?.settled ? 1 : 0)} max={attempt.total} />
      <Card className="mt-5">
        <div className="mb-1 text-xs font-extrabold uppercase tracking-wide text-[#0561e6]">
          Question {index + 1} of {attempt.total} · {q.levelLabel}
        </div>
        <p className="text-xl font-black text-[#08185b]">{q.text}</p>
        <form onSubmit={submit} className="mt-4 grid gap-3">
          <TextInput value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Type your answer" disabled={!!outcome && !retry} autoFocus />
          {error ? <ErrorNote message={error} /> : null}
          {!outcome || retry ? (
            <Button type="submit" busy={busy} disabled={!answer.trim()}>
              {retry ? "Try again" : "Check answer"}
            </Button>
          ) : null}
        </form>
        {outcome ? (
          <div className={cx("mt-4 rounded-2xl p-4 text-sm font-bold", VERDICT[outcome.verdict].style)}>
            <div className="mb-1 text-base font-black">{VERDICT[outcome.verdict].label}</div>
            {outcome.feedback}
            {outcome.settled && outcome.correctAnswer && outcome.verdict !== "CORRECT" ? <div className="mt-2">The answer: {outcome.correctAnswer}</div> : null}
            {outcome.settled && outcome.workedSolution ? <div className="mt-2 opacity-90">{outcome.workedSolution}</div> : null}
            {retry ? <div className="mt-2 opacity-80">You have {outcome.triesLeft} more {outcome.triesLeft === 1 ? "try" : "tries"}.</div> : null}
          </div>
        ) : null}
        {outcome && !retry ? (
          <Button className="mt-4" onClick={next}>
            {outcome.done ? "See my result" : "Next question →"}
          </Button>
        ) : null}
      </Card>
      <button onClick={() => nav(back)} className="sr-only">Back</button>
    </div>
  )
}

function Result({ result, topic, back }: { result: QuizResult; topic: string; back: string }) {
  return (
    <div className="mx-auto max-w-2xl">
      <Card className="!text-center">
        <div className="text-5xl">{result.percent >= 80 ? "🏆" : result.percent >= 50 ? "👏" : "💪"}</div>
        <h1 className="mt-2 text-3xl font-black text-[#08185b]">{result.percent}%</h1>
        <p className="font-extrabold text-[#61759f]">
          {result.correct} of {result.total} correct · {topic}
        </p>
        <Award progress={result.progress ? { ...result.progress } : undefined} />
        {result.next ? <p className="mt-2 text-sm font-bold text-[#61759f]">Next up: {result.next.name}</p> : null}
      </Card>
      {result.review?.length ? (
        <div className="mt-5 grid gap-3">
          <h2 className="text-lg font-black text-[#08185b]">Look back</h2>
          {result.review.map((r, i) => (
            <Card key={i}>
              <div className="flex items-start justify-between gap-3">
                <div className="font-extrabold text-[#08185b]">{r.text}</div>
                <span className={cx("shrink-0 rounded-full px-2.5 py-0.5 text-xs font-extrabold", VERDICT[r.verdict].style)}>{VERDICT[r.verdict].label}</span>
              </div>
              {r.yourAnswer ? <div className="mt-1 text-sm font-semibold text-[#61759f]">You said: {r.yourAnswer}</div> : null}
              {r.verdict !== "CORRECT" && r.correctAnswer ? <div className="mt-1 text-sm font-bold text-[#08185b]">Answer: {r.correctAnswer}</div> : null}
              {r.verdict !== "CORRECT" && r.workedSolution ? <div className="mt-1 text-sm font-semibold text-[#2b3a67]">{r.workedSolution}</div> : null}
            </Card>
          ))}
        </div>
      ) : null}
      <Link to={back}>
        <Button className="mt-5">Back to practice</Button>
      </Link>
    </div>
  )
}

/** A short written task on a unit, marked by the tutor. */
export function AssignmentPage({ learner }: { learner: Learner }) {
  const { unitId = "" } = useParams()
  const info = useLoad<AssignmentInfo>(() => api.assignment(learner.id, unitId), [learner.id, unitId])
  const [response, setResponse] = useState("")
  const [reflection, setReflection] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<{ verdict: Verdict; feedback: string; progress?: QuizResult["progress"] } | null>(null)

  if (info.loading && !info.data) return <Centered><Spinner /></Centered>
  if (!info.data) return <ErrorNote message={info.error ?? "Could not load the assignment."} retry={info.reload} />
  const a = info.data
  const back = `/app/learner/${learner.id}/learn/${encodeURIComponent(a.subject)}`

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (response.trim().length < a.minChars) return setError(`Write a little more (at least ${a.minChars} characters).`)
    setBusy(true)
    setError(null)
    try {
      setDone(await api.submitAssignment(learner.id, unitId, response.trim(), reflection.trim() || undefined))
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit.")
    }
    setBusy(false)
  }

  return (
    <div className="mx-auto max-w-2xl">
      <Link to={back} className="text-sm font-extrabold text-[#0561e6]">← Back</Link>
      <h1 className="mb-4 mt-2 text-2xl font-black text-[#08185b]">Assignment · {a.topic}</h1>
      <Card>
        <p className="font-bold text-[#08185b]">{a.task}</p>
        <div className="mt-3 text-sm font-extrabold text-[#61759f]">Your work will be marked on:</div>
        <ul className="mt-1 list-disc pl-5 text-sm font-semibold text-[#2b3a67]">
          {a.successCriteria.map((c) => <li key={c}>{c}</li>)}
        </ul>
      </Card>
      {done ? (
        <Card className="mt-4">
          <div className={cx("rounded-2xl p-4 text-sm font-bold", VERDICT[done.verdict].style)}>
            <div className="mb-1 text-base font-black">{VERDICT[done.verdict].label}</div>
            {done.feedback}
          </div>
          <Award progress={done.progress} />
          <Link to={back}><Button className="mt-4">Back to practice</Button></Link>
        </Card>
      ) : (
        <form onSubmit={submit} className="mt-4 grid gap-3">
          {a.last ? <Card className="!bg-[#f3f8ff] text-sm font-semibold text-[#2b3a67]">Last time: {a.last.feedback}</Card> : null}
          <textarea value={response} onChange={(e) => setResponse(e.target.value)} rows={7} placeholder="Write your answer here" className="w-full rounded-2xl border-2 border-[#dce8f8] bg-white p-4 font-semibold text-[#08185b] outline-none focus:border-[#0561e6]" />
          <div className="text-sm font-bold text-[#61759f]">{a.reflectionPrompt}</div>
          <textarea value={reflection} onChange={(e) => setReflection(e.target.value)} rows={3} placeholder="Your reflection (optional)" className="w-full rounded-2xl border-2 border-[#dce8f8] bg-white p-4 font-semibold text-[#08185b] outline-none focus:border-[#0561e6]" />
          {error ? <ErrorNote message={error} /> : null}
          <Button type="submit" busy={busy}>Submit for marking</Button>
        </form>
      )}
    </div>
  )
}
