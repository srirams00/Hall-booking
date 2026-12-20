import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import Navbar from './components/Navbar'
import SetupBanner from './components/SetupBanner'
import ProtectedRoute from './components/ProtectedRoute'
import { Skeleton } from './components/ui/primitives'

const Home = lazy(() => import('./pages/Home'))
const BrowseHalls = lazy(() => import('./pages/BrowseHalls'))
const Login = lazy(() => import('./pages/Login'))
const DepartmentDashboard = lazy(() => import('./pages/DepartmentDashboard'))
const ManagerDashboard = lazy(() => import('./pages/ManagerDashboard'))
const PrincipalDashboard = lazy(() => import('./pages/PrincipalDashboard'))

function PageFallback() {
  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-10 sm:px-6">
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-32 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="flex min-h-screen flex-col bg-[#F0F5FF]">
          <SetupBanner />
          <Navbar />
          <main className="flex-1">
            <Suspense fallback={<PageFallback />}>
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/halls" element={<BrowseHalls />} />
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
          <footer className="bg-[#1A5BFA] py-6 text-center text-xs text-white/85">
            © {new Date().getFullYear()} St. Joseph&apos;s College (Autonomous) — Hall Management System
          </footer>
        </div>
      </BrowserRouter>
    </AuthProvider>
  )
}
