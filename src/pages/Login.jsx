import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ArrowLeft, Eye, EyeSlash, LockKey, User } from '@phosphor-icons/react'
import { useAuth } from '../context/AuthContext'
import { Button } from '../components/ui/button'
import { Input, Alert, Spinner } from '../components/ui/primitives'
import collegeBanner from '../assets/sjcbanner.png'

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
    <section className="relative flex flex-1 items-center justify-center px-4 py-12 sm:px-8">
      <Link
        to="/"
        className="absolute left-4 top-5 inline-flex items-center gap-1.5 text-sm font-medium text-[#1A5BFA] transition hover:text-[#1449D1] sm:left-6 sm:top-6"
      >
        <ArrowLeft size={16} weight="bold" />
        Back to Home
      </Link>

      <div className="grid w-full max-w-[610px] items-center gap-5 rounded-[28px] bg-[#087CF4] p-5 shadow-[0_16px_32px_rgba(0,94,190,0.18)] sm:max-w-[720px] sm:grid-cols-2 sm:gap-7 sm:p-9 lg:max-w-[800px] lg:gap-10 lg:p-11">
        <div className="flex items-center justify-center px-3 py-2 sm:px-0">
          <img
            src={collegeBanner}
            alt="St. Joseph's College (Autonomous), Tiruchirappalli"
            width={450}
            height={205}
            decoding="async"
            className="h-auto w-full max-w-[230px] object-contain sm:max-w-[270px] lg:max-w-[300px]"
          />
        </div>

        <div className="flex min-h-[260px] flex-col justify-center rounded-[20px] bg-white px-5 py-7 sm:min-h-[300px] sm:px-7 sm:py-8 lg:min-h-[330px] lg:px-8 lg:py-9">
          <h1 className="mb-5 text-center text-lg font-extrabold text-[#007BFF] sm:mb-6 sm:text-xl lg:text-2xl">Welcome Back</h1>

          <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:gap-4">
            <label className="relative block">
              <span className="sr-only">Department ID or email</span>
              <User
                size={17}
                weight="regular"
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8795AA]"
              />
                <Input
                  type="text"
                  required
                  autoComplete="username"
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  placeholder="Department ID or email"
                  aria-label="Department ID or email"
                  className="h-10 rounded-lg border-[#DFE7F1] bg-[#E9F0FC] pl-10 text-sm sm:h-11 lg:h-12"
                />
            </label>

            <label className="relative block">
              <span className="sr-only">Password</span>
              <LockKey
                size={17}
                weight="regular"
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8795AA]"
              />
                  <Input
                    type={showPw ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    aria-label="Password"
                    className="h-10 rounded-lg border-[#DFE7F1] bg-[#E9F0FC] pl-10 pr-11 text-sm sm:h-11 lg:h-12"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 top-1/2 flex size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-[#8795AA] hover:bg-white/70"
                  >
                    {showPw ? <EyeSlash size={18} /> : <Eye size={18} />}
                  </button>
            </label>

            {error && <Alert tone="error">{error}</Alert>}

            <Button
              type="submit"
              size="lg"
              disabled={submitting || !isSupabaseConfigured}
              className="mt-1 min-h-10 w-full rounded-lg bg-[#1A5BFA] text-sm hover:bg-[#1449D1] sm:min-h-11 lg:min-h-12"
            >
              {submitting ? (
                <>
                  <Spinner />
                  Signing in…
                </>
              ) : (
                'Login'
              )}
            </Button>
          </form>
        </div>
      </div>
    </section>
  )
}
