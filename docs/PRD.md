# Tutoria (Homework Buddy AI) — Product Requirements Document

**Client:** Joel
**Curriculum:** Ghana NaCCA — Primary 4–6 (B4–B6), JHS 1–3 (B7–B9), SHS 1–3
**Platform:** Native Android & iOS (Flutter)
**Status:** Milestone 1 paid and active

---

## 1. Project Overview

Tutoria is an AI-powered homework tutor app for Ghanaian students, grounded in the official NaCCA curriculum. The AI tutor retrieves curriculum-aligned content (via RAG) before answering, so every response is traceable to an official Strand/Sub-strand/Content Standard/Indicator code — not generic AI output.

**Phase 1 vision (what this whole project actually is):** student app + homework companion + curriculum engine. Voice interaction and gamification were the client's own Phase 2 items — they show up here as later milestones, not core M1/M2 scope.

## 2. Curriculum Scope

| Phase | Grades | NaCCA Code |
|---|---|---|
| Upper Primary | Primary 4–6 | B4–B6 |
| JHS | JHS 1–3 | B7–B9 |
| SHS | SHS 1–3 | (separate SHS labeling) |

**Subjects (5 per phase):**
- Mathematics
- English Language
- Science
- Our World and Our People (Primary) / Social Studies (JHS, SHS)
- Computing / AI / Coding

**Curriculum hierarchy to model:**
Grade → Subject → Strand → Sub-strand → Content Standard → Indicator → Official Indicator Code → Content/Exemplar

**Source of truth:** Official NaCCA PDFs (supersede consultant-provided xlsx/PDF packs, which have placeholder `VERIFY OFFICIAL CODE` markers).

Official curriculum landing pages:
- Primary 4–6: https://nacca.gov.gh/learning-areas-subjects/new-standards-based-curriculum-2019/
- JHS 1–3: https://nacca.gov.gh/common-core-programme-ccp/
- SHS 1–3: https://nacca.gov.gh/secondary-education-curriculum/

Direct PDFs confirmed so far (Upper Primary B4–B6):
- Math: https://nacca.gov.gh/wp-content/uploads/2019/04/MATHS-UPPER-PRIMARY-B4-B6.pdf
- Science: https://nacca.gov.gh/wp-content/uploads/2019/04/SCIENCE-UPPER-PRIMARY-B4-B6.pdf
- English: https://nacca.gov.gh/wp-content/uploads/2019/04/ENGLISH-UPPER-PRIMARY-B4-B6.pdf
- Computing: https://nacca.gov.gh/wp-content/uploads/2019/04/COMPUTING-B4-B6.pdf
- (JHS/SHS equivalents + remaining subjects: locate as needed per milestone)

**Existing content assets (consultant-provided, need code verification):**
- `Tutoria_PRODUCTION_KNOWLEDGE_BASE` (xlsx) — 9 linked sheets: Curriculum Map, Lesson Content, AI Dialogue (3,150 rows), Assessment Bank (2,250 rows), Diagnostic/Remediation (1,350 rows), Assignments, Progression Map, Sources, QA Checklist. 450 sessions total (9 grades × 5 subjects × 10 topics).
- `Tutoria_Client_Delivery_FINAL_TOPIC_REVISED` (420-page PDF) — expanded prose version of the same 450 units, grade-specificity checked, indicator codes still placeholders pending official verification.
- **Known caveat:** earlier draft had templated per-grade content (same explanation scaled by number); revised version claims to fix this. Neither has verified official indicator codes yet — that's a standing gate before anything is "exam-safe."

## 3. Core Functional Requirements (priority order, excluding gamification)

1. **Student Profile & Auth** — account, grade-level selection, subject enrollment
2. **AI Tutor Chat** — curriculum-grounded Q&A, text + voice (English only), RAG retrieval before every response
3. **Homework Upload + OCR** — photo/upload → OCR extract → curriculum-matched AI response
4. **Curriculum-Aligned Lesson Delivery** — structured per-topic walkthrough: content → worked example → guided practice → independent practice
5. **Quizzes/Assessments** — topic-linked items, scored, tied to indicator codes
6. **Assignments** — homework-style tasks distinct from quizzes
7. **Diagnostics + Remediation** — gap detection, reteach + corrected example + new practice
8. **Progress/Progression Tracking** — prior → current → next topic sequencing, mastery status
9. *(Secondary)* Gamification — XP, streaks, badges, leaderboards
10. *(Secondary)* Admin & Telemetry Dashboard — engagement, API cost per session, usage patterns, rate-limiting

## 4. Non-Functional Requirements

