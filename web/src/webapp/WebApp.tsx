import { useEffect } from "react"
import { Navigate, Route, Routes } from "react-router-dom"

import { AuthProvider, useAuth } from "./auth"
import { LearnerRoutes } from "./learner/LearnerRoutes"
import { LoginPage, SignupPage } from "./pages/AuthPages"
import { CreditsPage } from "./pages/Credits"
import { LearnerFormPage, SubjectsPage } from "./pages/LearnerSetup"
import { ParentHome } from "./pages/ParentHome"
import { ParentProgress } from "./pages/ParentProgress"
import { ProfilePage } from "./pages/Profile"
import { Shell } from "./Shell"
import { Button, Centered, Spinner } from "./ui"

export default function WebApp() {
  useEffect(() => {
    document.title = "Tutoria"
  }, [])
  return (
    <AuthProvider>
      <Routes>
        <Route path="login" element={<LoginPage />} />
        <Route path="signup" element={<SignupPage />} />
        <Route path="*" element={<Gate />} />
      </Routes>
    </AuthProvider>
  )
}

/** Everything behind sign-in: decides what to show from who is signed in and how far set up they are. */
function Gate() {
  const { status, me, failed, refresh, logout } = useAuth()
  if (status === "out") return <Navigate to="/app/login" replace />
  if (status === "loading" || !me) {
    return failed ? (
      <Centered>
        <div className="text-center">
          <p className="mb-4 font-bold text-[#08185b]">We could not load your account.</p>
          <div className="flex justify-center gap-3">
            <Button onClick={() => void refresh()}>Try again</Button>
            <Button variant="ghost" onClick={logout}>
              Sign out
            </Button>
          </div>
        </div>
      </Centered>
    ) : (
      <Centered>
        <Spinner />
      </Centered>
    )
  }

  const own = me.students[0]
  // Still setting up: a parent with no children, or a student who has not said their class and subjects.
  const setup =
    me.role === "PARENT"
      ? me.students.length === 0
        ? "/app/children/new?first=1"
        : null
      : own && !own.grade
        ? `/app/learner/${own.id}/edit?first=1`
        : own && own.enrollments.length === 0
          ? `/app/learner/${own.id}/subjects?first=1`
          : null

  return (
    <Routes>
      <Route element={<Shell />}>
        <Route path="children/new" element={<LearnerFormPage />} />
        <Route path="learner/:id/edit" element={<LearnerFormPage />} />
        <Route path="learner/:id/subjects" element={<SubjectsPage />} />
        {setup ? (
          <Route path="*" element={<Navigate to={setup} replace />} />
        ) : (
          <>
            <Route index element={me.role === "PARENT" ? <ParentHome /> : <Navigate to={`/app/learner/${own!.id}`} replace />} />
            <Route path="progress" element={<ParentProgress />} />
            <Route path="credits" element={<CreditsPage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="learner/:id/*" element={<LearnerRoutes />} />
            <Route path="*" element={<Navigate to="/app" replace />} />
          </>
        )}
      </Route>
    </Routes>
  )
}
