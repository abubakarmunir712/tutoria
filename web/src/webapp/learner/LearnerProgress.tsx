import { useState } from "react"

import { api, type Learner } from "../api"
import { Bar, Card, Heading, Loader, useLoad, cx } from "../ui"
import { WeekChart } from "./widgets"

export function LearnerProgress({ learner }: { learner: Learner }) {
  const progress = useLoad(() => api.progress(learner.id), [learner.id])
  const mastery = useLoad(() => api.masteryOverview(learner.id), [learner.id])
  return (
    <div className="mx-auto max-w-4xl">
      <Heading sub={`${learner.name}'s learning, this week and overall.`}>Progress</Heading>
      <Loader state={progress}>
        {(p) => (
          <div className="grid gap-5">
            <Card>
              <div className="flex items-center gap-4">
                <div className="flex size-16 flex-col items-center justify-center rounded-full bg-gradient-to-br from-[#ffb020] to-[#fc7b0a] text-white">
                  <span className="text-[10px] font-extrabold leading-none">LEVEL</span>
                  <span className="text-2xl font-black leading-none">{p.level}</span>
                </div>
                <div className="flex-1">
                  <div className="flex justify-between font-extrabold text-[#08185b]">
                    <span>{p.xp} XP</span>
                    <span className="text-sm text-[#61759f]">{Math.max(0, p.nextLevelXp - p.xp)} XP to level {p.level + 1}</span>
                  </div>
                  <div className="mt-2">
                    <Bar value={p.xpIntoLevel} max={p.xpForLevel} />
                  </div>
                </div>
              </div>
            </Card>

            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {[
                ["🔥", p.streak, "day streak"],
                ["🏅", p.bestStreak, "best streak"],
                ["💬", p.questions, "questions"],
                ["✅", p.quizzes, "quizzes"],
                ["📷", p.photos, "photos"],
                ["🎙️", p.voices, "voice chats"],
                ["📝", p.assignments, "assignments"],
                ["🏆", p.masteredTopics, "topics mastered"],
              ].map(([icon, v, l]) => (
                <Card key={l as string} className="!p-4 text-center">
                  <div className="text-xl">{icon}</div>
                  <div className="text-2xl font-black text-[#08185b]">{v}</div>
                  <div className="text-xs font-bold text-[#61759f]">{l}</div>
                </Card>
              ))}
            </div>

            <Card>
              <div className="mb-3 flex items-baseline justify-between">
                <h2 className="text-lg font-black text-[#08185b]">This week</h2>
                <span className="text-sm font-bold text-[#61759f]">
                  {p.questionsThisWeek} questions · {p.xpThisWeek} XP
                </span>
              </div>
              <WeekChart week={p.week} />
            </Card>

            <Loader state={mastery}>
              {(list) => {
                const m = list[0]
                if (!m) return null
                return (
                  <Card>
                    <h2 className="mb-3 text-lg font-black text-[#08185b]">Practice by subject</h2>
                    <div className="grid gap-3">
                      {m.bySubject.map((s) => (
                        <div key={s.subject}>
                          <div className="flex justify-between text-sm font-extrabold text-[#08185b]">
                            <span>{s.subject}</span>
                            <span className="text-[#61759f]">
                              {s.mastered + s.secure}/{s.total} secure{s.averageScore != null ? ` · avg ${Math.round(s.averageScore)}%` : ""}
                            </span>
                          </div>
                          <Bar value={s.mastered + s.secure} max={s.total} color="#12b886" />
                        </div>
                      ))}
                    </div>
                    {m.needsRevision.length ? (
                      <div className="mt-4 rounded-2xl bg-[#ffe5ef] p-3 text-sm font-bold text-[#b3343a]">
                        Worth another look: {m.needsRevision.slice(0, 5).map((u) => u.name).join(", ")}
                      </div>
                    ) : null}
                  </Card>
                )
              }}
            </Loader>

            <Card>
              <h2 className="mb-3 text-lg font-black text-[#08185b]">Badges</h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {p.badges.map((b) => (
                  <div key={b.code} title={b.description} className={cx("rounded-2xl border p-3 text-center", b.earned ? "border-[#fee517] bg-[#fff6c9]" : "border-[#eef3fb] bg-[#f6f9ff] opacity-60")}>
                    <div className="text-2xl">{b.earned ? "🏅" : "🔒"}</div>
                    <div className="text-sm font-black text-[#08185b]">{b.name}</div>
                    <div className="text-[11px] font-semibold text-[#61759f]">{b.description}</div>
                  </div>
                ))}
              </div>
            </Card>

            <Leaderboard learner={learner} />
          </div>
        )}
      </Loader>
    </div>
  )
}

function Leaderboard({ learner }: { learner: Learner }) {
  const board = useLoad(() => api.leaderboard(learner.id), [learner.id])
  const [busy, setBusy] = useState(false)
  async function set(visible: boolean) {
    setBusy(true)
    try {
      await api.setLeaderboardVisible(learner.id, visible)
      board.reload()
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card>
      <h2 className="mb-1 text-lg font-black text-[#08185b]">Class leaderboard</h2>
      <p className="mb-3 text-sm font-semibold text-[#61759f]">Weekly XP among learners in the same class. It is off unless you turn it on.</p>
      <Loader state={board}>
        {(b) =>
          b.hidden ? (
            <button disabled={busy} onClick={() => set(true)} className="rounded-full bg-[#0561e6] px-5 py-2.5 text-sm font-extrabold text-white disabled:opacity-60">
              Show me on the leaderboard
            </button>
          ) : (
            <div>
              {b.top.length === 0 ? <p className="text-sm font-semibold text-[#61759f]">No one has earned XP this week yet.</p> : null}
              <ol className="grid gap-2">
                {b.top.map((r) => (
                  <li key={r.rank} className={cx("flex items-center gap-3 rounded-2xl px-4 py-2.5 font-extrabold", r.isYou ? "bg-[#e2f1fe] text-[#0245b0]" : "bg-[#f6f9ff] text-[#08185b]")}>
                    <span className="w-6 text-center">{r.rank}</span>
                    <span className="flex-1">{r.name}</span>
                    <span>{r.xp} XP</span>
                  </li>
                ))}
              </ol>
              <button disabled={busy} onClick={() => set(false)} className="mt-3 text-sm font-bold text-[#61759f] underline">
                Hide me from the leaderboard
              </button>
            </div>
          )
        }
      </Loader>
    </Card>
  )
}
