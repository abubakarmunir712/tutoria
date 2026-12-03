import { useEffect, useState } from "react"
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom"

import { api, type ChallengeInfo, type ChallengeOutcome, type Learner } from "../api"
import { Bar, Button, Card, Centered, ErrorNote, Spinner, cx } from "../ui"
import { Award } from "./widgets"

const LETTERS = ["A", "B", "C", "D"]

/** Tutoria Challenge: ten multiple-choice questions on a subject, answered one at a time. */
export function ChallengePage({ learner }: { learner: Learner }) {
  const { subject = "" } = useParams()
  const [params] = useSearchParams()
  const subjectName = decodeURIComponent(subject)
  const topic = params.get("topic") ?? undefined
  const nav = useNavigate()
  const [challenge, setChallenge] = useState<ChallengeInfo | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [index, setIndex] = useState(0)
  const [picked, setPicked] = useState<number | null>(null)
  const [outcome, setOutcome] = useState<ChallengeOutcome | null>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<ChallengeOutcome["result"]>(null)
  const [answers, setAnswers] = useState<{ pick: number; correctIndex: number; correct: boolean; explanation: string }[]>([])

  const [round, setRound] = useState(0)

  useEffect(() => {
    let live = true
    api.startChallenge(learner.id, subjectName, topic).then(
      (c) => {
        if (!live) return
        setChallenge(c)
        setAnswers(c.review)
        setIndex(c.review.length)
      },
      (e: unknown) => live && setError(e instanceof Error ? e.message : "Could not start the challenge.")
    )
    return () => {
      live = false
    }
  }, [learner.id, subjectName, topic, round])

  /** Start over with a fresh set of questions. */
  function begin() {
    setChallenge(null)
    setError(null)
    setIndex(0)
    setPicked(null)
    setOutcome(null)
    setDone(null)
    setAnswers([])
    setRound((r) => r + 1)
  }

  const back = `/app/learner/${learner.id}/ask/${encodeURIComponent(subjectName)}`
  if (error)
    return (
      <Centered>
        <div className="grid gap-3">
          <ErrorNote message={error} />
          <Link to={back}>
            <Button variant="ghost">Back</Button>
          </Link>
        </div>
      </Centered>
    )
  if (!challenge)
    return (
      <Centered>
        <div className="grid justify-items-center gap-3 text-center">
          <Spinner />
          <p className="text-sm font-bold text-[#61759f]">Writing your {subjectName} challenge…</p>
        </div>
      </Centered>
    )
  if (done) return <Result challenge={challenge} result={done} answers={answers} back={back} again={begin} />

  const q = challenge.questions[index]
  async function choose(i: number) {
    if (busy || outcome || !challenge) return
    setPicked(i)
    setBusy(true)
    setError(null)
    try {
      const o = await api.answerChallenge(challenge.id, i)
      setOutcome(o)
      setAnswers((a) => [...a, { pick: i, correctIndex: o.correctIndex, correct: o.correct, explanation: o.explanation }])
    } catch (err) {
      setPicked(null)
      setError(err instanceof Error ? err.message : "Could not check that answer.")
    }
    setBusy(false)
  }
  function next() {
    if (outcome?.finished && outcome.result) return setDone(outcome.result)
    setIndex(index + 1)
    setPicked(null)
    setOutcome(null)
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-4 flex items-center justify-between">
        <button onClick={() => nav(back)} className="text-sm font-extrabold text-[#0561e6]">
          ← Leave
        </button>
        <span className="text-sm font-extrabold text-[#61759f]">Tutoria Challenge · {topic ?? subjectName}</span>
      </div>
      <Bar value={index + (outcome ? 1 : 0)} max={challenge.total} />
      <Card className="mt-5">
        <div className="mb-1 text-xs font-extrabold uppercase tracking-wide text-[#0561e6]">
          Question {index + 1} of {challenge.total}
        </div>
        <p className="text-xl font-black text-[#08185b]">{q.question}</p>
        <div className="mt-4 grid gap-2.5">
          {q.options.map((opt, i) => {
            const right = outcome && i === outcome.correctIndex
            const wrong = outcome && i === picked && !outcome.correct
            return (
              <button
                key={i}
                onClick={() => choose(i)}
                disabled={!!outcome || busy}
                className={cx(
                  "flex items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left font-extrabold transition",
                  right
                    ? "border-[#0b9d6e] bg-[#d4f7ee] text-[#0b6e4f]"
                    : wrong
                      ? "border-[#e0526a] bg-[#ffe5ef] text-[#b3343a]"
                      : picked === i
                        ? "border-[#0561e6] bg-[#e2f1fe] text-[#08185b]"
                        : "border-[#dbe7f8] bg-white text-[#08185b] hover:border-[#0561e6] disabled:opacity-60"
                )}
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-black/5 text-sm">{LETTERS[i]}</span>
                <span>{opt}</span>
              </button>
            )
          })}
        </div>
        {error ? <div className="mt-3"><ErrorNote message={error} /></div> : null}
        {outcome ? (
          <div className={cx("mt-4 rounded-2xl p-4 text-sm font-bold", outcome.correct ? "bg-[#d4f7ee] text-[#0b6e4f]" : "bg-[#fff6c9] text-[#6b5500]")}>
            <div className="mb-1 text-base font-black">{outcome.correct ? "Correct! 🎉" : "Not quite"}</div>
            {outcome.explanation}
          </div>
        ) : null}
        {outcome ? (
          <Button className="mt-4" onClick={next}>
            {outcome.finished ? "See my result" : "Next question →"}
          </Button>
        ) : null}
      </Card>
    </div>
  )
}

