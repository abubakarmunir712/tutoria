import { Link } from "react-router-dom"

import { api, gradeLabel, type Learner, type Progress } from "../api"
import { useAuth } from "../auth"
import { Avatar, Button, Card, Heading, useLoad } from "../ui"

const greeting = () => {
  const h = new Date().getHours()
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"
}

export function ParentHome() {
  const { me } = useAuth()
  const progress = useLoad(() => api.allProgress(), [])
  if (!me) return null
  const byId = new Map<string, Progress>((progress.data ?? []).map((p) => [p.studentId, p]))
  return (
    <div className="mx-auto max-w-3xl">
      <Heading sub="Your children are ready to learn.">
        {greeting()}, {me.fullName.split(" ")[0]}!
      </Heading>
      <h2 className="mb-3 text-lg font-black text-[#08185b]">Your children</h2>
      <div className="grid gap-4">
        {me.students.map((l) => (
          <ChildCard key={l.id} learner={l} progress={byId.get(l.id)} />
        ))}
        <Link to="/app/children/new">
          <div className="flex items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-[#b9d4f7] bg-[#f3f8ff] p-5 font-extrabold text-[#0561e6] hover:bg-[#e8f1ff]">
            <span className="text-xl">＋</span> Add a child
          </div>
        </Link>
      </div>
    </div>
  )
}

function ChildCard({ learner, progress }: { learner: Learner; progress?: Progress }) {
  return (
    <Card>
      <div className="flex items-center gap-4">
        <Avatar learner={learner} size={56} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-lg font-black text-[#08185b]">{learner.name}</div>
          <span className="rounded-full bg-[#e2f1fe] px-2.5 py-0.5 text-xs font-extrabold text-[#0245b0]">{gradeLabel(learner.grade)}</span>
        </div>
        <Link to={`/app/learner/${learner.id}/edit`} className="text-sm font-bold text-[#61759f] hover:text-[#0561e6]">
          Edit
        </Link>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-[#f3f8ff] p-3 text-center">
        <Stat value={progress?.streak ?? 0} label="day streak" icon="🔥" />
        <Stat value={progress?.xp ?? 0} label={`XP · level ${progress?.level ?? 1}`} icon="⭐" />
        <Stat value={progress?.questionsThisWeek ?? 0} label="this week" icon="💬" />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        {learner.enrollments.length === 0 ? (
          <span className="font-semibold text-[#61759f]">No subjects chosen yet</span>
        ) : (
          <span className="font-semibold text-[#61759f]">{learner.enrollments.map((e) => e.subject.name).join(" · ")}</span>
        )}
        <Link to={`/app/learner/${learner.id}/subjects`} className="font-bold text-[#0561e6] underline">
          {learner.enrollments.length === 0 ? "Choose subjects" : "Change"}
        </Link>
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        <Link to={`/app/learner/${learner.id}`}>
          <Button>Start learning</Button>
        </Link>
        <Link to={`/app/learner/${learner.id}/progress`}>
          <Button variant="soft">View progress</Button>
        </Link>
      </div>
    </Card>
  )
}

const Stat = ({ value, label, icon }: { value: number; label: string; icon: string }) => (
  <div>
    <div className="text-xl font-black text-[#08185b]">
      <span className="mr-1">{icon}</span>
      {value}
    </div>
    <div className="text-[11px] font-bold text-[#61759f]">{label}</div>
  </div>
)
