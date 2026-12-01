import { useCallback, useEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react"

import { api, type Learner } from "./api"

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ")

// ---- buttons and forms

const BUTTON = {
  primary: "bg-[#0561e6] text-white shadow-[0_4px_0_#0245b0] hover:brightness-105 active:translate-y-px",
  yellow: "bg-[#fee517] text-[#08185b] shadow-[0_4px_0_#d9c000] hover:brightness-105 active:translate-y-px",
  soft: "bg-[#e2f1fe] text-[#0245b0] hover:bg-[#d3e9fd]",
  ghost: "bg-white text-[#08185b] border-2 border-[#dce8f8] hover:border-[#0561e6]",
  danger: "bg-[#e5484d] text-white shadow-[0_4px_0_#b3343a] hover:brightness-105 active:translate-y-px",
}

export function Button({
  variant = "primary",
  className,
  busy,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof BUTTON; busy?: boolean }) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || busy}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-extrabold transition disabled:cursor-not-allowed disabled:opacity-55",
        BUTTON[variant],
        className
      )}
    >
      {busy ? <Spinner small /> : null}
      {children}
    </button>
  )
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="grid gap-1.5 text-sm font-bold text-[#08185b]">
      {label}
      {children}
      {hint ? <span className="text-xs font-semibold text-[#61759f]">{hint}</span> : null}
    </label>
  )
}

const INPUT = "w-full rounded-2xl border-2 border-[#dce8f8] bg-white px-4 py-3 text-[15px] font-semibold text-[#08185b] outline-none placeholder:text-[#9aa8c7] focus:border-[#0561e6]"

export const TextInput = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cx(INPUT, p.className)} />
export const Select = (p: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={cx(INPUT, p.className)} />

// ---- layout bits

export function Card({ className, children, onClick }: { className?: string; children: ReactNode; onClick?: () => void }) {
  const Tag = onClick ? "button" : "div"
  return (
    <Tag
      onClick={onClick}
      className={cx(
        "rounded-3xl border border-[#dce8f8] bg-white p-5 text-left shadow-[0_8px_24px_rgba(2,69,176,0.06)]",
        onClick && "w-full transition hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(2,69,176,0.12)]",
        className
      )}
    >
      {children}
    </Tag>
  )
}

export function Spinner({ small }: { small?: boolean }) {
  return (
    <span
      className={cx("inline-block animate-spin rounded-full border-[#0561e6]/25 border-t-[#0561e6]", small ? "size-4 border-2 !border-t-current" : "size-7 border-[3px]")}
      role="status"
      aria-label="Loading"
    />
  )
}

export const Centered = ({ children }: { children: ReactNode }) => <div className="flex min-h-[40vh] items-center justify-center p-8">{children}</div>

export function ErrorNote({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="rounded-2xl bg-[#fdecec] p-4 text-sm font-bold text-[#b3343a]">
      {message}
      {retry ? (
        <button onClick={retry} className="ml-2 underline">
          Try again
        </button>
      ) : null}
    </div>
  )
}

export const Heading = ({ children, sub }: { children: ReactNode; sub?: ReactNode }) => (
  <div className="mb-5">
    <h1 className="text-2xl font-black tracking-tight text-[#08185b] md:text-3xl">{children}</h1>
    {sub ? <p className="mt-1 text-sm font-semibold text-[#61759f]">{sub}</p> : null}
  </div>
)

export function Bar({ value, max, color = "#0561e6" }: { value: number; max: number; color?: string }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0
  return (
    <div className="h-3 overflow-hidden rounded-full bg-[#e2f1fe]" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: color }} />
    </div>
  )
}

export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose()
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#08185b]/50 p-4 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-label={title} className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="mb-4 text-xl font-black text-[#08185b]">{title}</h2>
        {children}
      </div>
    </div>
  )
}

// ---- learner avatar: the photo needs the sign-in header, so it is fetched as a blob

const photoCache = new Map<string, string | null>()

export function Avatar({ learner, size = 48 }: { learner: Pick<Learner, "id" | "name" | "photoMime" | "photoUpdatedAt">; size?: number }) {
  const key = `${learner.id}:${learner.photoUpdatedAt ?? ""}`
  const [url, setUrl] = useState<string | null>(photoCache.get(key) ?? null)
  useEffect(() => {
    if (!learner.photoMime || photoCache.has(key)) return
    let live = true
    api
      .photo(learner.id)
      .then((b) => {
        const u = b ? URL.createObjectURL(b) : null
        photoCache.set(key, u)
        if (live) setUrl(u)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [learner.id, learner.photoMime, key])
  const colors = ["#ffe5ef:#d12a5c", "#dcebff:#0561e6", "#d4f7ee:#0b8a63", "#ffead7:#c4590a", "#efe1ff:#7036c2"]
  const [bg, fg] = colors[[...learner.id].reduce((a, c) => a + c.charCodeAt(0), 0) % colors.length].split(":")
  return url ? (
    <img src={url} alt="" className="rounded-full object-cover" style={{ width: size, height: size }} />
  ) : (
    <span className="flex items-center justify-center rounded-full font-black" style={{ width: size, height: size, background: bg, color: fg, fontSize: size * 0.4 }}>
      {learner.name.trim().charAt(0).toUpperCase()}
    </span>
  )
}

// ---- data loading

export function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true })
  const [tick, setTick] = useState(0)
  const latest = useRef(fn)
  useEffect(() => {
    latest.current = fn
  })
  useEffect(() => {
    let live = true
    latest.current().then(
      (data) => live && setState({ data, error: null, loading: false }),
      (e: unknown) => live && setState((s) => ({ ...s, error: e instanceof Error ? e.message : "Something went wrong.", loading: false }))
    )
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick])
  const reload = useCallback(() => {
    setState((s) => ({ ...s, error: null, loading: true }))
    setTick((t) => t + 1)
  }, [])
  const setData = useCallback((data: T | null) => setState((s) => ({ ...s, data })), [])
  return { data: state.data, error: state.error, loading: state.loading, reload, setData }
}

export function Loader<T>({ state, children }: { state: ReturnType<typeof useLoad<T>>; children: (data: T) => ReactNode }) {
  if (state.loading && !state.data) return <Centered><Spinner /></Centered>
  if (state.error && !state.data) return <ErrorNote message={state.error} retry={state.reload} />
  return <>{state.data ? children(state.data) : null}</>
}
