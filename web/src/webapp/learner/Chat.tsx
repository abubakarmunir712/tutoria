import { useCallback, useEffect, useRef, useState, type FormEvent } from "react"
import Markdown from "react-markdown"
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom"

import { ApiError, api, type Citation, type ChatResult, type ConversationSummary, type Learner } from "../api"
import { Card, Heading, Loader, Spinner, useLoad, cx } from "../ui"
import { Award, subjectArt } from "./widgets"

// ---- the ask tab: pick a subject, or reopen an earlier chat

export function AskPage({ learner }: { learner: Learner }) {
  const history = useLoad(() => api.conversations(learner.id), [learner.id])
  const base = `/app/learner/${learner.id}`
  const subjects = learner.enrollments.map((e) => e.subject)
  return (
    <div className="mx-auto max-w-3xl">
      <Heading sub="Ask in words, with a photo of your homework, or out loud.">Ask Tutoria</Heading>
      <div className="grid gap-3 sm:grid-cols-2">
        {subjects.map((s) => {
          const art = subjectArt(s.name)
          return (
            <Link key={s.id} to={`${base}/ask/${encodeURIComponent(s.name)}`}>
              <Card className="flex items-center gap-3">
                <span className="flex size-12 items-center justify-center rounded-2xl text-2xl" style={{ background: art.bg }}>
                  {art.icon}
                </span>
                <div>
                  <div className="font-black text-[#08185b]">{s.name} tutor</div>
                  <div className="text-xs font-bold text-[#61759f]">Start a new chat</div>
                </div>
              </Card>
            </Link>
          )
        })}
      </div>
      <h2 className="mb-1 mt-8 text-lg font-black text-[#08185b]">Tutoria Challenge</h2>
      <p className="mb-3 text-sm font-semibold text-[#61759f]">10 multiple-choice questions. Pick a subject and test what you know.</p>
      <div className="flex flex-wrap gap-2">
        {subjects.map((s) => (
          <Link
            key={s.id}
            to={`${base}/challenge/${encodeURIComponent(s.name)}`}
            className="rounded-full bg-[#0561e6] px-4 py-2 text-sm font-extrabold text-white hover:bg-[#0245b0]"
          >
            ⚡ {s.name}
          </Link>
        ))}
      </div>
      <h2 className="mb-3 mt-8 text-lg font-black text-[#08185b]">Earlier chats</h2>
      <Loader state={history}>
        {(list) =>
          list.length === 0 ? (
            <p className="text-sm font-semibold text-[#61759f]">Your chats are saved here, so you can pick a lesson up again.</p>
          ) : (
            <div className="grid gap-2">
              {list.map((c) => (
                <ChatRow key={c.id} chat={c} base={base} learnerId={learner.id} onDeleted={history.reload} />
              ))}
            </div>
          )
        }
      </Loader>
    </div>
  )
}

function ChatRow({ chat, base, learnerId, onDeleted }: { chat: ConversationSummary; base: string; learnerId: string; onDeleted: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-[#dce8f8] bg-white px-4 py-3">
      <Link to={`${base}/ask/${encodeURIComponent(chat.subject)}?c=${chat.id}`} className="min-w-0 flex-1">
        <div className="truncate font-extrabold text-[#08185b]">{chat.title}</div>
        <div className="text-xs font-bold text-[#61759f]">
          {chat.subject} · {chat.messages} messages · {new Date(chat.lastMessageAt).toLocaleDateString()}
        </div>
      </Link>
      <button
        aria-label="Delete this chat"
        className="text-sm font-bold text-[#e5484d] hover:underline"
        onClick={async () => {
          if (!window.confirm("Delete this chat?")) return
          await api.deleteConversation(learnerId, chat.id)
          onDeleted()
        }}
      >
        Delete
      </button>
    </div>
  )
}

// ---- the chat

interface Msg {
  id: string
  role: "user" | "assistant"
  text: string
  image?: string
  citations: Citation[]
  award?: ChatResult["progress"]
}

let counter = 0
const mid = () => `m${++counter}`

/** Phone photos are 8-12 MB; the text is just as readable at 1600 px, and the upload is far faster. */
async function shrink(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file)
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height))
    const canvas = document.createElement("canvas")
    canvas.width = Math.round(bmp.width * scale)
    canvas.height = Math.round(bmp.height * scale)
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.8))
    return blob ?? file
  } catch {
    return file
  }
}