- **Voice:** English only at launch (curriculum is English-based)
- **Deployment:** Native Android + iOS via Flutter (client decision — PWA was recommended, deferred by client, may revisit post-launch)
- **Devices:** ~80% Android, ~20% iPhone; ~80% tablets/phones — build mobile-first, not desktop-first
- **Payment:** Mobile Money via Telco API — client-side integration, separate track, docs pending from Joel
- **Store setup:** Apple Developer account started early (longest approval lead time); Android can distribute via APK pre-launch without Play Store; Joel handles his-side actions with developer guidance
- **Cost control:** API cost per session must be tracked and rate-limited (see M4 bonus dashboard) to guard against unexpected spend

---

## 5. Milestone Roadmap (Full Project)

This is the client-facing, weeks-based breakdown (see [`PROJECT_BRIEF.md`](PROJECT_BRIEF.md) — this is the authoritative milestone structure; it supersedes an earlier draft numbering that shipped with this PRD). Sub-tasks below are the engineering-level detail behind each milestone line.

### MILESTONE 1 — Foundation, Design Direction, and Authentication — Weeks 1–2
**Goal:** Production Flutter environment stood up, app flow/design direction locked, real student auth + profile data layer working, dashboard scaffold + navigation in place, and the first curriculum slice ingested and ready for the AI pipeline to consume in M2.

**Curriculum test slice:** Primary 4–6 Mathematics *(update if changed)*

- [ ] **1. Flutter environment** — production setup for native Android + iOS targets (`app/` already scaffolded — confirm build config, signing, flavors as needed)
- [ ] **2. Design direction & app flow** — screen flows, navigation structure, brand application (Tutoria palette, logo already received)
- [ ] **3. Authentication**
  - [ ] Student signup/login (email or phone-based, per Mobile Money market norms)
  - [ ] Session/token management
- [ ] **4. Student profile data layer**
  - [ ] Grade-level selection
  - [ ] Subject enrollment (multi-subject support)
  - [ ] Profile persistence in DB
