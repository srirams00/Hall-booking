import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { SignOut, List, X } from '@phosphor-icons/react'
import { useAuth } from '../context/AuthContext'
import { prefetchRoute } from '../lib/routePrefetch'
import { cn } from '../lib/utils'
import logo from '../assets/logo.png'

const ROLE_DASHBOARD = {
  department: { label: 'My Bookings', path: '/department' },
  manager: { label: 'Manager Console', path: '/manager' },
  principal: { label: 'Principal View', path: '/principal' },
}

export default function Navbar() {
  const { profile, signOut } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const dashboard = profile ? ROLE_DASHBOARD[profile.role] : null

  const links = [
    { label: 'Home', path: '/' },
    { label: 'Browse Venues', path: '/halls' },
    { label: 'About us', path: '/about' },
    ...(dashboard ? [dashboard] : []),
  ]

  const handleLogout = async () => {
    setMenuOpen(false)
    await signOut()
    navigate('/')
  }

  return (
    <header className="sticky top-0 z-30 w-full border-b border-white/15 bg-[#1A5BFA] text-white shadow-sm">
      <div className="fluid-container flex items-center justify-between gap-3 py-2.5 sm:gap-4 sm:py-3">
        <Link to="/" className="flex min-w-0 items-center gap-2.5 sm:gap-3.5" onClick={() => setMenuOpen(false)}>
          <img
            src={logo}
            alt="St. Joseph's College"
            width={143}
            height={179}
            decoding="async"
            className="h-11 w-auto shrink-0 object-contain sm:h-12 lg:h-14"
          />
          <div className="min-w-0 text-left leading-tight sm:text-center">
            <p className="font-[var(--font-display)] text-xs font-extrabold tracking-tight text-white sm:whitespace-nowrap sm:text-base lg:text-lg">
              St. Joseph&apos;s College (Autonomous)
            </p>
            <p className="text-[10px] font-semibold text-white/95 sm:whitespace-nowrap sm:text-xs">
              Tiruchirappalli, Tamil Nadu, India.
            </p>
          </div>
        </Link>

        {/* Desktop nav */}
        <nav className="hidden shrink-0 items-center gap-4 md:flex lg:gap-6 xl:gap-8" aria-label="Primary navigation">
          {links.map((item) => {
            const active = location.pathname === item.path
            return (
              <Link
                key={item.path}
                to={item.path}
                onMouseEnter={() => prefetchRoute(item.path)}
                onFocus={() => prefetchRoute(item.path)}
                className={cn(
                  'relative py-1 text-sm font-semibold whitespace-nowrap transition lg:text-[15px]',
                  active
                    ? 'text-white after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:rounded-full after:bg-white'
                    : 'text-white/90 hover:text-white'
                )}
              >
                {item.label}
              </Link>
            )
          })}

          {profile ? (
            <div className="flex items-center gap-3 border-l border-white/25 pl-4 lg:gap-4 lg:pl-6">
              <div className="hidden text-right leading-tight lg:block">
                <p className="max-w-[180px] truncate text-xs font-semibold text-white">{profile.display_name}</p>
                <p className="text-[11px] capitalize text-[#BFDBFE]">{profile.role}</p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-white/85 px-4 py-1.5 text-sm font-semibold whitespace-nowrap text-white transition hover:bg-white hover:text-[#0062CC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <SignOut size={15} weight="bold" />
                Sign Out
              </button>
            </div>
          ) : (
            <Link
              to="/login"
              className="inline-flex min-h-10 items-center justify-center rounded-lg border border-white/90 px-5 py-1.5 text-sm font-semibold whitespace-nowrap text-white transition hover:bg-white hover:text-[#0062CC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white lg:px-6 lg:text-[15px]"
            >
              Login
            </Link>
          )}
        </nav>

        {/* Mobile menu trigger */}
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          aria-label="Toggle navigation menu"
          aria-expanded={menuOpen}
          aria-controls="mobile-nav-menu"
          className="flex size-11 shrink-0 items-center justify-center rounded-xl text-white transition hover:bg-white/15 md:hidden"
        >
          {menuOpen ? <X size={24} weight="bold" /> : <List size={24} weight="bold" />}
        </button>
      </div>

      {/* Mobile menu */}
      {menuOpen && (
        <div
          id="mobile-nav-menu"
          className="border-t border-white/20 bg-gradient-to-r from-[#007BFF] to-[#0058CC] md:hidden"
        >
          <div className="fluid-container flex flex-col gap-1.5 py-3">
            {links.map((item) => (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => setMenuOpen(false)}
                className={cn(
                  'flex min-h-11 items-center rounded-lg px-4 py-2.5 text-sm font-semibold transition',
                  location.pathname === item.path ? 'bg-white/20 text-white' : 'text-white/90 hover:bg-white/10 hover:text-white'
                )}
              >
                {item.label}
              </Link>
            ))}
            <div className="mt-2 border-t border-white/20 pt-3">
              {profile ? (
                <div className="flex flex-col gap-2.5">
                  <div className="px-1 leading-tight">
                    <p className="truncate text-sm font-semibold text-white">{profile.display_name}</p>
                    <p className="text-xs capitalize text-[#BFDBFE]">{profile.role}</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-white/90 px-4 text-sm font-semibold text-white transition hover:bg-white hover:text-[#0062CC]"
                  >
                    <SignOut size={16} weight="bold" />
                    Sign Out
                  </button>
                </div>
              ) : (
                <Link
                  to="/login"
                  onClick={() => setMenuOpen(false)}
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-white/90 px-4 text-sm font-semibold text-white transition hover:bg-white hover:text-[#0062CC]"
                >
                  Login
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  )
}
