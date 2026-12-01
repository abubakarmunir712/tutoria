import { Link } from "react-router-dom"

import { api, gradeLabel } from "../api"
import { useAuth } from "../auth"
import { Avatar, Bar, Card, Heading, Loader, useLoad } from "../ui"
import { WeekChart } from "../learner/widgets"

/** How every child is doing, side by side. */
export function ParentProgress() {
  const { me } = useAuth()
  const state = useLoad(() => api.allProgress(), [])
  return (
    <div className="mx-auto max-w-3xl">
      <Heading sub="This week and overall, for each child.">Progress</Heading>
      <Loader state={state}>
        {(list) => (
          <div className="grid gap-4">
            {list.map((p) => {
              const learner = me?.students.find((s) => s.id === p.studentId)
              return (
                <Card key={p.studentId}>
                  <div className="flex items-center gap-3">
                    {learner ? <Avatar learner={learner} size={44} /> : null}
                    <div className="flex-1">
                      <div className="text-lg font-black text-[#08185b]">{p.name}</div>
                      <div className="text-xs font-bold text-[#61759f]">{gradeLabel(p.grade)} · Level {p.level}</div>
                    </div>
                    <Link to={`/app/learner/${p.studentId}/progress`} className="text-sm font-extrabold text-[#0561e6] underline">
                      Details
                    </Link>
                  </div>
                  <div className="mt-3">
                    <Bar value={p.xpIntoLevel} max={p.xpForLevel} />
                    <div className="mt-1 text-xs font-bold text-[#61759f]">{p.xp} XP · {Math.max(0, p.nextLevelXp - p.xp)} XP to the next level</div>
                  </div>
                  <div className="mt-4 grid grid-cols-4 gap-2 text-center text-xs font-bold text-[#61759f]">
                    <Num v={p.streak} l="day streak" />
                    <Num v={p.questions} l="questions" />
                    <Num v={p.quizzes} l="quizzes" />
                    <Num v={p.masteredTopics} l="topics mastered" />
                  </div>
                  <div className="mt-4">
                    <WeekChart week={p.week} />
                  </div>
                </Card>
              )
            })}
          </div>
        )}
      </Loader>
    </div>
  )
}

const Num = ({ v, l }: { v: number; l: string }) => (
  <div className="rounded-2xl bg-[#f3f8ff] py-2">
    <div className="text-lg font-black text-[#08185b]">{v}</div>
    {l}
  </div>
)
