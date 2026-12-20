import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { SignIn, SignOut, List, X } from '@phosphor-icons/react'
import { useAuth } from '../context/AuthContext'
import { Button } from './ui/button'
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
    { label: 'Halls', path: '/halls' },
    ...(dashboard ? [dashboard] : []),
  ]

  const handleLogout = async () => {
    setMenuOpen(false)
    await signOut()
    navigate('/')
  }

  return (
    <header className="sticky top-0 z-30 border-b border-white/20 bg-[#1A5BFA] text-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link to="/" className="flex items-center gap-3">
          <img
            src={logo}
            alt="St. Joseph's College"
            className="size-10 rounded-full bg-white p-0.5 object-contain"
          />
          <div className="leading-tight">
            <p className="font-[var(--font-display)] text-sm font-bold tracking-tight text-white">
              St. Joseph&apos;s College
            </p>
            <p className="text-xs text-[#BFDBFE]">Hall Management</p>
          </div>
        </Link>

        {/* Desktop nav */}
        <nav className="hidden items-center gap-1 md:flex" aria-label="Primary navigation">
          {links.map((item) => {
            const active = location.pathname === item.path
            return (
              <Link
                key={item.path}
                to={item.path}
                className={cn(
                  'rounded-xl px-3.5 py-2 text-sm font-semibold transition',
                  active
                    ? 'bg-white text-[#1A5BFA]'
                    : 'text-white/90 hover:bg-white/15 hover:text-white'
                )}
              >
                {item.label}
              </Link>
            )
          })}

          {profile ? (
            <div className="ml-3 flex items-center gap-3 border-l border-white/25 pl-4">
              <div className="text-right leading-tight">
                <p className="text-xs font-semibold text-white">{profile.display_name}</p>
                <p className="text-[11px] capitalize text-[#BFDBFE]">{profile.role}</p>
              </div>
              <Button variant="onBrandGhost" size="sm" onClick={handleLogout}>
                <SignOut size={15} weight="bold" />
                Sign Out
              </Button>
            </div>
          ) : (
            <Link to="/login" className="ml-3">
              <Button variant="onBrand" size="sm">
                <SignIn size={15} weight="bold" />
                Sign In
              </Button>
            </Link>
          )}
        </nav>

        {/* Mobile menu trigger */}
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          aria-label="Toggle navigation menu"
          className="rounded-lg p-2 text-white hover:bg-white/15 md:hidden"
        >
          {menuOpen ? <X size={22} weight="bold" /> : <List size={22} weight="bold" />}
        </button>
      </div>

      {/* Mobile menu */}
      {menuOpen && (
        <div className="flex flex-col gap-1 border-t border-white/20 bg-[#1A5BFA] px-4 py-3 md:hidden">
          {links.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              onClick={() => setMenuOpen(false)}
              className={cn(
                'rounded-xl px-3.5 py-2.5 text-sm font-semibold',
                location.pathname === item.path ? 'bg-white text-[#1A5BFA]' : 'text-white hover:bg-white/15'
              )}
            >
              {item.label}
            </Link>
          ))}
          <div className="mt-2 border-t border-white/20 pt-2">
            {profile ? (
              <Button variant="onBrandGhost" className="w-full" onClick={handleLogout}>
                <SignOut size={16} weight="bold" />
                Sign Out ({profile.role})
              </Button>
            ) : (
              <Link to="/login" onClick={() => setMenuOpen(false)}>
                <Button variant="onBrand" className="w-full">
                  <SignIn size={16} weight="bold" />
                  Sign In
                </Button>
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  )
}
