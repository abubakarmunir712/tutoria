import { Navigate, Route, Routes, useParams } from "react-router-dom"

import { useAuth } from "../auth"
import { ErrorNote } from "../ui"
import { ChatPage, AskPage } from "./Chat"
import { LearnerHome } from "./LearnerHome"
import { LearnPage, SubjectPage } from "./Learn"
import { ChallengePage } from "./Challenge"
import { AssignmentPage, QuizPage } from "./Quiz"
import { LearnerProgress } from "./LearnerProgress"

/** Everything a learner does: home, lessons, the tutor, practice and progress. A parent opens it for a child. */
export function LearnerRoutes() {
  const { id } = useParams()
  const { me } = useAuth()
  const learner = me?.students.find((s) => s.id === id)
  if (!learner) return <ErrorNote message="We could not find that learner." />
  if (!learner.grade) return <Navigate to={`/app/learner/${learner.id}/edit?first=1`} replace />
  return (
    <Routes>
      <Route index element={<LearnerHome learner={learner} />} />
      <Route path="learn" element={<LearnPage learner={learner} />} />
      <Route path="learn/:subject" element={<SubjectPage learner={learner} />} />
      <Route path="ask" element={<AskPage learner={learner} />} />
      <Route path="ask/:subject" element={<ChatPage learner={learner} />} />
      <Route path="challenge/:subject" element={<ChallengePage learner={learner} />} />
      <Route path="quiz/:unitId" element={<QuizPage learner={learner} />} />
      <Route path="assignment/:unitId" element={<AssignmentPage learner={learner} />} />
      <Route path="progress" element={<LearnerProgress learner={learner} />} />
      <Route path="*" element={<Navigate to={`/app/learner/${learner.id}`} replace />} />
    </Routes>
  )
}
