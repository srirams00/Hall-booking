import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import Navbar from './components/Navbar'
import SetupBanner from './components/SetupBanner'
import ProtectedRoute from './components/ProtectedRoute'
import { Skeleton } from './components/ui/primitives'

const Home = lazy(() => import('./pages/Home'))
const BrowseHalls = lazy(() => import('./pages/BrowseHalls'))
const About = lazy(() => import('./pages/About'))
const Login = lazy(() => import('./pages/Login'))
const DepartmentDashboard = lazy(() => import('./pages/DepartmentDashboard'))
const ManagerDashboard = lazy(() => import('./pages/ManagerDashboard'))
const PrincipalDashboard = lazy(() => import('./pages/PrincipalDashboard'))

function PageFallback() {
  return (
    <div className="fluid-container flex flex-col gap-4 py-10">
      <Skeleton className="h-10 w-64 max-w-full" />
      <Skeleton className="h-32 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  )
}

function AppShell() {
  const { pathname } = useLocation()
  const isLoginPage = pathname === '/login'

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-white">
      <SetupBanner />
      {!isLoginPage && <Navbar />}
      <main className={`w-full min-w-0 flex-1 ${isLoginPage ? 'flex flex-col bg-[#F4F7FB]' : ''}`}>
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/halls" element={<BrowseHalls />} />
            <Route path="/about" element={<About />} />
            <Route path="/login" element={<Login />} />
            <Route
              path="/department"
              element={
                <ProtectedRoute allowedRoles={['department']}>
                  <DepartmentDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/manager"
              element={
                <ProtectedRoute allowedRoles={['manager']}>
                  <ManagerDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/principal"
              element={
                <ProtectedRoute allowedRoles={['principal']}>
                  <PrincipalDashboard />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>
      <footer className="w-full bg-[#1A5BFA] py-6 text-xs text-white/85">
        <div className="fluid-container flex flex-col items-center justify-between gap-2 text-center sm:flex-row sm:text-left">
          <p>© {new Date().getFullYear()} St. Joseph&apos;s College (Autonomous) — Hall Management System</p>
          <a
            href="https://relooptech.in"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block shrink-0 underline decoration-white/60 underline-offset-2 hover:decoration-white"
          >
            Developed by Reloop Technologies
          </a>
        </div>
      </footer>
    </div>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppShell />
      </BrowserRouter>
    </AuthProvider>
  )
}
