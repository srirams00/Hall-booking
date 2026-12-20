import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Buildings,
  CalendarCheck,
  CheckCircle,
  ShieldCheck,
  MagnifyingGlass,
  ArrowRight,
} from '@phosphor-icons/react'
import { useAuth } from '../context/AuthContext'
import { Button } from '../components/ui/button'
import jubileeImg from '../assets/halls/jubilee.JPG'
import sailImg from '../assets/halls/sail.jpg'
import boardRoomImg from '../assets/halls/Board-Room.JPG'

const WORKFLOW_STEPS = [
  {
    num: '01',
    icon: Buildings,
    title: 'Department Sign-In',
    desc: 'Each department uses its assigned ID to access the booking portal securely.',
  },
  {
    num: '02',
    icon: CalendarCheck,
    title: 'Check & Request',
    desc: 'Pick a hall, date, and slot verified live against approved bookings.',
  },
  {
    num: '03',
    icon: CheckCircle,
    title: 'Manager Decision',
    desc: 'Accept, decline with reason, or send a date-change request back to the department.',
  },
  {
    num: '04',
    icon: ShieldCheck,
    title: 'Principal Oversight',
    desc: 'Read-only visibility into all bookings, utilization stats, and audit history.',
  },
]

const FEATURED = [
  { name: 'Jubilee Building', capacity: '500 guests', tag: 'AC Auditorium', img: jubileeImg },
  { name: 'Sail Auditorium', capacity: '300 guests', tag: 'Symposium Hall', img: sailImg },
  { name: 'Board Room', capacity: '60 guests', tag: 'Executive Meeting', img: boardRoomImg },
]

export default function Home() {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')

  const dashboardPath = profile
    ? { department: '/department', manager: '/manager', principal: '/principal' }[profile.role]
    : '/login'

  const handleSearch = (e) => {
    e.preventDefault()
    const q = search.trim()
    navigate(q ? `/halls?q=${encodeURIComponent(q)}` : '/halls')
  }

  return (
    <div>
      {/* Cobalt Hero Canvas */}
      <section className="bg-[#1A5BFA] text-white">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:py-22">
          <div className="lg:col-span-7">
            <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-[3.5rem]">
              Book campus halls without double-booking or delays.
            </h1>
            <p className="mt-5 max-w-xl text-base text-white/85 sm:text-lg">
              One portal for St. Joseph&apos;s College departments, the Hall Manager, and the Principal to check live availability, confirm schedules, and track every approval.
            </p>

            <form
              onSubmit={handleSearch}
              className="mt-8 flex max-w-xl flex-col gap-2 rounded-2xl bg-white p-2 shadow-lg sm:flex-row"
            >
              <div className="relative flex-1">
                <MagnifyingGlass
                  size={18}
                  weight="bold"
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#334E88]"
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search Jubilee, Board Room, MCA AV..."
                  className="h-11 w-full rounded-xl bg-transparent pl-10 pr-3 text-base text-[#0B1F52] placeholder:text-[#334E88]/65 focus:outline-none sm:text-sm"
                />
              </div>
              <Button type="submit" size="lg" className="shrink-0">
                Find a Hall
                <ArrowRight size={16} weight="bold" />
              </Button>
            </form>

            <div className="mt-5 flex flex-wrap gap-3">
              <Link to="/halls">
                <Button variant="onBrandGhost" size="md">Browse all 12 halls</Button>
              </Link>
              <Link to={dashboardPath}>
                <Button variant="onBrand" size="md">
                  {profile ? 'Open Dashboard' : 'Department / Staff Sign In'}
                </Button>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="relative">
              <div className="absolute -bottom-3 -right-3 h-full w-full rounded-3xl bg-[#BFDBFE]" aria-hidden="true" />
              <img
                src={jubileeImg}
                alt="Jubilee Building auditorium at St. Joseph's College"
                className="relative aspect-[4/3] w-full rounded-3xl border-2 border-white/80 object-cover shadow-xl"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 4-Step Sequence on crisp white */}
      <section className="bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="max-w-xl">
            <h2 className="text-2xl font-bold text-[#0B1F52] sm:text-3xl">How booking works</h2>
            <p className="mt-2 text-sm text-[#334E88]">
              Every request stays visible from submission to final Manager confirmation.
            </p>
          </div>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW_STEPS.map((step) => {
              const Icon = step.icon
              return (
                <div
                  key={step.num}
                  className="flex flex-col gap-3 rounded-2xl border border-[#BFDBFE] bg-[#F5F9FF] p-5"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex size-10 items-center justify-center rounded-xl bg-[#1A5BFA] text-white">
                      <Icon size={20} weight="duotone" />
                    </span>
                    <span className="font-mono text-xs font-medium text-[#334E88] tabular-nums">
                      {step.num}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-[#0B1F52]">{step.title}</h3>
                  <p className="text-sm text-[#334E88]">{step.desc}</p>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* Featured Halls on #BFDBFE surface */}
      <section className="border-t border-[#93C5FD]/60 bg-[#BFDBFE] py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-[#0B1F52] sm:text-3xl">Popular campus venues</h2>
              <p className="mt-1 text-sm text-[#0B1F52]/80">
                Auditoria, seminar halls, and open-air arenas ready for department events.
              </p>
            </div>
            <Link to="/halls">
              <Button variant="primary" size="md">
                View all venues
                <ArrowRight size={15} weight="bold" />
              </Button>
            </Link>
          </div>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {FEATURED.map((hall) => (
              <Link
                key={hall.name}
                to={`/halls?q=${encodeURIComponent(hall.name)}`}
                className="group overflow-hidden rounded-2xl border border-white bg-white shadow-sm transition hover:shadow-md"
              >
                <div className="overflow-hidden">
                  <img
                    src={hall.img}
                    alt={hall.name}
                    loading="lazy"
                    className="aspect-[16/10] w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="flex items-center justify-between p-4">
                  <div>
                    <h3 className="text-base font-bold text-[#0B1F52]">{hall.name}</h3>
                    <p className="text-xs text-[#334E88] tabular-nums">{hall.capacity}</p>
                  </div>
                  <span className="rounded-full bg-[#BFDBFE] px-2.5 py-1 text-xs font-semibold text-[#0B1F52]">
                    {hall.tag}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
