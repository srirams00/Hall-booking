import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Users,
  ArrowRight,
  Snowflake,
  X,
} from '@phosphor-icons/react'
import { useAuth } from '../context/AuthContext'
import { supabase, isSupabaseConfigured } from '../lib/supabase'
import { getCached, setCached } from '../lib/cache'
import { getHallImage, getHallImageSrcSet } from '../utils/hallImages'
import {
  filterAndSortHalls,
  getLargestHall,
  parseMinCapacity,
} from '../utils/hallSearchUtils'
import { Button } from '../components/ui/button'
import arenaImg from '../assets/arena.jpg'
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

const QUICK_CAPACITIES = [60, 100, 150, 200, 300, 500, 1000]

export default function Home() {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const [halls, setHalls] = useState(() => getCached('halls:active', 5 * 60 * 1000) || [])
  const [loadingHalls, setLoadingHalls] = useState(false)
  const [hallsError, setHallsError] = useState(false)
  const searchBoxRef = useRef(null)
  const fetchingRef = useRef(false)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
        setIsOpen(false)
      }
    }
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setIsOpen(false)
    }
    document.addEventListener('mousedown', handleOutsideClick)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [])

  const loadHalls = () => {
    if (!isSupabaseConfigured || !supabase) return
    const cached = getCached('halls:active', 5 * 60 * 1000)
    if (cached) {
      if (halls.length === 0) setHalls(cached)
      return
    }
    if (fetchingRef.current) return
    fetchingRef.current = true
    setLoadingHalls(true)
    setHallsError(false)
    supabase
      .from('halls')
      .select('id, name, capacity, has_ac, description, amenities, image_key, did_you_know')
      .eq('is_active', true)
      .order('name')
      .then(({ data, error }) => {
        fetchingRef.current = false
        if (!mountedRef.current) return
        if (error) {
          setHallsError(true)
        } else {
          const rows = data || []
          setHalls(rows)
          setCached('halls:active', rows)
        }
        setLoadingHalls(false)
      })
  }

  const trimmedSearch = search.trim()
  const { halls: suggestions, effectiveMinCapacity } = useMemo(() => {
    if (!trimmedSearch) return { halls: [], effectiveMinCapacity: null }
    const parsed = parseMinCapacity(trimmedSearch)
    return filterAndSortHalls(halls, {
      query: trimmedSearch,
      sortBy: parsed !== null ? 'best-fit' : 'name',
    })
  }, [halls, trimmedSearch])

  const largestHall = useMemo(() => getLargestHall(halls), [halls])
  const bestFitCapacity =
    effectiveMinCapacity !== null && suggestions.length > 0
      ? Number(suggestions[0].capacity)
      : null

  const dashboardPath = profile
    ? { department: '/department', manager: '/manager', principal: '/principal' }[profile.role]
    : '/login'

  const handleSearch = (e) => {
    e.preventDefault()
    setIsOpen(false)
    const minCap = parseMinCapacity(trimmedSearch)
    if (minCap !== null) {
      navigate(`/halls?capacity=${minCap}`)
      return
    }
    navigate(trimmedSearch ? `/halls?q=${encodeURIComponent(trimmedSearch)}` : '/halls')
  }

  const handleQuickCapacity = (count) => {
    setSearch(String(count))
    setIsOpen(true)
    loadHalls()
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

            <div ref={searchBoxRef} className="relative mt-7 w-full max-w-2xl sm:mt-8 3xl:max-w-3xl">
              <form
                onSubmit={handleSearch}
                className="flex w-full flex-col gap-2 rounded-2xl border border-[#1A5BFA] bg-white p-2 shadow-lg focus-within:ring-2 focus-within:ring-[#1A5BFA]/30 sm:flex-row sm:items-center"
              >
                <div className="relative min-w-0 flex-1">
                  <Users
                    size={18}
                    weight="bold"
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#334E88]"
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    role="combobox"
                    aria-autocomplete="list"
                    aria-expanded={isOpen}
                    aria-controls="home-hall-suggestions"
                    aria-label="Enter number of students or hall name"
                    value={search}
                    onFocus={() => {
                      setIsOpen(true)
                      loadHalls()
                    }}
                    onChange={(e) => {
                      setSearch(e.target.value)
                      setIsOpen(true)
                      loadHalls()
                    }}
                    placeholder="Enter number of students (e.g. 100)..."
                    className="h-11 w-full min-w-0 rounded-xl bg-transparent pl-10 pr-9 text-base text-[#0B1F52] placeholder:text-[#334E88]/65 focus:outline-none sm:text-sm"
                  />
                  {search && (
                    <button
                      type="button"
                      aria-label="Clear search"
                      onClick={() => setSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-md p-1 text-[#334E88]/70 transition hover:bg-[#EFF5FF] hover:text-[#0B1F52]"
                    >
                      <X size={14} weight="bold" />
                    </button>
                  )}
                </div>
                <Button type="submit" size="lg" className="w-full shrink-0 sm:w-auto">
                  Find a Hall
                  <ArrowRight size={16} weight="bold" />
                </Button>
              </form>

              {isOpen && (
                <div
                  id="home-hall-suggestions"
                  role="listbox"
                  aria-label="Suggested halls"
                  className="absolute left-0 right-0 top-full z-30 mt-2 overflow-hidden rounded-2xl border border-[#BFDBFE] bg-white shadow-xl"
                >
                  {!trimmedSearch ? (
                    <div className="p-3.5 sm:p-4">
                      <p className="text-xs font-semibold text-[#334E88]">
                        How many students are attending your program?
                      </p>
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {QUICK_CAPACITIES.map((count) => (
                          <button
                            key={count}
                            type="button"
                            onClick={() => handleQuickCapacity(count)}
                            className="cursor-pointer rounded-lg border border-[#BFDBFE] bg-[#EFF5FF] px-3 py-1.5 text-xs font-semibold text-[#0B1F52] tabular-nums transition hover:border-[#1A5BFA] hover:bg-[#1A5BFA] hover:text-white"
                          >
                            {count}+ students
                          </button>
                        ))}
                      </div>
                      <p className="mt-2.5 text-[11px] text-[#334E88]/75">
                        Or type a hall name like Jubilee or Board Room.
                      </p>
                    </div>
                  ) : !isSupabaseConfigured ? (
                    <div className="p-4 text-sm text-[#334E88]">
                      Connect Supabase to load live hall suggestions.
                    </div>
                  ) : loadingHalls && halls.length === 0 ? (
                    <div className="p-4 text-sm text-[#334E88]">
                      Finding suitable halls...
                    </div>
                  ) : hallsError && halls.length === 0 ? (
                    <div className="p-4 text-sm text-[#334E88]">
                      Unable to load halls right now. Press <span className="font-semibold">Find a Hall</span> to browse.
                    </div>
                  ) : suggestions.length === 0 ? (
                    <div className="p-4">
                      <p className="text-sm font-semibold text-[#0B1F52]">
                        {effectiveMinCapacity !== null
                          ? `No single hall can host ${effectiveMinCapacity.toLocaleString('en-IN')}+ students.`
                          : `No halls match "${trimmedSearch}".`}
                      </p>
                      {effectiveMinCapacity !== null && largestHall && (
                        <p className="mt-1 text-xs text-[#334E88] tabular-nums">
                          Largest venue on campus is <span className="font-semibold text-[#0B1F52]">{largestHall.name}</span> ({Number(largestHall.capacity).toLocaleString('en-IN')} guests).
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setIsOpen(false)
                          navigate('/halls')
                        }}
                        className="mt-2.5 inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#1A5BFA] hover:text-[#1449D1]"
                      >
                        Browse all halls
                        <ArrowRight size={13} weight="bold" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-2 border-b border-[#EFF5FF] bg-[#F8FAFF] px-4 py-2.5 text-xs">
                        <span className="font-semibold text-[#0B1F52] tabular-nums">
                          {effectiveMinCapacity !== null
                            ? `${suggestions.length} ${suggestions.length === 1 ? 'hall' : 'halls'} can host ${effectiveMinCapacity.toLocaleString('en-IN')}+ students`
                            : `${suggestions.length} matching ${suggestions.length === 1 ? 'hall' : 'halls'}`}
                        </span>
                        {effectiveMinCapacity !== null && (
                          <span className="shrink-0 text-[#334E88]">Best fit first</span>
                        )}
                      </div>
                      <ul className="max-h-72 divide-y divide-[#EFF5FF] overflow-y-auto">
                        {suggestions.map((hall) => {
                          const isBestFit = bestFitCapacity !== null && Number(hall.capacity) === bestFitCapacity
                          return (
                            <li key={hall.id} role="option" aria-selected={false}>
                              <Link
                                to={`/halls?q=${encodeURIComponent(hall.name)}`}
                                onClick={() => setIsOpen(false)}
                                className="flex items-center gap-3 px-4 py-2.5 transition hover:bg-[#EFF5FF]"
                              >
                                <img
                                  src={getHallImage(hall.image_key)}
                                  srcSet={getHallImageSrcSet(hall.image_key)}
                                  sizes="56px"
                                  alt=""
                                  width={56}
                                  height={40}
                                  className="h-10 w-14 shrink-0 rounded-lg bg-[#EFF5FF] object-cover"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="truncate text-sm font-bold text-[#0B1F52]">
                                      {hall.name}
                                    </span>
                                    {isBestFit && (
                                      <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 ring-1 ring-inset ring-emerald-200">
                                        Best fit
                                      </span>
                                    )}
                                  </div>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#334E88] tabular-nums">
                                    <span className="inline-flex items-center gap-1 font-medium">
                                      <Users size={12} weight="bold" />
                                      {Number(hall.capacity).toLocaleString('en-IN')} guests
                                    </span>
                                    {hall.has_ac ? (
                                      <span className="inline-flex items-center gap-0.5 rounded-full bg-[#BFDBFE]/70 px-1.5 py-0.5 text-[10px] font-semibold text-[#0B1F52]">
                                        <Snowflake size={10} weight="bold" /> AC
                                      </span>
                                    ) : (
                                      <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                        Open-Air
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <ArrowRight size={15} weight="bold" className="shrink-0 text-[#1A5BFA]" />
                              </Link>
                            </li>
                          )
                        })}
                      </ul>
                      <div className="border-t border-[#EFF5FF] bg-[#F8FAFF] px-4 py-2.5">
                        <button
                          type="button"
                          onClick={handleSearch}
                          className="inline-flex w-full cursor-pointer items-center justify-between text-xs font-semibold text-[#1A5BFA] transition hover:text-[#1449D1]"
                        >
                          <span>
                            {effectiveMinCapacity !== null
                              ? `Compare all ${suggestions.length} ${suggestions.length === 1 ? 'hall' : 'halls'} for ${effectiveMinCapacity.toLocaleString('en-IN')}+ students`
                              : `View all ${suggestions.length} matching ${suggestions.length === 1 ? 'hall' : 'halls'}`}
                          </span>
                          <ArrowRight size={14} weight="bold" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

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
            <div className="relative">
              <img
                src={arenaImg}
                alt="Campus arena"
                width={900}
                height={491}
                fetchPriority="high"
                decoding="async"
                className="relative aspect-[4/3] max-h-[min(65vh,720px)] w-full rounded-3xl object-cover shadow-xl"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Featured halls on white */}
      <section className="fluid-section-y w-full bg-white">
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
