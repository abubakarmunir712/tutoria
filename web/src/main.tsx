import { StrictMode, Suspense, lazy } from "react"
import { createRoot } from "react-dom/client"
import { BrowserRouter, Route, Routes } from "react-router-dom"

import "./index.css"
import { DeleteAccountPage } from "./site/DeleteAccountPage"
import { Landing } from "./site/Landing"
import { LegalPage } from "./site/LegalPage"

// The dashboard and the web app are separate bundles: a visitor to the landing page loads neither.
const AdminApp = lazy(() => import("./AdminApp"))
const WebApp = lazy(() => import("./webapp/WebApp"))

const loading = <div className="flex min-h-svh items-center justify-center text-sm text-muted-foreground">Loading…</div>

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <Suspense fallback={loading}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/privacy" element={<LegalPage page="privacy" />} />
          <Route path="/terms" element={<LegalPage page="terms" />} />
          <Route path="/delete-account" element={<DeleteAccountPage />} />
          <Route path="/admin/*" element={<AdminApp />} />
          <Route path="/app/*" element={<WebApp />} />
          <Route path="*" element={<Landing />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  </StrictMode>
)
