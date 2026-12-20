import { useEffect, useState, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Users, Snowflake, MagnifyingGlass, CalendarPlus } from '@phosphor-icons/react'
import { supabase, isSupabaseConfigured } from '../lib/supabase'
import { getHallImage } from '../utils/hallImages'
import { Button } from '../components/ui/button'
import { Card, Badge, Input, Select, Alert, Skeleton } from '../components/ui/primitives'
import BookingModal from '../components/BookingModal'

export default function BrowseHalls() {
  const [searchParams] = useSearchParams()
  const [halls, setHalls] = useState([])
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [error, setError] = useState('')
  const [query, setQuery] = useState(() => searchParams.get('q') || '')
  const [acFilter, setAcFilter] = useState('all')
  const [sortBy, setSortBy] = useState('name')
  const [selectedHall, setSelectedHall] = useState(null)
  const [toast, setToast] = useState('')

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return
    let active = true
    supabase
      .from('halls')
      .select('*')
      .eq('is_active', true)
      .order('name')
      .then(({ data, error: fetchError }) => {
        if (!active) return
        if (fetchError) setError(fetchError.message)
        else setHalls(data || [])
        setLoading(false)
      })
    return () => { active = false }
  }, [])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = halls.filter((h) => {
      const matchesQuery =
        !q ||
        h.name.toLowerCase().includes(q) ||
        (h.description || '').toLowerCase().includes(q) ||
        (h.amenities || []).some((a) => a.toLowerCase().includes(q))
      const matchesAc = acFilter === 'all' || (acFilter === 'ac' ? h.has_ac : !h.has_ac)
      return matchesQuery && matchesAc
    })
    return [...list].sort((a, b) =>
      sortBy === 'capacity' ? b.capacity - a.capacity : a.name.localeCompare(b.name)
    )
  }, [halls, query, acFilter, sortBy])

  return (
    <div>
      {/* Cobalt Page Band */}
      <section className="bg-[#1A5BFA] py-10 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <h1 className="text-3xl font-extrabold text-white">Campus Halls &amp; Auditoriums</h1>
          <p className="mt-1.5 text-sm text-white/85">
            Compare capacities and amenities, check approved slots, and submit a booking request.
          </p>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1 max-w-md">
              <MagnifyingGlass
                size={17}
                weight="bold"
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#334E88]"
              />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by hall name or amenity..."
                className="pl-10 border-white"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Select value={acFilter} onChange={(e) => setAcFilter(e.target.value)}>
                <option value="all">All Halls</option>
                <option value="ac">AC Only</option>
                <option value="non-ac">Non-AC / Open-Air</option>
              </Select>
              <Select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                <option value="name">Sort: Name</option>
                <option value="capacity">Sort: Capacity</option>
              </Select>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        {toast && <Alert tone="success" className="mb-6">{toast}</Alert>}
        {error && <Alert tone="error" className="mb-6">{error}</Alert>}

        {!isSupabaseConfigured ? (
          <Card className="p-10 text-center text-sm text-[#334E88]">
            Connect Supabase in <code>.env</code> and run the SQL migration and seed to load halls.
          </Card>
        ) : loading ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Card key={i} className="overflow-hidden">
                <Skeleton className="aspect-[16/10] w-full rounded-none" />
                <div className="flex flex-col gap-3 p-5">
                  <Skeleton className="h-5 w-2/3" />
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="h-10 w-full" />
                </div>
              </Card>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <Card className="p-10 text-center">
            <p className="text-sm font-semibold text-[#0B1F52]">No halls match your filters.</p>
            <Button
              variant="secondary"
              size="sm"
              className="mt-3"
              onClick={() => {
                setQuery('')
                setAcFilter('all')
              }}
            >
              Reset filters
            </Button>
          </Card>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((hall) => (
              <Card
                key={hall.id}
                className="group flex flex-col overflow-hidden transition hover:border-[#1A5BFA]/50 hover:shadow-md"
              >
                <div className="overflow-hidden bg-[#EFF5FF]">
                  <img
                    src={getHallImage(hall.image_key)}
                    alt={hall.name}
                    loading="lazy"
                    className="aspect-[16/10] w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="flex flex-1 flex-col gap-2.5 p-5">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-lg font-bold text-[#0B1F52]">{hall.name}</h2>
                    {hall.has_ac && (
                      <Badge className="bg-[#BFDBFE] text-[#0B1F52] ring-[#93C5FD]">
                        <Snowflake size={12} weight="bold" /> AC
                      </Badge>
                    )}
                  </div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#334E88] tabular-nums">
                    <Users size={14} weight="bold" /> {hall.capacity} guests
                  </p>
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
                    className="mt-2 w-full"
                    onClick={() => {
                      setToast('')
                      setSelectedHall(hall)
                    }}
                  >
                    <CalendarPlus size={16} weight="bold" />
                    Check Availability &amp; Book
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      {selectedHall && (
        <BookingModal
          hall={selectedHall}
          onClose={() => setSelectedHall(null)}
          onBooked={() => setToast('Booking request submitted! Track its status in My Bookings.')}
        />
      )}
    </div>
  )
}
