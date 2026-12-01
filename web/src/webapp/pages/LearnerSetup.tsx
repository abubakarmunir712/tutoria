import { useState, type FormEvent } from "react"
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom"

import { api, GRADES, gradeLabel, type Learner } from "../api"
import { useAuth } from "../auth"
import { Avatar, Button, Card, ErrorNote, Field, Heading, Loader, Select, TextInput, useLoad } from "../ui"

/** Add a child (parent) or say what class you are in (student). Also edits an existing learner. */
export function LearnerFormPage() {
  const { me, refresh } = useAuth()
  const { id } = useParams()
  const [params] = useSearchParams()
  const nav = useNavigate()
  const existing = me?.students.find((s) => s.id === id) ?? null
  const isParent = me?.role === "PARENT"
  const first = params.get("first") === "1"

  const [name, setName] = useState(existing?.name ?? (isParent ? "" : (me?.fullName.split(" ")[0] ?? "")))
  const [grade, setGrade] = useState(existing?.grade ?? "")
  const [schoolType, setSchool] = useState<string>(existing?.schoolType ?? "")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim() || !grade || !schoolType) return setError("Fill in the name, class and school type.")
    setBusy(true)
    setError(null)
    try {
      const body = { name: name.trim(), grade, schoolType }
      const saved = existing ? await api.updateLearner(existing.id, body) : await api.createLearner(body)
      await refresh()
      // Next: pick subjects when there are none yet, otherwise go back.
      const needsSubjects = (existing?.enrollments.length ?? 0) === 0 || existing?.grade !== grade
      nav(needsSubjects ? `/app/learner/${saved.id}/subjects${first ? "?first=1" : ""}` : isParent ? "/app" : `/app/learner/${saved.id}`, { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.")
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-lg">
      <Heading sub={isParent ? "This helps Tutoria match the right lessons." : "This helps Tutoria match the right lessons for you."}>
        {existing && !first ? `${existing.name}'s details` : isParent ? "Tell us about your child" : "Tell us about you"}
      </Heading>
      <Card>
        <form onSubmit={submit} className="grid gap-4">
          {existing ? (
            <div className="flex items-center gap-3">
              <Avatar learner={existing} size={64} />
              <PhotoButton learner={existing} onDone={refresh} />
            </div>
          ) : null}
          <Field label={isParent ? "Child's name" : "Your name"}>
            <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ama" required />
          </Field>
          <Field label="Class">
            <Select value={grade} onChange={(e) => setGrade(e.target.value)} required>
              <option value="">Choose a class</option>
              {GRADES.map((g) => (
                <option key={g} value={g}>
                  {gradeLabel(g)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="School type">
            <Select value={schoolType} onChange={(e) => setSchool(e.target.value)} required>
              <option value="">Choose a school type</option>
              <option value="PUBLIC">Public school</option>
              <option value="PRIVATE">Private school</option>
            </Select>
          </Field>
          {error ? <ErrorNote message={error} /> : null}
          <div className="flex gap-3">
            <Button type="submit" busy={busy}>
              {existing ? "Save" : "Next"}
            </Button>
            {!first ? (
              <Link to={isParent ? "/app" : existing ? `/app/learner/${existing.id}` : "/app"}>
                <Button type="button" variant="ghost">
                  Cancel
                </Button>
              </Link>
            ) : null}
          </div>
        </form>
      </Card>
    </div>
  )
}

function PhotoButton({ learner, onDone }: { learner: Learner; onDone: () => Promise<unknown> }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <div>
      <label className="cursor-pointer rounded-full bg-[#e2f1fe] px-4 py-2 text-sm font-extrabold text-[#0245b0] hover:bg-[#d3e9fd]">
        {busy ? "Uploading…" : learner.photoMime ? "Change picture" : "Add a picture"}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            if (!file) return
            setBusy(true)
            setError(null)
            try {
              await api.uploadPhoto(learner.id, file)
              await onDone()
              window.location.reload() // the avatar cache is keyed by the picture's version
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not upload.")
              setBusy(false)
            }
          }}
        />
      </label>
      {error ? <p className="mt-1 text-xs font-bold text-[#b3343a]">{error}</p> : null}
    </div>
  )
}

/** Pick the subjects a learner studies. */
export function SubjectsPage() {
  const { me, refresh } = useAuth()
  const { id } = useParams()
  const [params] = useSearchParams()
  const nav = useNavigate()
  const learner = me?.students.find((s) => s.id === id)
  const subjects = useLoad(() => api.subjects(learner?.grade ?? "B4"), [learner?.grade])
  const [picked, setPicked] = useState<Set<string> | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!learner) return <ErrorNote message="Learner not found." />
  const chosen = picked ?? new Set(learner.enrollments.map((e) => e.subject.id))

  async function save() {
    setBusy(true)
    setError(null)
    try {
      await api.setSubjects(learner!.id, [...chosen])
      await refresh()
      nav(me?.role === "PARENT" && params.get("first") !== "1" ? "/app" : `/app/learner/${learner!.id}`, { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.")
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-lg">
      <Heading sub={`${gradeLabel(learner.grade)}. Pick the subjects ${learner.name} studies.`}>Choose subjects</Heading>
      <Loader state={subjects}>
        {(list) => (
          <Card className="grid gap-2.5">
            {list.map((s) => {
              const on = chosen.has(s.id)
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    const next = new Set(chosen)
                    if (on) next.delete(s.id)
                    else next.add(s.id)
                    setPicked(next)
                  }}
                  className={`flex items-center justify-between rounded-2xl border-2 px-4 py-3 text-left font-extrabold ${on ? "border-[#0561e6] bg-[#e2f1fe] text-[#0245b0]" : "border-[#dce8f8] text-[#08185b]"}`}
                >
                  {s.name}
                  <span className={`flex size-6 items-center justify-center rounded-full text-xs ${on ? "bg-[#0561e6] text-white" : "bg-[#eef3fb] text-transparent"}`}>✓</span>
                </button>
              )
            })}
            {error ? <ErrorNote message={error} /> : null}
            <Button onClick={save} busy={busy} disabled={chosen.size === 0} className="mt-2">
              Save subjects
            </Button>
          </Card>
        )}
      </Loader>
    </div>
  )
}
