import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react"

import { api, hasSession, setSignedOutHandler, signOut, type Me } from "./api"

interface AuthValue {
  status: "loading" | "out" | "in"
  me: Me | null
  failed: boolean
  login: (identifier: string, password: string) => Promise<void>
  signup: (b: { fullName: string; email: string; phone: string; password: string; role: "PARENT" | "STUDENT" }) => Promise<void>
  logout: () => void
  refresh: () => Promise<Me | null>
}

const Ctx = createContext<AuthValue | null>(null)

export function useAuth() {
  const v = useContext(Ctx)
  if (!v) throw new Error("useAuth outside AuthProvider")
  return v
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthValue["status"]>(hasSession() ? "loading" : "out")
  const [me, setMe] = useState<Me | null>(null)
  const [failed, setFailed] = useState(false)

  const refresh = useCallback(async () => {
    try {
      const m = await api.me()
      setMe(m)
      setFailed(false)
      setStatus("in")
      return m
    } catch {
      setFailed(true)
      return null
    }
  }, [])

  useEffect(() => {
    setSignedOutHandler(() => {
      setMe(null)
      setStatus("out")
    })
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (hasSession()) void refresh()
  }, [refresh])

  const value = useMemo<AuthValue>(
    () => ({
      status,
      me,
      failed,
      async login(identifier, password) {
        api.setSession(await api.login(identifier, password))
        setStatus("loading")
        await refresh()
      },
      async signup(b) {
        api.setSession(await api.signup(b))
        setStatus("loading")
        await refresh()
      },
      logout() {
        signOut()
        setMe(null)
        setStatus("out")
      },
      refresh,
    }),
    [status, me, failed, refresh]
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