function Result({
  challenge,
  result,
  answers,
  back,
  again,
}: {
  challenge: ChallengeInfo
  result: NonNullable<ChallengeOutcome["result"]>
  answers: { pick: number; correctIndex: number; correct: boolean; explanation: string }[]
  back: string
  again: () => void
}) {
  const pct = Math.round((result.score / result.total) * 100)
  return (
    <div className="mx-auto max-w-2xl">
      <Card className="!text-center">
        <div className="text-5xl">{pct >= 80 ? "🏆" : pct >= 50 ? "👏" : "💪"}</div>
        <h1 className="mt-2 text-3xl font-black text-[#08185b]">
          {result.score} / {result.total}
        </h1>
        <p className="font-extrabold text-[#61759f]">{challenge.topic ?? challenge.subject} challenge</p>
        <Award progress={result.progress ? { ...result.progress } : { xpGained: result.xp }} />
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Button onClick={again}>Try another challenge</Button>
          <Link to={back}>
            <Button variant="ghost">Back to the tutor</Button>
          </Link>
        </div>
      </Card>
      <div className="mt-5 grid gap-3">
        <h2 className="text-lg font-black text-[#08185b]">Look back</h2>
        {challenge.questions.map((q, i) => {
          const a = answers[i]
          if (!a) return null
          return (
            <Card key={i}>
              <div className="flex items-start justify-between gap-3">
                <div className="font-extrabold text-[#08185b]">{q.question}</div>
                <span className={cx("shrink-0 rounded-full px-2.5 py-0.5 text-xs font-extrabold", a.correct ? "bg-[#d4f7ee] text-[#0b6e4f]" : "bg-[#ffe5ef] text-[#b3343a]")}>
                  {a.correct ? "Correct" : "Not quite"}
                </span>
              </div>
              {!a.correct ? <div className="mt-1 text-sm font-semibold text-[#61759f]">You said: {q.options[a.pick]}</div> : null}
              <div className="mt-1 text-sm font-bold text-[#08185b]">Answer: {q.options[a.correctIndex]}</div>
              {a.explanation ? <div className="mt-1 text-sm font-semibold text-[#2b3a67]">{a.explanation}</div> : null}
            </Card>
          )
        })}
      </div>
    </div>
  )
}
