import { useEffect, useMemo, useState } from 'react'
import { FilePdf, ClockCounterClockwise, ShieldCheck } from '@phosphor-icons/react'
import { supabase } from '../lib/supabase'
import StatusBadge from '../components/StatusBadge'
import AuditDrawer from '../components/AuditDrawer'
import { Button } from '../components/ui/button'
import { Card, Alert, Input, Select, Skeleton } from '../components/ui/primitives'
import { exportMonthlyReportPdf, formatDate, formatTime12h } from '../utils/bookingUtils'

export default function PrincipalDashboard() {
  const [bookings, setBookings] = useState([])
  const [halls, setHalls] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [hallFilter, setHallFilter] = useState('all')
  const [selectedBooking, setSelectedBooking] = useState(null)
  const [exporting, setExporting] = useState(false)

  const now = new Date()
  const [reportMonth, setReportMonth] = useState(
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  )

  useEffect(() => {
    if (!supabase) return
    let active = true
    Promise.all([
      supabase
        .from('bookings')
        .select('*, hall:halls(id, name), department:departments(id, code, name)')
        .order('event_date', { ascending: false }),
      supabase.from('halls').select('id, name').order('name'),
    ]).then(([bRes, hRes]) => {
      if (!active) return
      if (bRes.error) setError(bRes.error.message)
      else setBookings(bRes.data || [])
      if (hRes.error) setError(hRes.error.message)
      else setHalls(hRes.data || [])
      setLoading(false)
    })
    return () => { active = false }
  }, [])

  const stats = useMemo(() => ({
    total: bookings.length,
    pending: bookings.filter((b) => b.status === 'pending').length,
    approved: bookings.filter((b) => b.status === 'approved').length,
    declined: bookings.filter((b) => b.status === 'declined').length,
  }), [bookings])

  const hallUtilization = useMemo(() => {
    const map = {}
    bookings.forEach((b) => {
      if (b.status !== 'approved') return
      const name = b.hall?.name || 'Unknown'
      map[name] = (map[name] || 0) + 1
    })
    return Object.entries(map).sort((a, b) => b[1] - a[1])
  }, [bookings])

  const filtered = useMemo(
    () =>
      bookings.filter((b) => {
        const matchStatus = statusFilter === 'all' || b.status === statusFilter
        const matchHall = hallFilter === 'all' || b.hall_id === hallFilter
        return matchStatus && matchHall
      }),
    [bookings, statusFilter, hallFilter]
  )

  const reportBookings = useMemo(
    () => bookings.filter((b) => String(b.event_date || '').startsWith(reportMonth)),
    [bookings, reportMonth]
  )

  const handleExportPdf = async () => {
    setExporting(true)
    try {
      await exportMonthlyReportPdf({
        bookings: reportBookings,
        monthLabel: reportMonth,
        title: 'SJC Hall Utilization Report (Principal)',
      })
    } finally {
      setExporting(false)
    }
  }

  return (
    <div>
      {/* Page Header Band */}
      <section className="w-full bg-white py-6 text-[#334E88] sm:py-8">
        <div className="fluid-container flex flex-col items-start justify-between gap-4 lg:flex-row lg:items-end">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#BFDBFE] px-3 py-1 text-xs font-semibold text-[#0B1F52]">
              <ShieldCheck size={14} weight="bold" /> Read-Only Oversight
            </span>
            <h1 className="fluid-page-title mt-2 bg-gradient-to-r from-[#0878F9] to-[#0754B8] bg-clip-text pb-0.5 font-extrabold text-transparent">
              Principal Admin Dashboard
            </h1>
            <p className="mt-1 max-w-[60ch] text-sm text-[#334E88]">
              Real-time visibility into all hall bookings, approvals, reschedules, and utilization.
            </p>
          </div>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <Input
              type="month"
              value={reportMonth}
              onChange={(e) => setReportMonth(e.target.value)}
              className="w-full border-[#BFDBFE] sm:w-auto"
            />
            <Button variant="primary" className="min-h-10 w-full shrink-0 sm:w-auto" onClick={handleExportPdf} disabled={exporting}>
              <FilePdf size={16} weight="bold" />
              {exporting ? 'Preparing...' : 'Export PDF'}
            </Button>
          </div>
        </div>
      </section>

      {/* #BFDBFE KPI Strip */}
      <section className="w-full border-b border-[#93C5FD]/60 bg-[#BFDBFE]">
        <div className="fluid-container grid grid-cols-2 gap-3 py-4 sm:grid-cols-4">
          {[
            { label: 'Total Requests', value: stats.total },
            { label: 'Pending Manager', value: stats.pending },
            { label: 'Approved', value: stats.approved },
            { label: 'Declined', value: stats.declined },
          ].map((c) => (
            <div key={c.label} className="rounded-xl border border-white bg-white/95 px-4 py-3">
              <p className="text-xs font-semibold text-[#334E88]">{c.label}</p>
              <p className="fluid-kpi-value mt-0.5 font-[var(--font-display)] font-extrabold text-[#0B1F52] tabular-nums">
                {c.value}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="fluid-container flex flex-col gap-5 py-6 sm:py-8">
        {error && <Alert tone="error">{error}</Alert>}

        {loading ? (
          <Card className="flex flex-col gap-3 p-4 sm:p-6">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </Card>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[minmax(240px,320px)_minmax(0,1fr)] xl:grid-cols-[minmax(260px,360px)_minmax(0,1fr)]">
            <Card className="h-fit p-4 sm:p-5">
              <h2 className="text-sm font-bold text-[#0B1F52]">Hall Utilization (Approved)</h2>
              {hallUtilization.length === 0 ? (
                <p className="mt-3 text-xs text-[#334E88]">No approved bookings yet.</p>
              ) : (
                <ul className="mt-3 flex flex-col gap-2.5 text-sm">
                  {hallUtilization.map(([hallName, count]) => (
                    <li key={hallName} className="flex items-center justify-between gap-2">
                      <span className="truncate text-[#0B1F52]">{hallName}</span>
                      <span className="shrink-0 rounded-full bg-[#BFDBFE] px-2.5 py-0.5 text-xs font-bold text-[#0B1F52] tabular-nums">
                        {count}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <div className="flex min-w-0 flex-col gap-4">
              <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
                <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-full sm:w-auto">
                  <option value="all">All Statuses</option>
                  <option value="pending">Pending</option>
                  <option value="rescheduled">Rescheduled</option>
                  <option value="approved">Approved</option>
                  <option value="declined">Declined</option>
                  <option value="cancelled">Cancelled</option>
                </Select>
                <Select value={hallFilter} onChange={(e) => setHallFilter(e.target.value)} className="w-full sm:w-auto">
                  <option value="all">All Halls</option>
                  {halls.map((h) => (
                    <option key={h.id} value={h.id}>{h.name}</option>
                  ))}
                </Select>
              </div>

              <Card className="overflow-hidden">
                {filtered.length === 0 ? (
                  <p className="p-8 text-center text-sm text-[#334E88] sm:p-10">No bookings found.</p>
                ) : (
                  <>
                    {/* Mobile card layout */}
                    <div className="divide-y divide-[#BFDBFE] md:hidden">
                      {filtered.map((b) => (
                        <div key={b.id} className="flex flex-col gap-3 p-4">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-mono text-xs text-[#334E88] tabular-nums">{b.booking_code}</p>
                              <p className="font-bold text-[#0B1F52]">{b.hall?.name}</p>
                              <p className="text-xs text-[#334E88]">{b.event_title}</p>
                            </div>
                            <StatusBadge status={b.status} />
                          </div>
                          <div className="text-xs text-[#0B1F52]">
                            <p className="font-semibold">{b.department?.name || b.department?.code}</p>
                            <p className="text-[#334E88]">{b.contact_name}{b.faculty_id ? ` (${b.faculty_id})` : ''}</p>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="text-xs text-[#0B1F52] tabular-nums">
                              <span className="font-semibold">{formatDate(b.event_date)}</span>
                              <span className="mx-1.5 text-[#334E88]">•</span>
                              <span className="text-[#334E88]">{formatTime12h(b.start_time)} – {formatTime12h(b.end_time)}</span>
                            </div>
                            <Button variant="secondary" size="sm" className="min-h-9" onClick={() => setSelectedBooking(b)}>
                              <ClockCounterClockwise size={14} weight="bold" />
                              View Trail
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Tablet & Desktop table */}
                    <div className="hidden overflow-x-auto md:block">
                      <table className="min-w-full divide-y divide-[#BFDBFE] text-left text-sm">
                        <thead className="bg-[#EFF5FF] text-xs font-bold uppercase tracking-wider text-[#334E88]">
                          <tr>
                            <th className="px-4 py-3">Code</th>
                            <th className="px-4 py-3">Hall / Event</th>
                            <th className="px-4 py-3">Department / Faculty</th>
                            <th className="px-4 py-3">Date &amp; Time</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3 text-right">Audit</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EFF5FF]">
                          {filtered.map((b) => (
                            <tr key={b.id} className="hover:bg-[#F5F9FF]">
                              <td className="px-4 py-3 font-mono text-xs text-[#334E88] tabular-nums">{b.booking_code}</td>
                              <td className="px-4 py-3">
                                <p className="font-semibold text-[#0B1F52]">{b.hall?.name}</p>
                                <p className="text-xs text-[#334E88]">{b.event_title}</p>
                              </td>
                              <td className="px-4 py-3 text-[#0B1F52]">
                                <p className="font-medium">{b.department?.name || b.department?.code}</p>
                                <p className="text-xs text-[#334E88]">
                                  {b.contact_name}{b.faculty_id ? ` (${b.faculty_id})` : ''}
                                </p>
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap text-[#0B1F52] tabular-nums">
                                <div className="font-medium">{formatDate(b.event_date)}</div>
                                <div className="text-xs text-[#334E88]">
                                  {formatTime12h(b.start_time)} – {formatTime12h(b.end_time)}
                                </div>
                              </td>
                              <td className="px-4 py-3"><StatusBadge status={b.status} /></td>
                              <td className="px-4 py-3 text-right whitespace-nowrap">
                                <Button variant="ghost" size="sm" onClick={() => setSelectedBooking(b)}>
                                  <ClockCounterClockwise size={14} weight="bold" />
                                  View Trail
                                </Button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </Card>
            </div>
          </div>
        )}
      </section>

      <AuditDrawer booking={selectedBooking} onClose={() => setSelectedBooking(null)} />
    </div>
  )
}
