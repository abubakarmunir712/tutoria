import { useState, type FormEvent } from "react"
import { Link, useNavigate } from "react-router-dom"

import { api, gradeLabel } from "../api"
import { useAuth } from "../auth"
import { Avatar, Button, Card, ErrorNote, Field, Heading, Modal, TextInput } from "../ui"

export function ProfilePage() {
  const { me, logout, refresh } = useAuth()
  const nav = useNavigate()
  const [deleting, setDeleting] = useState(false)
  const [removing, setRemoving] = useState<string | null>(null)
  if (!me) return null
  const isParent = me.role === "PARENT"

  return (
    <div className="mx-auto max-w-2xl">
      <Heading>Profile</Heading>
      <div className="grid gap-5">
        <Card>
          <div className="text-xl font-black text-[#08185b]">{me.fullName}</div>
          <div className="mt-1 text-sm font-semibold text-[#61759f]">{me.email}</div>
          <div className="text-sm font-semibold text-[#61759f]">{me.phone}</div>
          <span className="mt-2 inline-block rounded-full bg-[#e2f1fe] px-3 py-0.5 text-xs font-extrabold text-[#0245b0]">{isParent ? "Parent account" : "Student account"}</span>
        </Card>

        {isParent ? (
          <Card>
            <h2 className="mb-3 text-lg font-black text-[#08185b]">Your children</h2>
            <ul className="grid gap-3">
              {me.students.map((s) => (
                <li key={s.id} className="flex items-center gap-3">
                  <Avatar learner={s} size={40} />
                  <div className="flex-1">
                    <div className="font-extrabold text-[#08185b]">{s.name}</div>
                    <div className="text-xs font-semibold text-[#61759f]">{gradeLabel(s.grade)}</div>
                  </div>
                  <Link to={`/app/learner/${s.id}/edit`} className="text-sm font-bold text-[#0561e6] underline">
                    Edit
                  </Link>
                  <button onClick={() => setRemoving(s.id)} className="text-sm font-bold text-[#e5484d] underline">
                    Remove
                  </button>
                </li>
              ))}
            </ul>
            <Link to="/app/children/new" className="mt-4 inline-block text-sm font-extrabold text-[#0561e6] underline">
              Add a child
            </Link>
          </Card>
        ) : me.students[0] ? (
          <Card>
            <Link to={`/app/learner/${me.students[0].id}/edit`} className="font-extrabold text-[#0561e6] underline">
              Change my class or picture
            </Link>
            <span className="mx-2 text-[#c8d6ee]">·</span>
            <Link to={`/app/learner/${me.students[0].id}/subjects`} className="font-extrabold text-[#0561e6] underline">
              Change my subjects
            </Link>
          </Card>
        ) : null}

        <Card className="grid gap-3">
          <h2 className="text-lg font-black text-[#08185b]">Your account</h2>
          <div className="flex flex-wrap gap-3">
            <Button variant="ghost" onClick={logout}>
              Sign out
            </Button>
            <Button variant="danger" onClick={() => setDeleting(true)}>
              Delete my account
            </Button>
          </div>
          <p className="text-xs font-semibold text-[#61759f]">
            Read our{" "}
            <Link to="/privacy" className="underline">
              Privacy Policy
            </Link>{" "}
            and{" "}
            <Link to="/terms" className="underline">
              Terms
            </Link>
            .
          </p>
        </Card>
      </div>

      {deleting ? (
        <DeleteAccount
          identifier={me.email}
          onClose={() => setDeleting(false)}
          onDone={() => {
            logout()
            nav("/app/login", { replace: true })
          }}
        />
      ) : null}
      {removing ? (
        <Modal title="Remove this child?" onClose={() => setRemoving(null)}>
          <p className="mb-4 text-sm font-semibold text-[#2b3a67]">Their progress, XP, badges and saved chats are deleted. This cannot be undone.</p>
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={() => setRemoving(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                await api.deleteLearner(removing)
                setRemoving(null)
                await refresh()
              }}
            >
              Remove
            </Button>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}

function DeleteAccount({ identifier, onClose, onDone }: { identifier: string; onClose: () => void; onDone: () => void }) {
  const [password, setPassword] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await api.deleteAccount(identifier, password)
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the account.")
      setBusy(false)
    }
  }
  return (
    <Modal title="Delete your account?" onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4">
        <p className="text-sm font-semibold text-[#2b3a67]">
          This deletes your account and everything in it straight away: children, progress, chats and credits. It cannot be undone. Enter your password to confirm.
        </p>
        <Field label="Password">
          <TextInput type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required autoFocus />
        </Field>
        {error ? <ErrorNote message={error} /> : null}
        <div className="flex justify-end gap-3">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="danger" busy={busy}>
            Delete everything
          </Button>
        </div>
      </form>
    </Modal>
  )
}
