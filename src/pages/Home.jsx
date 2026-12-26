import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  MagnifyingGlass,
  ArrowRight,
} from '@phosphor-icons/react'
import { useAuth } from '../context/AuthContext'
import { Button } from '../components/ui/button'
import lawleyImg from '../assets/halls/lawley.webp'
import lawley480 from '../assets/halls/lawley-480.webp'
import jubileeImg from '../assets/halls/jubilee.webp'
import jubilee480 from '../assets/halls/jubilee-480.webp'
import sailImg from '../assets/halls/sail.webp'
import sail480 from '../assets/halls/sail-480.webp'
import boardRoomImg from '../assets/halls/Board-Room.webp'
import boardRoom480 from '../assets/halls/Board-Room-480.webp'

const FEATURED = [
  { name: 'Jubilee Building', capacity: '500 guests', tag: 'AC Auditorium', img: jubileeImg, img480: jubilee480 },
  { name: 'Sail Auditorium', capacity: '300 guests', tag: 'Symposium Hall', img: sailImg, img480: sail480 },
  { name: 'Board Room', capacity: '60 guests', tag: 'Executive Meeting', img: boardRoomImg, img480: boardRoom480 },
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
      <section className="flex min-h-[calc(100svh-68px)] w-full items-center overflow-x-clip bg-white text-[#334E88]">
        <div className="fluid-container fluid-section-y grid items-center gap-8 lg:grid-cols-12 lg:gap-12 xl:gap-16 2xl:gap-20">
          <div className="min-w-0 lg:col-span-6 xl:col-span-7">
            <h1 className="fluid-hero-title pb-1 font-extrabold text-[#1A5BFA]">
              Book campus halls without double-booking or delays.
            </h1>
            <p className="fluid-lead mt-5 max-w-[60ch] text-[#334E88]">
              One portal for St. Joseph&apos;s College departments, the Hall Manager, and the Principal to check live availability, confirm schedules, and track every approval.
            </p>

            <form
              onSubmit={handleSearch}
              className="mt-7 flex w-full max-w-2xl flex-col gap-2 rounded-2xl border border-[#1A5BFA] bg-white p-2 shadow-lg focus-within:ring-2 focus-within:ring-[#1A5BFA]/30 sm:mt-8 sm:flex-row sm:items-center 3xl:max-w-3xl"
            >
              <div className="relative min-w-0 flex-1">
                <MagnifyingGlass
                  size={18}
                  weight="bold"
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#334E88]"
                />
                <input
                  type="text"
                  aria-label="Search campus halls"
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

            <div className="mt-5 flex flex-wrap items-center gap-4">
              <Link to={dashboardPath} className="w-full sm:w-auto">
                <Button variant="secondary" size="md" className="min-h-11 w-full sm:min-h-10 sm:w-auto">
                  {profile ? 'Open Dashboard' : 'Department / Staff Sign In'}
                </Button>
              </Link>
              <Link
                to="/halls"
                className="text-sm font-semibold text-[#1A5BFA] underline decoration-[#1A5BFA]/40 underline-offset-4 transition hover:text-[#1449D1] hover:decoration-[#1449D1]"
              >
                Browse all 12 halls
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
                src={lawleyImg}
                srcSet={`${lawley480} 480w, ${lawleyImg} 900w`}
                sizes="(max-width: 1023px) 92vw, 42vw"
                alt="Lawley Hall heritage building at St. Joseph's College"
                width={900}
                height={600}
                fetchPriority="high"
                decoding="async"
                className="relative aspect-[4/3] max-h-[min(65vh,720px)] w-full rounded-3xl border-2 border-[#BFDBFE] object-cover shadow-xl"
              />
            </div>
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
                className="group flex h-full flex-col overflow-hidden rounded-2xl border border-[#BFDBFE]/70 bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-[#1A5BFA]/50 hover:shadow-md"
              >
                <div className="overflow-hidden bg-[#EFF5FF]">
                  <img
                    src={hall.img}
                    srcSet={`${hall.img480} 480w, ${hall.img} 900w`}
                    sizes="(max-width: 639px) 92vw, (max-width: 1023px) 46vw, 31vw"
                    alt={hall.name}
                    width={900}
                    height={563}
                    loading="lazy"
                    decoding="async"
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
