import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AppLayout } from './components/AppLayout'
import { RequireAuth } from './components/RequireAuth'
import { Spinner } from './components/ui'
import { AuthProvider } from './context/AuthContext'
import { NotificationsProvider } from './context/NotificationsContext'
import { isConfigured } from './lib/supabase'
import Landing from './pages/Landing'
import Login from './pages/Login'
import { NotConfigured, NotFound } from './pages/Misc'
import Privacy from './pages/Privacy'

const Register = lazy(() => import('./pages/Register'))
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'))
const ResetPassword = lazy(() => import('./pages/ResetPassword'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const NewCase = lazy(() => import('./pages/NewCase'))
const Join = lazy(() => import('./pages/Join'))
const Invite = lazy(() => import('./pages/Invite'))
const Notifications = lazy(() => import('./pages/Notifications'))
const Profile = lazy(() => import('./pages/Profile'))
const CaseLayout = lazy(() => import('./pages/case/CaseLayout'))
const Overview = lazy(() => import('./pages/case/Overview'))
const Discussion = lazy(() => import('./pages/case/Discussion'))
const Evidence = lazy(() => import('./pages/case/Evidence'))
const FinalStatements = lazy(() => import('./pages/case/FinalStatements'))
const Hearing = lazy(() => import('./pages/case/Hearing'))
const Settlement = lazy(() => import('./pages/case/Settlement'))

export default function App() {
  if (!isConfigured) return <NotConfigured />
  return (
    <BrowserRouter>
      <AuthProvider>
        <NotificationsProvider>
          <Suspense fallback={<Spinner />}>
            <Routes>
              <Route path="/" element={<Landing />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/privacy" element={<Privacy />} />
              <Route element={<RequireAuth />}>
                <Route element={<AppLayout />}>
                  <Route path="/dashboard" element={<Dashboard />} />
                  <Route path="/cases/new" element={<NewCase />} />
                  <Route path="/join" element={<Join />} />
                  <Route path="/invite" element={<Invite />} />
                  <Route path="/invite/:code" element={<Invite />} />
                  <Route path="/notifications" element={<Notifications />} />
                  <Route path="/profile" element={<Profile />} />
                  <Route path="/cases/:caseId" element={<CaseLayout />}>
                    <Route index element={<Overview />} />
                    <Route path="discussion" element={<Discussion />} />
                    <Route path="evidence" element={<Evidence />} />
                    <Route path="final" element={<FinalStatements />} />
                    <Route path="hearing" element={<Hearing />} />
                    <Route path="settlement" element={<Settlement />} />
                  </Route>
                  <Route path="*" element={<NotFound />} />
                </Route>
              </Route>
            </Routes>
          </Suspense>
        </NotificationsProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
