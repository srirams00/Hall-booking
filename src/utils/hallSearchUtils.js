const CAPACITY_QUERY_RE =
  /^\s*(?:for\s+)?(\d[\d,]*)\s*\+?\s*(?:students?|guests?|people|persons?|seats?|audience|members?|capacity)?\s*$/i

export function parseMinCapacity(input) {
  if (input === null || input === undefined) return null
  const raw = String(input).trim()
  if (!raw) return null
  const match = raw.match(CAPACITY_QUERY_RE)
  if (!match) return null
  const value = Number(match[1].replace(/,/g, ''))
  if (!Number.isSafeInteger(value) || value <= 0) return null
  return value
}

export function getLargestHall(halls) {
  if (!Array.isArray(halls) || halls.length === 0) return null
  return halls.reduce((largest, hall) => {
    if (!largest) return hall
    return Number(hall.capacity || 0) > Number(largest.capacity || 0) ? hall : largest
  }, null)
}

export function filterAndSortHalls(
  halls,
  { query = '', minCapacity = null, acFilter = 'all', sortBy = 'name' } = {}
) {
  const list = Array.isArray(halls) ? halls : []
  const explicitMin = parseMinCapacity(minCapacity)
  const inferredMin = explicitMin === null ? parseMinCapacity(query) : null
  const effectiveMinCapacity = explicitMin ?? inferredMin
  const textQuery = inferredMin === null ? String(query || '').trim().toLowerCase() : ''

  const getTextRank = (hall) => {
    const name = String(hall.name || '').toLowerCase()
    if (name.startsWith(textQuery)) return 0
    if (name.includes(textQuery)) return 1
    if ((hall.amenities || []).some((amenity) => String(amenity).toLowerCase().includes(textQuery))) return 2
    if (String(hall.description || '').toLowerCase().includes(textQuery)) return 3
    return 4
  }

  const matched = list.filter((hall) => {
    const matchesCapacity =
      effectiveMinCapacity === null || Number(hall.capacity || 0) >= effectiveMinCapacity
    const matchesQuery =
      !textQuery ||
      (textQuery.length === 1
        ? String(hall.name || '').toLowerCase().includes(textQuery)
        : getTextRank(hall) < 4)
    const matchesAc =
      acFilter === 'all' || (acFilter === 'ac' ? Boolean(hall.has_ac) : !hall.has_ac)

    return matchesCapacity && matchesQuery && matchesAc
  })

  const effectiveSort =
    sortBy === 'best-fit' || sortBy === 'capacity-asc'
      ? 'capacity-asc'
      : sortBy === 'capacity' || sortBy === 'capacity-desc'
        ? 'capacity-desc'
        : 'name'

  const sorted = [...matched].sort((a, b) => {
    if (effectiveSort === 'capacity-asc') {
      return Number(a.capacity || 0) - Number(b.capacity || 0) || String(a.name || '').localeCompare(String(b.name || ''))
    }
    if (effectiveSort === 'capacity-desc') {
      return Number(b.capacity || 0) - Number(a.capacity || 0) || String(a.name || '').localeCompare(String(b.name || ''))
    }
    if (textQuery) {
      const rankDiff = getTextRank(a) - getTextRank(b)
      if (rankDiff !== 0) return rankDiff
    }
    return String(a.name || '').localeCompare(String(b.name || ''))
  })

  return { halls: sorted, effectiveMinCapacity }
}
