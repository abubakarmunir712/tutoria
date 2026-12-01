import { useState } from "react"
import { Link, useParams } from "react-router-dom"

import { api, type Learner, type Mastery, type PracticeUnit } from "../api"
import { Bar, Card, ErrorNote, Heading, Loader, useLoad, cx } from "../ui"
import { subjectArt } from "./widgets"

export function LearnPage({ learner }: { learner: Learner }) {
  const overview = useLoad(() => api.masteryOverview(learner.id), [learner.id])
  const subjects = learner.enrollments.map((e) => e.subject)
  return (
    <div className="mx-auto max-w-4xl">
      <Heading sub="Pick a subject to explore its topics and practise.">Learn</Heading>
      <div className="grid gap-3 sm:grid-cols-2">
        {subjects.map((s) => {
          const art = subjectArt(s.name)
          const m = overview.data?.[0]?.bySubject.find((b) => b.subject === s.name)
          return (
            <Link key={s.id} to={`/app/learner/${learner.id}/learn/${encodeURIComponent(s.name)}`}>
              <Card className="h-full">
                <div className="flex items-center gap-3">
                  <span className="flex size-12 items-center justify-center rounded-2xl text-2xl" style={{ background: art.bg }}>
                    {art.icon}
                  </span>
                  <div className="font-black text-[#08185b]">{s.name}</div>
                </div>
                {m ? (
                  <div className="mt-3">
                    <Bar value={m.mastered + m.secure} max={m.total} color="#12b886" />
                    <div className="mt-1 text-xs font-bold text-[#61759f]">
                      {m.mastered + m.secure} of {m.total} units secure
                    </div>
                  </div>
                ) : null}
              </Card>
            </Link>
          )
        })}
      </div>
    </div>
  )
}

const STATE_STYLE: Record<Mastery, string> = {
  NOT_STARTED: "bg-[#eef3fb] text-[#61759f]",
  NEEDS_REVISION: "bg-[#ffe5ef] text-[#d12a5c]",
  DEVELOPING: "bg-[#fff0d9] text-[#c4590a]",
  SECURE: "bg-[#d4f7ee] text-[#0b8a63]",
  MASTERED: "bg-[#d4f7ee] text-[#0b8a63]",
}

export function SubjectPage({ learner }: { learner: Learner }) {
  const { subject = "" } = useParams()
  const name = decodeURIComponent(subject)
  const [tab, setTab] = useState<"practice" | "topics">("practice")
  const base = `/app/learner/${learner.id}`
  const art = subjectArt(name)
  return (
    <div className="mx-auto max-w-3xl">
      <Link to={`${base}/learn`} className="text-sm font-extrabold text-[#0561e6]">
        ← All subjects
      </Link>
      <div className="mb-5 mt-2 flex items-center gap-3">
        <span className="flex size-12 items-center justify-center rounded-2xl text-2xl" style={{ background: art.bg }}>
          {art.icon}
        </span>
        <h1 className="text-2xl font-black text-[#08185b] md:text-3xl">{name}</h1>
        <Link to={`${base}/ask/${encodeURIComponent(name)}`} className="ml-auto rounded-full bg-[#0561e6] px-4 py-2 text-sm font-extrabold text-white">
          Ask the tutor
        </Link>
      </div>
      <div className="mb-5 grid grid-cols-2 gap-2 rounded-2xl bg-[#e2f1fe] p-1.5">
        {(["practice", "topics"] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={cx("rounded-xl py-2.5 text-sm font-extrabold", tab === t ? "bg-white text-[#0561e6] shadow" : "text-[#61759f]")}>
            {t === "practice" ? "Practice" : "Curriculum topics"}
          </button>
        ))}
      </div>
      {tab === "practice" ? <Practice learner={learner} subject={name} /> : <Topics learner={learner} subject={name} />}
    </div>
  )
}

function Topics({ learner, subject }: { learner: Learner; subject: string }) {
  const state = useLoad(() => api.topics(learner.grade!, subject), [learner.id, subject])
  const base = `/app/learner/${learner.id}`
  return (
    <Loader state={state}>
      {(d) =>
        d.strands.length === 0 ? (
          <ErrorNote message="No topics for this subject yet." />
        ) : (
          <div className="grid gap-5">
            {d.strands.map((s) => (
              <div key={s.name}>
                <h2 className="mb-2 text-sm font-black uppercase tracking-wide text-[#61759f]">{s.name}</h2>
                <div className="grid gap-2">
                  {s.topics.map((t) => (
                    <Link
                      key={t.name}
                      to={`${base}/ask/${encodeURIComponent(subject)}?topic=${encodeURIComponent(t.name)}`}
                      className="flex items-center justify-between rounded-2xl border border-[#dce8f8] bg-white px-4 py-3 font-extrabold text-[#08185b] hover:border-[#0561e6]"
                    >
                      {t.name}
                      <span className="text-xs font-bold text-[#61759f]">{t.lessons} lessons →</span>
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )
      }
    </Loader>
  )
}

function Practice({ learner, subject }: { learner: Learner; subject: string }) {
  const state = useLoad(() => api.practice(learner.id, subject), [learner.id, subject])
  const base = `/app/learner/${learner.id}`
  return (
    <Loader state={state}>
      {(d) => (
        <div className="grid gap-3">
          <Card>
            <div className="flex justify-between text-sm font-extrabold text-[#08185b]">
              <span>{d.summary.mastered + d.summary.secure} of {d.summary.total} units secure</span>
              <span className="text-[#61759f]">{d.summary.needsRevision} to revise</span>
            </div>
            <div className="mt-2">
              <Bar value={d.summary.mastered + d.summary.secure} max={d.summary.total} color="#12b886" />
            </div>
          </Card>
          {d.units.map((u: PracticeUnit) => (
            <Card key={u.id}>
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-[#61759f]">
                    {u.strand} · {u.term}, week {u.week}
                  </div>
                  <div className="font-black text-[#08185b]">
                    {u.name} {u.recommended ? <span className="ml-1 rounded-full bg-[#fee517] px-2 py-0.5 text-[10px] font-extrabold text-[#08185b]">Next up</span> : null}
                  </div>
                </div>
                <span className={cx("rounded-full px-3 py-1 text-xs font-extrabold", STATE_STYLE[u.state])}>
                  {u.stateLabel}
                  {u.bestScore != null ? ` · ${Math.round(u.bestScore)}%` : ""}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link to={`${base}/quiz/${u.id}?mode=QUIZ`} className="rounded-full bg-[#0561e6] px-4 py-1.5 text-sm font-extrabold text-white">
                  {u.attempts ? "Practise again" : "Start quiz"}
                </Link>
                <Link to={`${base}/quiz/${u.id}?mode=CHECK`} className="rounded-full bg-[#e2f1fe] px-4 py-1.5 text-sm font-extrabold text-[#0245b0]">
                  Quick check
                </Link>
                <Link to={`${base}/assignment/${u.id}`} className="rounded-full bg-[#fff0d9] px-4 py-1.5 text-sm font-extrabold text-[#c4590a]">
                  Assignment{u.assignment ? " ✓" : ""}
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </Loader>
  )
}
