import type { Progress } from "../api"

export const SUBJECT_ICON: Record<string, { icon: string; bg: string }> = {
  Mathematics: { icon: "➗", bg: "#dcebff" },
  "English Language": { icon: "📖", bg: "#ffe5ef" },
  Science: { icon: "🔬", bg: "#d4f7ee" },
  "Our World and Our People": { icon: "🌍", bg: "#d3f3f6" },
  "Social Studies": { icon: "🏛️", bg: "#ffead7" },
  Computing: { icon: "💻", bg: "#efe1ff" },
}
export const subjectArt = (name: string) => SUBJECT_ICON[name] ?? { icon: "📚", bg: "#e2f1fe" }

/** The last seven days of activity as bars. */
export function WeekChart({ week }: { week: Progress["week"] }) {
  const max = Math.max(1, ...week.map((d) => d.count))
  return (
    <div>
      <div className="flex h-24 items-end gap-2" aria-label="Questions asked each day this week">
        {week.map((d) => (
          <div key={d.day} className="flex flex-1 flex-col items-center justify-end gap-1">
            <div
              className="w-full rounded-t-lg bg-[#0561e6]"
              style={{ height: `${d.count ? Math.max(10, (d.count / max) * 100) : 4}%`, opacity: d.count ? 1 : 0.2 }}
              title={`${d.count} question${d.count === 1 ? "" : "s"}`}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-2 text-center text-[11px] font-bold text-[#61759f]">
        {week.map((d) => (
          <div key={d.day} className="flex-1">
            {new Date(d.day + "T12:00:00").toLocaleDateString(undefined, { weekday: "short" })}
          </div>
        ))}
      </div>
    </div>
  )
}

/** A short banner for XP and badges won by an answer. */
export function Award({ progress }: { progress?: { xpGained: number; leveledUp?: boolean; level?: number; newBadges?: { name: string }[] } }) {
  if (!progress || (!progress.xpGained && !progress.newBadges?.length)) return null
  return (
    <div className="mx-auto my-2 w-fit rounded-full bg-[#fff6c9] px-4 py-1.5 text-center text-sm font-extrabold text-[#6b5500]">
      {progress.xpGained ? `+${progress.xpGained} XP` : null}
      {progress.leveledUp ? ` · Level ${progress.level}! 🎉` : null}
      {progress.newBadges?.map((b) => ` · 🏅 ${b.name}`)}
    </div>
  )
}
