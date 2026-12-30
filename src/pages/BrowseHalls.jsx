import { useEffect, useState, useMemo, lazy, Suspense } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Users, Snowflake, MagnifyingGlass, CalendarPlus, X } from '@phosphor-icons/react'
import { supabase, isSupabaseConfigured } from '../lib/supabase'
import { getCached, setCached } from '../lib/cache'
import { getHallImage, getHallImageSrcSet } from '../utils/hallImages'
import {
  filterAndSortHalls,
  getLargestHall,
  parseMinCapacity,
} from '../utils/hallSearchUtils'
import { Button } from '../components/ui/button'
import { Card, Badge, Input, Select, Alert, Skeleton } from '../components/ui/primitives'

const BookingModal = lazy(() => import('../components/BookingModal'))

export default function BrowseHalls() {
  const [searchParams, setSearchParams] = useSearchParams()
  const urlQuery = searchParams.get('q') || ''
  const urlCapacity = searchParams.get('capacity') || ''
  const cachedHalls = getCached('halls:active', 5 * 60 * 1000)
  const [halls, setHalls] = useState(() => cachedHalls || [])
  const [loading, setLoading] = useState(isSupabaseConfigured && !cachedHalls)
  const [error, setError] = useState('')
  const [query, setQuery] = useState(urlQuery)
  const [capacityInput, setCapacityInput] = useState(urlCapacity)
  const [acFilter, setAcFilter] = useState('all')
  const [sortBy, setSortBy] = useState(() => (parseMinCapacity(urlCapacity) !== null || parseMinCapacity(urlQuery) !== null ? 'best-fit' : 'name'))
  const [selectedHall, setSelectedHall] = useState(null)
  const [toast, setToast] = useState('')

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return
    if (getCached('halls:active', 5 * 60 * 1000)) return
    let active = true
    supabase
      .from('halls')
      .select('id, name, capacity, has_ac, description, amenities, image_key, did_you_know')
      .eq('is_active', true)
      .order('name')
      .then(({ data, error: fetchError }) => {
        if (!active) return
        if (fetchError) setError(fetchError.message)
        else {
          const rows = data || []
          setHalls(rows)
          setCached('halls:active', rows)
        }
        setLoading(false)
      })
    return () => { active = false }
  }, [])

  const { halls: filtered, effectiveMinCapacity } = useMemo(
    () => filterAndSortHalls(halls, { query, minCapacity: capacityInput, acFilter, sortBy }),
    [halls, query, capacityInput, acFilter, sortBy]
  )

  const largestHall = useMemo(() => getLargestHall(halls), [halls])
  const bestFitCapacity =
    effectiveMinCapacity !== null && sortBy === 'best-fit' && filtered.length > 0
      ? Number(filtered[0].capacity)
      : null

  const clearCapacityFilter = () => {
    setCapacityInput('')
    if (parseMinCapacity(query) !== null) setQuery('')
    if (sortBy === 'best-fit') setSortBy('name')
    if (searchParams.has('capacity') || parseMinCapacity(searchParams.get('q')) !== null) {
      const next = new URLSearchParams(searchParams)
      next.delete('capacity')
      if (parseMinCapacity(next.get('q')) !== null) next.delete('q')
      setSearchParams(next, { replace: true })
    }
  }

  const resetAllFilters = () => {
    setQuery('')
    setCapacityInput('')
    setAcFilter('all')
    setSortBy('name')
    if (searchParams.toString()) setSearchParams({}, { replace: true })
  }

  return (
    <div>
      {/* Hall search */}
      <section className="w-full bg-white py-8 text-[#334E88] sm:py-10">
        <div className="fluid-container">
          <h1 className="fluid-page-title font-extrabold text-[#1A5BFA]">
            Campus Halls &amp; Auditoriums
          </h1>
          <p className="mt-1.5 max-w-[65ch] text-sm text-[#334E88] sm:text-base">
            Compare capacities and amenities, check approved slots, and submit a booking request.
          </p>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="relative w-full sm:w-48">
              <Users
                size={17}
                weight="bold"
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#334E88]"
              />
              <Input
                type="text"
                inputMode="numeric"
                aria-label="Minimum number of students"
                value={capacityInput}
                onChange={(e) => {
                  const val = e.target.value
                  const hadCapacity = parseMinCapacity(capacityInput) !== null
                  const hasCapacity = parseMinCapacity(val) !== null
                  setCapacityInput(val)
                  if (!hadCapacity && hasCapacity) {
                    setSortBy('best-fit')
                  }
                }}
                placeholder="Students (e.g. 100)"
                className="border-[#BFDBFE] pl-10 tabular-nums"
              />
            </div>
            <div className="relative min-w-0 flex-1 sm:min-w-56 sm:max-w-md lg:max-w-lg">
              <MagnifyingGlass
                size={17}
                weight="bold"
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#334E88]"
              />
              <Input
                aria-label="Search by hall name, amenity, or student count"
                value={query}
                onChange={(e) => {
                  const val = e.target.value
                  const hadInferred = parseMinCapacity(query) !== null
                  const hasInferred = parseMinCapacity(val) !== null
                  setQuery(val)
                  if (!capacityInput && !hadInferred && hasInferred) {
                    setSortBy('best-fit')
                  }
                }}
                placeholder="Search hall name or amenity..."
                className="border-[#BFDBFE] pl-10"
              />
            </div>
            <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center">
              <Select aria-label="Filter by air conditioning" value={acFilter} onChange={(e) => setAcFilter(e.target.value)} className="w-full sm:w-auto">
                <option value="all">All Halls</option>
                <option value="ac">AC Only</option>
                <option value="non-ac">Non-AC / Open-Air</option>
              </Select>
              <Select aria-label="Sort halls" value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="w-full sm:w-auto">
                <option value="name">Sort: Name</option>
                <option value="best-fit">Sort: Best Fit (Low → High)</option>
                <option value="capacity">Sort: Capacity (High → Low)</option>
              </Select>
            </div>
          </div>

          {effectiveMinCapacity !== null && !loading && (
            <div className="mt-4 inline-flex flex-wrap items-center gap-2 rounded-xl border border-[#BFDBFE] bg-[#EFF5FF] px-3.5 py-2 text-xs font-medium text-[#0B1F52] sm:text-sm">
              <Users size={15} weight="bold" className="shrink-0 text-[#1A5BFA]" />
              <span className="tabular-nums">
                {filtered.length === 0
                  ? `No halls fit ${effectiveMinCapacity.toLocaleString('en-IN')}+ students`
                  : `Showing ${filtered.length} ${filtered.length === 1 ? 'hall' : 'halls'} suitable for ${effectiveMinCapacity.toLocaleString('en-IN')}+ students`}
                {filtered.length > 0 && sortBy === 'best-fit' ? ' (sorted by best fit)' : ''}
              </span>
              <button
                type="button"
                onClick={clearCapacityFilter}
                className="ml-1 inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold text-[#1A5BFA] transition hover:bg-white hover:text-[#1449D1]"
              >
                <X size={12} weight="bold" /> Clear
              </button>
            </div>
          )}
        </div>
      </section>

      <section className="fluid-container py-6 sm:py-8">
        {toast && <Alert tone="success" className="mb-6">{toast}</Alert>}
        {error && <Alert tone="error" className="mb-6">{error}</Alert>}

        {!isSupabaseConfigured ? (
          <Card className="p-8 text-center text-sm text-[#334E88] sm:p-10">
            Connect Supabase in <code>.env</code> and run the SQL migration and seed to load halls.
          </Card>
        ) : loading ? (
          <div className="fade-in grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 3xl:grid-cols-5 2xl:gap-6">
            {Array.from({ length: 8 }).map((_, i) => (
              <Card key={i} className="overflow-hidden">
                <Skeleton className="aspect-[16/10] w-full rounded-none" />
                <div className="flex flex-col gap-3 p-4 sm:p-5">
                  <Skeleton className="h-5 w-2/3" />
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="h-10 w-full" />
                </div>
              </Card>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <Card className="p-8 text-center sm:p-10">
            <p className="text-sm font-semibold text-[#0B1F52]">
              {effectiveMinCapacity !== null
                ? `No single hall can host ${effectiveMinCapacity.toLocaleString('en-IN')}+ students with the selected filters.`
                : 'No halls match your filters.'}
            </p>
            {effectiveMinCapacity !== null && largestHall && (
              <p className="mt-1.5 text-xs text-[#334E88] tabular-nums sm:text-sm">
                Largest venue on campus is <span className="font-semibold text-[#0B1F52]">{largestHall.name}</span> ({Number(largestHall.capacity).toLocaleString('en-IN')} guests).
              </p>
            )}
            <Button
              variant="secondary"
              size="sm"
              className="mt-3"
              onClick={resetAllFilters}
            >
              Reset filters
            </Button>
          </Card>
        ) : (
          <div className="fade-in grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 3xl:grid-cols-5 2xl:gap-6">
            {filtered.map((hall, index) => {
              const isBestFit = bestFitCapacity !== null && Number(hall.capacity) === bestFitCapacity
              return (
              <Card
                key={hall.id}
                className="group flex h-full flex-col overflow-hidden transition hover:border-[#1A5BFA]/50 hover:shadow-md"
              >
                <div className="overflow-hidden bg-[#EFF5FF]">
                  <img
                    src={getHallImage(hall.image_key)}
                    srcSet={getHallImageSrcSet(hall.image_key)}
                    sizes="(max-width: 639px) 92vw, (max-width: 1023px) 46vw, (max-width: 1279px) 31vw, 23vw"
                    alt={hall.name}
                    width={900}
                    height={563}
                    loading={index < 3 ? 'eager' : 'lazy'}
                    decoding="async"
                    className="aspect-[16/10] w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="flex flex-1 flex-col gap-2.5 p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="min-w-0 text-base font-bold text-[#0B1F52] sm:text-lg">{hall.name}</h2>
                    {hall.has_ac && (
                      <Badge className="shrink-0 bg-[#BFDBFE] text-[#0B1F52] ring-[#93C5FD]">
                        <Snowflake size={12} weight="bold" /> AC
                      </Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#334E88] tabular-nums">
                      <Users size={14} weight="bold" /> {Number(hall.capacity).toLocaleString('en-IN')} guests
                    </p>
                    {isBestFit && (
                      <Badge className="bg-emerald-50 text-emerald-800 ring-emerald-200">
                        Best fit
                      </Badge>
                    )}
                  </div>
                  <p className="line-clamp-2 flex-1 text-sm text-[#334E88]">{hall.description}</p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {(hall.amenities || []).slice(0, 4).map((a) => (
                      <span
                        key={a}
                        className="rounded-lg bg-[#EFF5FF] px-2 py-0.5 text-xs font-medium text-[#0B1F52]"
                      >
                        {a}
                      </span>
                    ))}
                  </div>
                  <Button
                    className="mt-2 min-h-10 w-full whitespace-normal text-center leading-tight"
                    onClick={() => {
                      setToast('')
                      setSelectedHall(hall)
                    }}
                  >
                    <CalendarPlus size={16} weight="bold" className="shrink-0" />
                    <span>Check Availability &amp; Book</span>
                  </Button>
                </div>
              </Card>
              )
            })}
          </div>
        )}
      </section>

      {selectedHall && (
        <Suspense fallback={null}>
          <BookingModal
            hall={selectedHall}
            onClose={() => setSelectedHall(null)}
            onBooked={() => setToast('Booking request submitted! Track its status in My Bookings.')}
          />
        </Suspense>
      )}
    </div>
  )
}
