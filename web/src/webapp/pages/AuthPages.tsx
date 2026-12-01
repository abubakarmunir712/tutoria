import { useState, type FormEvent, type ReactNode } from "react"
import { Link, useNavigate } from "react-router-dom"

import { ApiError } from "../api"
import { useAuth } from "../auth"
import { Button, ErrorNote, Field, TextInput } from "../ui"

function Frame({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  return (
    <div className="flex min-h-svh items-center justify-center bg-gradient-to-b from-[#0561e6] to-[#0245b0] p-4">
      <div className="w-full max-w-md rounded-[2rem] bg-white p-7 shadow-2xl">
        <Link to="/" className="mb-5 flex items-center gap-2.5">
          <img src="/img/logo_mark.png" alt="" className="size-10 rounded-xl" />
          <span className="text-2xl font-black tracking-tight text-[#08185b]">Tutoria</span>
        </Link>
        <h1 className="text-2xl font-black text-[#08185b]">{title}</h1>
        <p className="mb-5 mt-1 text-sm font-semibold text-[#61759f]">{sub}</p>
        {children}
      </div>
    </div>
  )
}

export function LoginPage() {
  const { login } = useAuth()
  const nav = useNavigate()
  const [identifier, setId] = useState("")
  const [password, setPw] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await login(identifier.trim(), password)
      nav("/app", { replace: true })
    } catch (err) {
      setError(err instanceof ApiError && err.status === 401 ? "That email, phone number or password is not right." : err instanceof Error ? err.message : "Could not sign in.")
      setBusy(false)
    }
  }

  return (
    <Frame title="Welcome back!" sub="Sign in to keep learning.">
      <form onSubmit={submit} className="grid gap-4">
        <Field label="Email or phone number">
          <TextInput value={identifier} onChange={(e) => setId(e.target.value)} autoComplete="username" required />
        </Field>
        <Field label="Password">
          <TextInput type="password" value={password} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" required />
        </Field>
        {error ? <ErrorNote message={error} /> : null}
        <Button type="submit" busy={busy}>
          Sign in
        </Button>
      </form>
      <p className="mt-5 text-center text-sm font-bold text-[#61759f]">
        New to Tutoria?{" "}
        <Link to="/app/signup" className="text-[#0561e6] underline">
          Create an account
        </Link>
      </p>
    </Frame>
  )
}

export function SignupPage() {
  const { signup } = useAuth()
  const nav = useNavigate()
  const [role, setRole] = useState<"PARENT" | "STUDENT">("PARENT")
  const [f, setF] = useState({ fullName: "", email: "", phone: "", password: "" })
  const [agree, setAgree] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (f.password.length < 8) return setError("Your password needs at least 8 characters.")
    if (!agree) return setError("Please accept the Privacy Policy and Terms to continue.")
    setBusy(true)
    setError(null)
    try {
      await signup({ ...f, fullName: f.fullName.trim(), email: f.email.trim(), phone: f.phone.trim(), role })
      nav("/app", { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the account.")
      setBusy(false)
    }
  }

  return (
    <Frame title="Create your account" sub="It takes a minute.">
      <div className="mb-4 grid grid-cols-2 gap-2 rounded-2xl bg-[#e2f1fe] p-1.5">
        {(["PARENT", "STUDENT"] as const).map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setRole(r)}
            className={`rounded-xl py-2.5 text-sm font-extrabold ${role === r ? "bg-white text-[#0561e6] shadow" : "text-[#61759f]"}`}
          >
            {r === "PARENT" ? "I'm a parent" : "I'm a student"}
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="grid gap-4">
        <Field label="Full name">
          <TextInput value={f.fullName} onChange={set("fullName")} autoComplete="name" required minLength={2} />
        </Field>
        <Field label="Email">
          <TextInput type="email" value={f.email} onChange={set("email")} autoComplete="email" required />
        </Field>
        <Field label="Phone number" hint="For example 024 123 4567">
          <TextInput type="tel" value={f.phone} onChange={set("phone")} autoComplete="tel" required />
        </Field>
        <Field label="Password" hint="At least 8 characters">
          <TextInput type="password" value={f.password} onChange={set("password")} autoComplete="new-password" required />
        </Field>
        <label className="flex items-start gap-2.5 text-sm font-semibold text-[#2b3a67]">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 size-4 accent-[#0561e6]" />
          <span>
            I agree to the{" "}
            <Link to="/privacy" target="_blank" className="font-bold text-[#0561e6] underline">
              Privacy Policy
            </Link>{" "}
            and{" "}
            <Link to="/terms" target="_blank" className="font-bold text-[#0561e6] underline">
              Terms
            </Link>
            . {role === "PARENT" ? "I am the parent or guardian of any child I add." : "If I am under 18, a parent knows I am using Tutoria."}
          </span>
        </label>
        {error ? <ErrorNote message={error} /> : null}
        <Button type="submit" busy={busy}>
          Create account
        </Button>
      </form>
      <p className="mt-5 text-center text-sm font-bold text-[#61759f]">
        Already have an account?{" "}
        <Link to="/app/login" className="text-[#0561e6] underline">
          Sign in
        </Link>
      </p>
    </Frame>
  )
}
