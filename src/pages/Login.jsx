import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Eye, EyeSlash, SignIn, ShieldCheck } from '@phosphor-icons/react'
import { useAuth } from '../context/AuthContext'
import { Button } from '../components/ui/button'
import { Input, Alert } from '../components/ui/primitives'
import logo from '../assets/logo.png'

const HOME_BY_ROLE = {
  department: '/department',
  manager: '/manager',
  principal: '/principal',
}

export default function Login() {
  const { signIn, profile, isSupabaseConfigured } = useAuth()
  const navigate = useNavigate()
  const [loginId, setLoginId] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (profile) {
    return <Navigate to={HOME_BY_ROLE[profile.role] || '/'} replace />
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    const result = await signIn(loginId, password)
    setSubmitting(false)

    if (result.error) {
      setError(result.error)
      return
    }
    navigate(HOME_BY_ROLE[result.profile.role] || '/', { replace: true })
  }

  return (
    <div className="fluid-container flex min-h-[calc(100vh-140px)] items-center py-8 sm:py-12 lg:py-14">
      <div className="mx-auto grid w-full max-w-[1680px] items-stretch gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-8 xl:gap-12">
        {/* Brand Panel */}
        <div className="hidden flex-col justify-between rounded-3xl bg-[#1A5BFA] p-8 text-white shadow-lg lg:flex lg:min-h-[480px] xl:p-12 2xl:p-16">
          <div className="flex items-center gap-3">
            <img src={logo} alt="SJC" className="size-12 shrink-0 rounded-full bg-white p-0.5 object-contain xl:size-14" />
            <div>
              <p className="font-[var(--font-display)] text-lg font-bold xl:text-xl">St. Joseph&apos;s College</p>
              <p className="text-xs text-[#BFDBFE] sm:text-sm">Hall Allocation Portal</p>
            </div>
          </div>
          <div className="max-w-[54ch]">
            <h2 className="fluid-section-title font-extrabold leading-tight text-white">
              One login for departments, Manager, and Principal.
            </h2>
            <p className="mt-4 text-sm text-white/85 xl:text-base">
              Enter your assigned Department ID (such as <code className="font-mono">CS</code> or <code className="font-mono">IT</code>), <code className="font-mono">manager</code>, or <code className="font-mono">principal</code>.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 text-xs text-[#BFDBFE] xl:text-sm">
            <ShieldCheck size={16} weight="duotone" className="shrink-0" />
            Protected by Supabase Auth &amp; Row-Level Security
          </div>
        </div>

        {/* Sign-in Card */}
        <div className="flex flex-col justify-center rounded-3xl border border-[#BFDBFE] bg-white p-5 shadow-sm sm:p-8 lg:p-10 xl:p-12">
          <div className="w-full max-w-lg lg:mx-auto">
            <div className="mb-5 flex items-center gap-3 lg:hidden">
              <img src={logo} alt="SJC" className="size-10 shrink-0 rounded-full bg-[#EFF5FF] p-0.5 object-contain" />
              <div className="min-w-0 leading-tight">
                <p className="truncate font-[var(--font-display)] text-sm font-bold text-[#0B1F52]">St. Joseph&apos;s College</p>
                <p className="truncate text-xs text-[#334E88]">Hall Allocation Portal</p>
              </div>
            </div>

            <div className="mb-6">
              <h1 className="text-2xl font-extrabold text-[#0B1F52] sm:text-3xl">Sign in</h1>
              <p className="mt-1.5 text-sm text-[#334E88]">
                Use your Department ID, <code className="font-mono">manager</code>, <code className="font-mono">principal</code>, or full email.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5 text-sm">
                <span className="font-semibold text-[#0B1F52]">Department ID or email</span>
                <Input
                  type="text"
                  required
                  autoComplete="username"
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  placeholder="e.g. CS, manager, principal"
                  className="h-11"
                />
              </label>

              <label className="flex flex-col gap-1.5 text-sm">
                <span className="font-semibold text-[#0B1F52]">Password</span>
                <div className="relative">
                  <Input
                    type={showPw ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="h-11 pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#334E88] hover:bg-[#EFF5FF] cursor-pointer"
                  >
                    {showPw ? <EyeSlash size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </label>

              {error && <Alert tone="error">{error}</Alert>}

              <Button
                type="submit"
                size="lg"
                disabled={submitting || !isSupabaseConfigured}
                className="mt-2 min-h-11 w-full"
              >
                <SignIn size={18} weight="bold" />
                {submitting ? 'Signing in...' : 'Sign In'}
              </Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}