export function ChatPage({ learner }: { learner: Learner }) {
  const { subject = "" } = useParams()
  const [params] = useSearchParams()
  const nav = useNavigate()
  const subjectName = decodeURIComponent(subject)
  const topic = params.get("topic") ?? undefined
  const [conversationId, setConversationId] = useState<string | undefined>(params.get("c") ?? undefined)
  const [messages, setMessages] = useState<Msg[]>([])
  const [text, setText] = useState("")
  const [sending, setSending] = useState(false)
  const [notice, setNotice] = useState<{ text: string; credits?: boolean } | null>(null)
  const [recording, setRecording] = useState(false)
  const [speaking, setSpeaking] = useState<string | null>(null)
  const [loadingSaved, setLoadingSaved] = useState(!!params.get("c"))
  const endRef = useRef<HTMLDivElement>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const audio = useRef<HTMLAudioElement | null>(null)
  const base = `/app/learner/${learner.id}`
  const art = subjectArt(subjectName)

  // Reopen a saved chat.
  useEffect(() => {
    const c = params.get("c")
    if (!c) return
    let live = true
    api.conversation(learner.id, c).then(
      (r) => {
        if (!live) return
        setMessages(
          r.messages.map((m) => ({
            id: m.id,
            role: m.role,
            text: m.role === "user" && m.hasImage && !m.content ? "📷 Sent a homework photo" : m.content,
            citations: m.citations ?? [],
          }))
        )
        setLoadingSaved(false)
      },
      () => {
        if (live) {
          setNotice({ text: "Could not load that chat." })
          setLoadingSaved(false)
        }
      }
    )
    return () => {
      live = false
    }
  }, [learner.id, params])

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" })
  }, [messages, sending])

  useEffect(
    () => () => {
      recorder.current?.stream.getTracks().forEach((t) => t.stop())
      audio.current?.pause()
    },
    []
  )

  const history = useCallback(
    () =>
      messages
        .slice(-10)
        .map((m) => ({ role: m.role, content: m.text }))
        .filter((m) => m.content),
    [messages]
  )

  function fail(e: unknown) {
    if (e instanceof ApiError && e.status === 402) setNotice({ text: "You're out of credits. Top up to keep learning with Tutoria.", credits: true })
    else setNotice({ text: e instanceof Error ? e.message : "Something went wrong. Please try again." })
  }

  function accept(r: ChatResult) {
    setConversationId(r.conversationId ?? conversationId)
    setMessages((m) => [...m, { id: mid(), role: "assistant", text: r.answer, citations: r.citations ?? [], award: r.progress }])
  }

  async function sendText(question: string, via?: string) {
    const q = question.trim()
    if (!q || sending) return
    setNotice(null)
    const past = history()
    setMessages((m) => [...m, { id: mid(), role: "user", text: q, citations: [] }])
    setText("")
    setSending(true)
    try {
      accept(await api.ask({ question: q, grade: learner.grade!, subject: subjectName, history: past, studentId: learner.id, topic, conversationId, via }))
    } catch (e) {
      fail(e)
    }
    setSending(false)
  }

  async function sendPhoto(file: File) {
    if (sending) return
    setNotice(null)
    const past = history()
    setMessages((m) => [...m, { id: mid(), role: "user", text: "", image: URL.createObjectURL(file), citations: [] }])
    setSending(true)
    try {
      accept(await api.askImage(await shrink(file), { grade: learner.grade!, subject: subjectName, studentId: learner.id, topic, conversationId, history: past }))
    } catch (e) {
      fail(e)
    }
    setSending(false)
  }

  async function toggleRecording() {
    if (recording) {
      recorder.current?.stop()
      return
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      return setNotice({ text: "Your browser cannot record sound. Try Chrome, Edge or Safari, or type your question." })
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const chunks: Blob[] = []
      const rec = new MediaRecorder(stream)
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop())
        setRecording(false)
        const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" })
        if (blob.size < 1500) return setNotice({ text: "I did not hear anything. Hold on a little longer while you speak." })
        setSending(true)
        try {
          const heard = await api.transcribe(blob, learner.id)
          setSending(false)
          if (!heard) return setNotice({ text: "I could not make that out. Try again, or type your question." })
          await sendText(heard, "voice")
        } catch (e) {
          setSending(false)
          fail(e)
        }
      }
      recorder.current = rec
      rec.start()
      setNotice(null)
      setRecording(true)
    } catch {
      setNotice({ text: "I can't use the microphone yet. Allow microphone access for this site in your browser, or type your question." })
    }
  }

  async function listen(m: Msg) {
    if (speaking === m.id) {
      audio.current?.pause()
      setSpeaking(null)
      return
    }
    audio.current?.pause()
    setSpeaking(m.id)
    try {
      const blob = await api.speak(m.text, learner.id)
      const el = new Audio(URL.createObjectURL(blob))
      audio.current = el
      el.onended = () => setSpeaking(null)
      await el.play()
    } catch (e) {
      setSpeaking(null)
      fail(e)
    }
  }

  const starters = ["Help me with my homework", "Tutoria Challenge", "Start your exam prep"]

  return (
    <div className="mx-auto flex max-w-3xl flex-col" style={{ minHeight: "calc(100svh - 11rem)" }}>
      <div className="mb-3 flex items-center gap-3">
        <button onClick={() => nav(`${base}/ask`)} className="text-sm font-extrabold text-[#0561e6]">
          ← Back
        </button>
        <span className="flex size-9 items-center justify-center rounded-xl text-lg" style={{ background: art.bg }}>
          {art.icon}
        </span>
        <div>
          <div className="font-black leading-tight text-[#08185b]">{subjectName} Tutor</div>
          <div className="text-xs font-bold text-[#61759f]">{topic ? `${topic} · ` : ""}{learner.name}</div>
        </div>
      </div>

      <div className="flex-1 space-y-3 pb-4">
        {loadingSaved ? <div className="flex justify-center py-10"><Spinner /></div> : null}
        {!loadingSaved && messages.length === 0 ? (
          <div className="py-8 text-center">
            <img src="/img/mascot_hero.png" alt="" className="mx-auto h-28 object-contain" />
            <h2 className="mt-3 text-xl font-black text-[#08185b]">Hi! I'm your {subjectName} tutor</h2>
            <p className="text-sm font-semibold text-[#61759f]">Ask me anything, or send a photo of your homework.</p>
            <div className="mx-auto mt-4 grid max-w-sm gap-2">
              {starters.map((s) => (
                <button
                  key={s}
                  onClick={() =>
                    s === "Tutoria Challenge"
                      ? nav(`${base}/challenge/${encodeURIComponent(subjectName)}${topic ? `?topic=${encodeURIComponent(topic)}` : ""}`)
                      : sendText(topic ? `${s} on ${topic}` : s)
                  } className="rounded-2xl bg-[#e2f1fe] px-4 py-3 text-sm font-extrabold text-[#0245b0] hover:bg-[#d3e9fd]">
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {messages.map((m) => (
          <div key={m.id} className={cx("flex", m.role === "user" ? "justify-end" : "justify-start")}>
            <div className={cx("max-w-[85%] rounded-3xl px-4 py-3", m.role === "user" ? "rounded-br-md bg-[#0561e6] text-white" : "rounded-bl-md bg-[#e2f1fe] text-[#08185b]")}>
              {m.image ? <img src={m.image} alt="Your homework" className="mb-1 w-56 rounded-2xl" /> : null}
              {m.role === "assistant" ? (
                <div className="prose-tutor text-[15px] font-semibold leading-relaxed [&_ol]:ml-5 [&_ol]:list-decimal [&_p]:my-1.5 [&_ul]:ml-5 [&_ul]:list-disc [&_strong]:font-black [&_blockquote]:border-l-4 [&_blockquote]:border-[#0561e6]/40 [&_blockquote]:pl-3 [&_blockquote]:opacity-80">
                  <Markdown>{m.text}</Markdown>
                </div>
              ) : m.text ? (
                <p className="text-[15px] font-bold">{m.text}</p>
              ) : null}
              {m.role === "assistant" ? (
                <>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button onClick={() => listen(m)} className="rounded-full bg-white/70 px-3 py-1 text-xs font-extrabold text-[#0245b0] hover:bg-white">
                      {speaking === m.id ? "⏹ Stop" : "🔊 Listen"}
                    </button>
                    {m.citations.map((c) => (
                      <span key={c.indicator_code} title={`${c.strand} · ${c.substrand}`} className="rounded-full bg-white/70 px-2.5 py-1 text-[11px] font-extrabold text-[#61759f]">
                        ✓ {c.indicator_code}
                      </span>
                    ))}
                  </div>
                  <Award progress={m.award} />
                </>
              ) : null}
            </div>
          </div>
        ))}
        {sending ? (
          <div className="flex justify-start">
            <div className="rounded-3xl rounded-bl-md bg-[#e2f1fe] px-4 py-3 text-sm font-extrabold text-[#61759f]">Tutoria is thinking…</div>
          </div>
        ) : null}
        <div ref={endRef} />
      </div>

      {notice ? (
        <div className="mb-3 rounded-2xl bg-[#fff6c9] p-3 text-sm font-bold text-[#6b5500]">
          {notice.text}
          {notice.credits ? (
            <Link to="/app/credits" className="ml-2 underline">
              Get credits
            </Link>
          ) : null}
        </div>
      ) : null}

      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault()
          void sendText(text)
        }}
        className="sticky bottom-20 flex items-center gap-2 rounded-full border-2 border-[#dce8f8] bg-white p-1.5 shadow-lg md:bottom-4"
      >
        <label className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#e2f1fe] text-lg hover:bg-[#d3e9fd]" title="Send a photo of your homework">
          📷
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ""
              if (f) void sendPhoto(f)
            }}
          />
        </label>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={recording ? "Listening… tap the microphone to finish" : "Type your question…"}
          disabled={recording}
          className="min-w-0 flex-1 bg-transparent px-2 text-[15px] font-semibold text-[#08185b] outline-none placeholder:text-[#9aa8c7]"
        />
        <button type="button" onClick={toggleRecording} disabled={sending} title={recording ? "Stop and send" : "Ask out loud"} className={cx("flex size-10 shrink-0 items-center justify-center rounded-full text-lg", recording ? "animate-pulse bg-[#e5484d] text-white" : "bg-[#fff0d9] hover:bg-[#ffe6bd]")}>
          {recording ? "⏹" : "🎙️"}
        </button>
        <button type="submit" disabled={sending || !text.trim()} className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#0561e6] text-lg text-white disabled:opacity-50" aria-label="Send">
          ➤
        </button>
      </form>
    </div>
  )
}
