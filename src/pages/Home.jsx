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
    <div className="w-full">
      {/* Hero canvas */}
      <section className="w-full overflow-x-clip bg-white text-[#334E88]">
        <div className="fluid-container fluid-section-y grid items-center gap-8 lg:grid-cols-12 lg:gap-12 xl:gap-16 2xl:gap-20">
          <div className="min-w-0 lg:col-span-6 xl:col-span-7">
            <h1 className="fluid-hero-title bg-gradient-to-r from-[#0878F9] to-[#0754B8] bg-clip-text pb-1 font-extrabold text-transparent">
              Book campus halls without double-booking or delays.
            </h1>
            <p className="fluid-lead mt-5 max-w-[60ch] text-[#334E88]">
              One portal for St. Joseph&apos;s College departments, the Hall Manager, and the Principal to check live availability, confirm schedules, and track every approval.
            </p>

            <form
              onSubmit={handleSearch}
              className="mt-7 flex w-full max-w-2xl flex-col gap-2 rounded-2xl border border-[#1A5BFA] bg-white p-2 shadow-lg sm:mt-8 sm:flex-row sm:items-center 3xl:max-w-3xl"
            >
              <div className="relative min-w-0 flex-1">
                <MagnifyingGlass
                  size={18}
                  weight="bold"
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#334E88]"
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search Jubilee, Board Room, MCA AV..."
                  className="h-11 w-full min-w-0 rounded-xl bg-transparent pl-10 pr-3 text-base text-[#0B1F52] placeholder:text-[#334E88]/65 focus:outline-none sm:text-sm"
                />
              </div>
              <Button type="submit" size="lg" className="w-full shrink-0 sm:w-auto">
                Find a Hall
                <ArrowRight size={16} weight="bold" />
              </Button>
            </form>

            <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:gap-3">
              <Link to="/halls" className="w-full sm:w-auto">
                <Button variant="secondary" size="md" className="min-h-11 w-full sm:min-h-10 sm:w-auto">
                  Browse all 12 halls
                </Button>
              </Link>
              <Link to={dashboardPath} className="w-full sm:w-auto">
                <Button variant="primary" size="md" className="min-h-11 w-full sm:min-h-10 sm:w-auto">
                  {profile ? 'Open Dashboard' : 'Department / Staff Sign In'}
                </Button>
              </Link>
            </div>
          </div>

          <div className="min-w-0 lg:col-span-6 xl:col-span-5">
            <div className="relative pb-2.5 pr-2.5 sm:pb-3 sm:pr-3">
              <div
                className="absolute bottom-0 right-0 left-2.5 top-2.5 rounded-3xl bg-[#BFDBFE] sm:left-3 sm:top-3"
                aria-hidden="true"
              />
              <img
                src={jubileeImg}
                alt="Jubilee Building auditorium at St. Joseph's College"
                className="relative aspect-[4/3] max-h-[min(65vh,720px)] w-full rounded-3xl border-2 border-[#BFDBFE] object-cover shadow-xl"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 4-Step Sequence on crisp white */}
      <section className="fluid-section-y w-full bg-white">
        <div className="fluid-container">
          <div className="max-w-[60ch]">
            <h2 className="fluid-section-title font-bold text-[#0B1F52]">How booking works</h2>
            <p className="mt-2 text-sm text-[#334E88] sm:text-base">
              Every request stays visible from submission to final Manager confirmation.
            </p>
          </div>
          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5 xl:gap-6">
            {WORKFLOW_STEPS.map((step) => {
              const Icon = step.icon
              return (
                <div
                  key={step.num}
                  className="flex h-full flex-col gap-3 rounded-2xl border border-[#BFDBFE] bg-[#F5F9FF] p-5 xl:p-6"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex size-10 items-center justify-center rounded-xl bg-[#1A5BFA] text-white">
                      <Icon size={20} weight="duotone" />
                    </span>
                    <span className="font-mono text-xs font-medium text-[#334E88] tabular-nums">
                      {step.num}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-[#0B1F52] xl:text-lg">{step.title}</h3>
                  <p className="text-sm leading-relaxed text-[#334E88]">{step.desc}</p>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* Featured halls on white */}
      <section className="fluid-section-y w-full border-t border-[#93C5FD]/60 bg-white">
        <div className="fluid-container">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
            <div className="max-w-[60ch]">
              <h2 className="fluid-section-title font-bold text-[#0B1F52]">Popular campus venues</h2>
              <p className="mt-1.5 text-sm text-[#0B1F52]/80 sm:text-base">
                Auditoria, seminar halls, and open-air arenas ready for department events.
              </p>
            </div>
            <Link to="/halls" className="w-full shrink-0 sm:w-auto">
              <Button variant="primary" size="md" className="min-h-11 w-full sm:min-h-10 sm:w-auto">
                View all venues
                <ArrowRight size={15} weight="bold" />
              </Button>
            </Link>
          </div>
          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
            {FEATURED.map((hall) => (
              <Link
                key={hall.name}
                to={`/halls?q=${encodeURIComponent(hall.name)}`}
                className="group flex h-full flex-col overflow-hidden rounded-2xl border border-[#BFDBFE]/70 bg-white shadow-sm transition hover:border-[#1A5BFA]/50 hover:shadow-md"
              >
                <div className="overflow-hidden bg-[#EFF5FF]">
                  <img
                    src={hall.img}
                    alt={hall.name}
                    loading="lazy"
                    className="aspect-[16/10] w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="flex flex-1 flex-wrap items-center justify-between gap-2 p-4 sm:p-5">
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-[#0B1F52] xl:text-lg">{hall.name}</h3>
                    <p className="text-xs text-[#334E88] tabular-nums sm:text-sm">{hall.capacity}</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#BFDBFE] px-2.5 py-1 text-xs font-semibold text-[#0B1F52]">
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
