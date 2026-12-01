import { Link } from "react-router-dom"

import { api, gradeLabel, type Learner } from "../api"
import { Avatar, Bar, Button, Card, Loader, useLoad } from "../ui"
import { subjectArt } from "./widgets"

const greeting = () => {
  const h = new Date().getHours()
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"
}

export function LearnerHome({ learner }: { learner: Learner }) {
  const progress = useLoad(() => api.progress(learner.id), [learner.id])
  const base = `/app/learner/${learner.id}`
  const subjects = learner.enrollments.map((e) => e.subject)
  const firstSubject = encodeURIComponent((progress.data?.lastSubject ?? subjects[0]?.name) || "")

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6 flex items-center gap-4">
        <Avatar learner={learner} size={60} />
        <div>
          <h1 className="text-2xl font-black text-[#08185b] md:text-3xl">
            {greeting()}, {learner.name.split(" ")[0]}!
          </h1>
          <p className="text-sm font-semibold text-[#61759f]">
            {gradeLabel(learner.grade)} · Ready to learn something new today?
          </p>
        </div>
      </div>

      <Loader state={progress}>
        {(p) => (
          <div className="grid gap-5">
            <Card className="!border-0 bg-gradient-to-br from-[#0561e6] to-[#0245b0] !text-white">
              <div className="text-sm font-bold text-white/80">{p.questions === 0 ? "Welcome" : "Keep going"}</div>
              <div className="mt-1 text-2xl font-black">{p.questions === 0 ? "Start your first lesson" : p.lastTopic ? `Continue: ${p.lastTopic}` : "Ask Tutoria anything"}</div>
              <p className="mt-1 text-sm font-semibold text-white/85">Ask a question, snap your homework or pick a topic.</p>
              <Link to={firstSubject ? `${base}/ask/${firstSubject}` : `${base}/ask`}>
                <Button variant="yellow" className="mt-4">
                  Ask Tutoria →
                </Button>
              </Link>
            </Card>

            <div>
              <h2 className="mb-3 text-lg font-black text-[#08185b]">What would you like to do?</h2>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {[
                  { to: `${base}/ask`, icon: "💬", label: "Ask Tutoria", sub: "Get help", bg: "#e8f1ff" },
                  { to: `${base}/ask`, icon: "🎙️", label: "Voice Tutor", sub: "Talk and learn", bg: "#fff0d9" },
                  { to: `${base}/ask`, icon: "📷", label: "Snap & Solve", sub: "Use your camera", bg: "#ffe5ef" },
                  { to: `${base}/learn`, icon: "📚", label: "Learn by Topic", sub: "Explore subjects", bg: "#efe1ff" },
                ].map((a) => (
                  <Link key={a.label} to={a.to} className="rounded-3xl p-4 text-center transition hover:-translate-y-0.5" style={{ background: a.bg }}>
                    <div className="text-3xl">{a.icon}</div>
                    <div className="mt-2 font-black text-[#08185b]">{a.label}</div>
                    <div className="text-xs font-bold text-[#61759f]">{a.sub}</div>
                  </Link>
                ))}
              </div>
            </div>

            <div>
              <h2 className="mb-3 text-lg font-black text-[#08185b]">Your learning journey</h2>
              <div className="grid gap-3 md:grid-cols-2">
                <Link to={`${base}/progress`}>
                  <Card className="h-full">
                    <div className="flex items-center gap-4">
                      <div className="flex size-14 flex-col items-center justify-center rounded-full bg-gradient-to-br from-[#ffb020] to-[#fc7b0a] text-white">
                        <span className="text-[9px] font-extrabold leading-none">LEVEL</span>
                        <span className="text-xl font-black leading-none">{p.level}</span>
                      </div>
                      <div className="flex-1">
                        <div className="flex justify-between text-sm font-extrabold text-[#08185b]">
                          <span>Your XP</span>
                          <span>{p.xp} XP</span>
                        </div>
                        <div className="my-1.5">
                          <Bar value={p.xpIntoLevel} max={p.xpForLevel} />
                        </div>
                        <div className="text-xs font-bold text-[#61759f]">{Math.max(0, p.nextLevelXp - p.xp)} XP to level {p.level + 1}</div>
                      </div>
                    </div>
                  </Card>
                </Link>
                <div className="grid grid-cols-2 gap-3">
                  <Card className="text-center">
                    <div className="text-2xl">🔥</div>
                    <div className="text-2xl font-black text-[#08185b]">{p.streak}</div>
                    <div className="text-xs font-bold text-[#61759f]">day streak</div>
                  </Card>
                  <Card className="text-center">
                    <div className="text-2xl">💬</div>
                    <div className="text-2xl font-black text-[#08185b]">{p.questions}</div>
                    <div className="text-xs font-bold text-[#61759f]">questions asked</div>
                  </Card>
                </div>
              </div>
            </div>

            <div>
              <h2 className="mb-3 text-lg font-black text-[#08185b]">Your subjects</h2>
              <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                {subjects.map((s) => {
                  const art = subjectArt(s.name)
                  return (
                    <Link key={s.id} to={`${base}/learn/${encodeURIComponent(s.name)}`} className="flex items-center gap-3 rounded-3xl border border-[#dce8f8] bg-white p-4 font-extrabold text-[#08185b] hover:border-[#0561e6]">
                      <span className="flex size-11 items-center justify-center rounded-2xl text-xl" style={{ background: art.bg }}>
                        {art.icon}
                      </span>
                      {s.name}
                    </Link>
                  )
                })}
              </div>
            </div>
          </div>
        )}
      </Loader>
    </div>
  )
}
