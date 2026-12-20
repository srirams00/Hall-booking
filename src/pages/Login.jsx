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
    <div className="mx-auto grid min-h-[calc(100vh-68px)] max-w-5xl items-center gap-6 px-4 py-10 sm:px-6 lg:grid-cols-2">
      {/* Brand Panel */}
      <div className="hidden flex-col justify-between rounded-3xl bg-[#1A5BFA] p-10 text-white shadow-lg lg:flex lg:min-h-[460px]">
        <div className="flex items-center gap-3">
          <img src={logo} alt="SJC" className="size-12 rounded-full bg-white p-0.5 object-contain" />
          <div>
            <p className="font-[var(--font-display)] text-lg font-bold">St. Joseph&apos;s College</p>
            <p className="text-xs text-[#BFDBFE]">Hall Allocation Portal</p>
          </div>
        </div>
        <div>
          <h2 className="text-3xl font-extrabold leading-tight text-white">
            One login for departments, Manager, and Principal.
          </h2>
          <p className="mt-3 text-sm text-white/85">
            Enter your assigned Department ID (such as <code className="font-mono">CS</code> or <code className="font-mono">IT</code>), <code className="font-mono">manager</code>, or <code className="font-mono">principal</code>.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 text-xs text-[#BFDBFE]">
          <ShieldCheck size={16} weight="duotone" />
          Protected by Supabase Auth &amp; Row-Level Security
        </div>
      </div>

      {/* Sign-in Card */}
      <div className="rounded-3xl border border-[#BFDBFE] bg-white p-8 shadow-sm sm:p-10">
        <div className="mb-6">
          <h1 className="text-2xl font-extrabold text-[#0B1F52]">Sign in</h1>
          <p className="mt-1 text-sm text-[#334E88]">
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
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                aria-label={showPw ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#334E88] hover:bg-[#EFF5FF] cursor-pointer"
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
            className="mt-2 w-full"
          >
            <SignIn size={18} weight="bold" />
            {submitting ? 'Signing in...' : 'Sign In'}
          </Button>
        </form>
      </div>
    </div>
  )
}
