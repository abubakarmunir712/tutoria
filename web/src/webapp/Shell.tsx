import { NavLink, Outlet, useLocation, useMatch, Link } from "react-router-dom"

import { useAuth } from "./auth"
import { Avatar, cx } from "./ui"

interface Item {
  to: string
  label: string
  icon: string
  end?: boolean
}

/** The frame around every signed-in page: top bar on a computer, tabs along the bottom on a phone. */
export function Shell() {
  const { me, logout } = useAuth()
  const settingUp = new URLSearchParams(useLocation().search).get("first") === "1"
  const inLearner = useMatch("/app/learner/:id/*")
  const learnerId = inLearner?.params.id ?? (me?.role === "STUDENT" ? me.students[0]?.id : undefined)
  const learner = me?.students.find((s) => s.id === learnerId)
  const isParent = me?.role === "PARENT"

  const items: Item[] =
    learnerId && learner
      ? [
          { to: `/app/learner/${learnerId}`, label: "Home", icon: "🏠", end: true },
          { to: `/app/learner/${learnerId}/learn`, label: "Learn", icon: "📚" },
          { to: `/app/learner/${learnerId}/ask`, label: "Ask", icon: "💬" },
          { to: `/app/learner/${learnerId}/progress`, label: "Progress", icon: "📊" },
          ...(isParent ? [] : [{ to: "/app/credits", label: "Credits", icon: "🪙" }, { to: "/app/profile", label: "Profile", icon: "👤" }]),
        ]
      : [
          { to: "/app", label: "Home", icon: "🏠", end: true },
          { to: "/app/progress", label: "Progress", icon: "📊" },
          { to: "/app/credits", label: "Credits", icon: "🪙" },
          { to: "/app/profile", label: "Profile", icon: "👤" },
        ]

  const link = ({ isActive }: { isActive: boolean }) =>
    cx(
      "rounded-full px-4 py-2 text-sm font-extrabold transition",
      isActive ? "bg-[#08185b] text-white" : "text-[#2b3a67] hover:bg-[#e2f1fe]"
    )

  return (
    <div className="min-h-svh bg-[#f3f8ff] pb-20 md:pb-0">
      <header className="sticky top-0 z-20 border-b border-[#dce8f8] bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4">
          <Link to="/app" className="flex items-center gap-2">
            <img src="/img/logo_mark.png" alt="" className="size-9 rounded-xl" />
            <span className="text-xl font-black tracking-tight text-[#08185b]">Tutoria</span>
          </Link>
          {inLearner && isParent && learner ? (
            <Link to="/app" className="ml-1 flex items-center gap-2 rounded-full bg-[#e2f1fe] py-1 pl-1 pr-3 text-sm font-extrabold text-[#0245b0]">
              <Avatar learner={learner} size={28} />
              {learner.name}
              <span className="text-xs font-bold text-[#61759f]">· all children</span>
            </Link>
          ) : null}
          <nav className={cx("ml-auto hidden items-center gap-1", !settingUp && "md:flex")} aria-label="Main">
            {items.map((i) => (
              <NavLink key={i.to} to={i.to} end={i.end} className={link}>
                {i.label}
              </NavLink>
            ))}
            {inLearner && isParent ? (
              <>
                <NavLink to="/app/credits" className={link}>
                  Credits
                </NavLink>
                <NavLink to="/app/profile" className={link}>
                  Profile
                </NavLink>
              </>
            ) : null}
          </nav>
          <button onClick={logout} className="ml-auto text-sm font-bold text-[#61759f] hover:text-[#e5484d] md:ml-2">
            Sign out
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 md:py-8">
        <Outlet />
      </main>
      <nav hidden={settingUp} className="fixed inset-x-0 bottom-0 z-20 grid border-t border-[#dce8f8] bg-white md:hidden" style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }} aria-label="Main">
        {items.map((i) => (
          <NavLink
            key={i.to}
            to={i.to}
            end={i.end}
            className={({ isActive }) => cx("flex flex-col items-center gap-0.5 py-2 text-[11px] font-extrabold", isActive ? "text-[#0561e6]" : "text-[#61759f]")}
          >
            <span className="text-lg">{i.icon}</span>
            {i.label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