- [ ] **5. Dashboard scaffold + navigation structure** (student-facing shell, not the full dashboard — that's M3)
- [ ] **6. Curriculum ingestion — one grade/subject slice, ready for the AI pipeline**
  - [ ] Download official NaCCA PDF — MATHS-UPPER-PRIMARY-B4-B6.pdf (link above)
  - [ ] Extract text with layout awareness (pdfplumber)
  - [ ] Regex out indicator codes (pattern: `B\d{1,2}(\.\d+){2,4}`)
  - [ ] Parse hierarchy sequentially (Strand → Sub-strand → Content Standard → Indicator)
  - [ ] Output structured JSON records (grade, strand, substrand, content_standard, indicator_code, indicator_text, exemplar)
  - [ ] Cross-check against consultant content (xlsx / 420-page PDF), replace `VERIFY OFFICIAL CODE` placeholders with verified codes (this slice only)
  - [ ] Embed indicator_text + exemplar and load into **Qdrant** (vector DB decision — see brief), with grade/subject/strand/code as metadata filters
  - [ ] Sanity-check retrieval in a script/terminal (student question → filtered retrieval → context) — this is *readiness*, not the production RAG chat integration, which happens in M2

**Explicitly OUT of scope for M1:** full 9-grade/5-subject ingestion, RAG tutor chat wired into the app, OCR, voice, gamification, admin dashboard.

---

### MILESTONE 2 — AI Core, Curriculum RAG, and Voice Pipeline — Weeks 3–5
**Goal:** Wire the AI tutor to the curriculum in Qdrant, add homework OCR, ship real-time voice, and pick the production AI config.

- [ ] **1. AI tutor ↔ curriculum RAG (Socratic approach)**
  - [ ] Student question → filtered retrieval (grade/subject) → context-injected AI response, integrated into the app (not just terminal)
  - [ ] Production-grade retrieval (reranking, multi-turn context, conversation memory)
  - [ ] Grounding checks / citation of indicator code in responses
- [ ] **2. Homework OCR**
  - [ ] Image upload → OCR extract → cross-referenced against curriculum → same RAG path as chat
- [ ] **3. Voice pipeline**
  - [ ] STT (speech-to-text) for student input, English only
  - [ ] TTS (text-to-speech) for AI responses, English only
  - [ ] Latency/cost testing for voice round-trip
- [ ] **4. Model & cost review** — compare model/provider options for the production AI config, factoring in per-session cost

**Dependency:** needs Joel's confirmed priority subjects beyond the M1 test slice if ingestion is to expand here; generalizing the M1 ingestion script into a repeatable pipeline for those subjects belongs in this milestone.

---

### MILESTONE 3 — Gamification and Dashboard — Weeks 6–7
**Goal:** Add the engagement layer and complete the student + admin dashboards.

- [x] **1. Gamification**
  - [x] XP system tied to quiz/assignment completion, with backend persistence
  - [x] Streaks
  - [x] Rewards screen
  - [x] Badges (13) and a weekly class leaderboard (first name + initial, opt-out) — built; **still to confirm with Joel** that leaderboards are in scope, see Open Items
  - [x] Tutor chat history saved on the server so a learner can reopen a conversation and carry on
  - [x] Resume a half-done quiz from Home
- [x] **2. Complete student dashboard** — builds on the M1 scaffold: "continue where you left off," subject/grade navigation, progress view
- [x] **3. Admin & telemetry dashboard** (`admin/` already scaffolded)
  - [x] Real-time visibility into student engagement
  - [x] API cost per session tracking
  - [x] Usage pattern analytics
  - [x] Rate-limiting controls to guard against API cost spikes (questions per learner, AI-marked answers per learner, daily spend cap)
  - [x] Cost alerts on the Overview tab (near the cap, cap reached, spend spike, failing AI calls)
  - [x] Quiz figures on Overview and a per-learner detail panel (mastery, recent quizzes, assignments, badges)

---

### MILESTONE 4 — Native Packaging, Cross-Platform QA, and Launch — Week 8
**Goal:** Package, test, and ship.

- [ ] **1. Native packaging** — Android + iOS release builds
- [ ] **2. Native push notifications + store assets**
- [ ] **3. Payment integration** — Mobile Money (Telco API), client-side, test transactions end-to-end
- [ ] **4. Store submission** — Apple App Store (account started early) + Google Play Store
- [ ] **5. Cross-platform QA** — end-to-end testing across both platforms, load/cost testing under real usage
- [ ] **6. Launch & handover**

---

### Quizzes, Assignments, Diagnostics + Remediation, and Progression Tracking — built in M3

Section 3, items 5–8 aren't named in the client's weeks-based plan. They were built as part of **Milestone 3** (XP is meant to be tied to quiz/assignment completion, and the dashboards need progression data). **Still to be confirmed with Joel** that this is the milestone he expects. Design and rules: [`QUIZ_PLAN.md`](QUIZ_PLAN.md); content comes from the consultant's knowledge base (`docs/sources/production-knowledge-base.xlsx`, sheets 4–7).

- [x] Quizzes (5 questions per unit, easy → transfer) with AI marking, one retry with a nudge, and answer reveal
- [x] Diagnostics ("quick check", 3 questions) with remediation guidance
- [x] Assignments (task, success criteria, reflection) marked against the criteria
- [x] Progression tracking: per-unit mastery (Not started → Emerging → Developing → Secure → Mastered, Needs revision)
- [x] XP for quizzes/assignments (replays pay only improvement), new badges, admin "Learning" page

---

## 6. Open Items / Blockers (Track Across All Milestones)

- [ ] Payments: theTeller (card + mobile money) is the chosen gateway and is built; waiting for theTeller test keys to try a real payment, then live keys. Joel's own Mobile Money API docs are no longer needed for this
- [ ] Apple Developer account setup (Joel-side action, developer to guide) — start early, blocks M4 store submission
- [ ] Curriculum accuracy/SME sign-off pass (separate from code verification) — needed before any "exam-safe" claim, ongoing across M1–M3 as more subjects are ingested
- [ ] Confirm which 1–2 subjects Joel wants prioritized for full build beyond the M1 test slice — blocks start of M2 full ingestion
- [ ] Confirm whether SHS curriculum PDFs follow the same direct-link pattern as B4–B6/B7–B9 (not yet verified)
- [ ] Confirm the credits model with Joel: credits are charged per request at cost (USD cost x credits per USD, default 100) with no margin added, new accounts start with 0 credits and credits are charged by default, and packs/prices/cedi rate are placeholders. Needs theTeller test keys to try a payment end to end
- [ ] Confirm leaderboards are wanted (built in M3 as a weekly class board with first name + initial and an opt-out; remove or keep per Joel)
- [ ] Confirm with Joel that Quizzes/Assessments, Assignments, Diagnostics + Remediation and Progression Tracking (Section 3, items 5–8) belong in Milestone 3 (built there; not named in the weeks-based roadmap)

---

## 7. Change Log

*Log milestone completions, scope changes, and client decisions here as they happen.*

- [Date] — Milestone 1 test slice confirmed: Primary 4–6 Mathematics
- 2026-10-07 — App redesigned to the approved screen designs (see [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md)). Decision: parent accounts are in scope — a parent signs up, adds children (class, school type, subjects) and each child has their own tutor; a student can also sign up alone. Subscription plans, progress/badges/streaks, the parent dashboard's stats and notifications stay with Milestones 3 and 4 (the features behind them don't exist yet).
- 2026-10-07 — Curriculum indexed for all 15 subject/phase sources (1,902 indicators); homework-photo flow (camera, confidence check, confirm-before-tutoring) and every-turn grounding in place; topic list per subject served from the indexed curriculum.
- 2026-10-16 — Voice added (speech-to-text and text-to-speech via Gemini, behind a swappable provider interface): ask by microphone, hear any tutor reply. App redesigned again to the new designs from the client (splash, welcome, learner dashboard): five tabs (Home, Learn, Ask, Progress, Profile). "Continue learning", the questions-asked count and the learning streak are real but local to the phone until progress is tracked on the server in Milestone 3; no placeholder numbers are shown.
- 2026-11-02 — Practice added: quizzes, quick checks (diagnostics), assignments and per-unit mastery, from the consultant's knowledge base (450 units, 2,250 questions; see [QUIZ_PLAN.md](QUIZ_PLAN.md)). Marked by the AI service (`POST /grade`) with an exact-match shortcut and an offline keyword fallback. Quiz XP pays on first finish and on improvement only. Data caveat: the pack's content is templated (329 distinct questions of 2,250) and some reference answers are guidance rather than answers, so marking leans on the AI; an SME pass is still needed. The server loads the bank on first start (`npm run quiz:seed` to reload); rebuild the JSON with `python3 scripts/build_quiz_bank.py`.
- 2026-11-02 — Milestone 3 gaps closed: tutor conversations are now saved on the server (list, reopen, carry on, delete; photos are noted but not stored), a half-done quiz can be resumed from Home, a weekly class leaderboard, a per-learner AI-marking limit, cost alerts, quiz figures on the admin Overview and a learner detail panel. Open: confirm leaderboards with Joel.
- 2026-11-27 — Credits and payments: every AI request now records the tokens the provider reported (input, output, cached; speech-to-text and text-to-speech included, estimated where the provider reports none), priced from an admin-editable per-model table (USD per million tokens, with a cached-input price) and converted to credits at a configurable rate (default 100 credits = $1). Each account has a credit balance and ledger; with "Charge credits" on, requests are deducted and refused at zero (quizzes fall back to offline marking). Credit packs are bought through theTeller Standard Checkout (card or mobile money on their hosted page, charged in GHS at an admin-set rate); credits are added only after the server confirms the payment with theTeller's status API. App: Credits screen (balance, packs, activity, token usage). Admin: Credits and billing page. Also: public website with privacy policy and terms at `/`, admin moved to `/admin`. Not yet done: a payment tried with real theTeller keys; a refund flow; receipts by email.
- 2026-11-28 — Redeem codes: an admin imports codes with their credits in bulk (paste or upload `CODE,credits[,uses]` lines, with an optional batch name and expiry) or has the system make new ones and download them as a CSV; the Credits and billing page lists them with use counts and lets a code be switched off, or deleted if unused. A learner enters a code on the Credits screen ("Have a code?") and gets its credits once per account; a code can allow several accounts, expires if set, and a burst of wrong codes locks that account out for a few minutes. Ledger entries read "Code ABCD-1234".
- 2026-11-30 — Play Store preparation: model prices for Gemini set from Google's published rates (3.5 Flash-Lite, 3.8 Flash-Lite TTS; the TTS price doubles on 1 Jan 2027); release signing and app id `com.trytutoria.app`; account deletion (in the app and at `/delete-account/`; payments are kept unlinked); consent to the Privacy Policy and Terms recorded at signup; the class leaderboard is opt-in. Open: how credits are sold on Google Play (see [PLAY_STORE.md](PLAY_STORE.md)).
- 2026-12-01 — Website restructured: one React app in `web/` serves the landing page, legal pages, admin dashboard (`/admin`) and a new web app for parents and learners (`/app`, same account and API as the phone app: tutor chat with photo and voice, lessons, quizzes and assignments, progress, credits and redeem codes, profile and account deletion). The Flutter app stays Android and iOS only. Deploy builds `web/` and serves it from `trytutoria.com`; `api.trytutoria.com` is the API only. Not yet tested in a browser: microphone and photo upload, buying credits through theTeller.
- 2026-12-01 — Gemini removed everywhere: OpenAI alone runs the tutor, speech to text and spoken replies (`LLM_PROVIDER` and the `GEMINI_*` settings are gone; the Gemini prices are deleted from the admin Billing page). The spoken reply is steered to a Ghanaian English accent through the voice instructions (OpenAI has no dedicated Ghanaian voice).
- 2026-12-03 — Tutoria Challenge: the button on the tutor's start screen now opens a real multiple-choice quiz of 10 questions (it used to send one free-text question into the chat). The AI service (`POST /challenge`) writes them from the curriculum extracts for the learner's class and subject (or one topic); the server (`POST /challenge`, `POST /challenge/:id/answer`) keeps the answer key, reveals each right option only after the learner answers, marks it exactly (no AI call), and pays XP (5 + 3 per right answer) through the usual progress and badges. A half-finished challenge is picked up again for 24 hours; simultaneous starts share one request. Billed as its own usage kind (CHALLENGE) at the chat model's price, about US$0.003 a challenge. Flutter app and web app both have the screens.
