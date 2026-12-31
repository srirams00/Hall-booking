import { useEffect, useState } from 'react'
import { FilePdf } from '@phosphor-icons/react'
import { supabase } from '../lib/supabase'
import { Sheet } from './ui/dialog'
import { Button } from './ui/button'
import { Skeleton, Spinner } from './ui/primitives'
import { formatDate, formatTime12h } from '../utils/bookingUtils'

export default function AuditDrawer({ booking, onClose, onDownloadPdf, downloadingPdf = false }) {
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!booking || !supabase) return
    let active = true
    supabase
      .from('booking_events')
      .select('id, action, note, metadata, created_at, actor:profiles(display_name, role)')
      .eq('booking_id', booking.id)
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        if (!active) return
        setEvents(data || [])
        setLoading(false)
      })
    return () => { active = false }
  }, [booking])

  return (
    <Sheet
      open={Boolean(booking)}
      onClose={onClose}
      subtitle={booking?.booking_code}
      title={booking?.event_title || 'Booking Details'}
    >
      {booking && (
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-1.5 break-words rounded-2xl border border-[#BFDBFE] bg-[#EFF5FF] p-4 text-sm text-[#0B1F52]">
            <p><strong className="font-semibold">Hall:</strong> {booking.hall?.name}</p>
            <p><strong className="font-semibold">Department:</strong> {booking.department?.name}</p>
            <p className="tabular-nums"><strong className="font-semibold">Date:</strong> {formatDate(booking.event_date)}</p>
            <p className="tabular-nums">
              <strong className="font-semibold">Time:</strong> {formatTime12h(booking.start_time)} – {formatTime12h(booking.end_time)}
            </p>
            <p className="tabular-nums"><strong className="font-semibold">Audience:</strong> {booking.expected_audience}</p>
            <div className="mt-1.5 flex flex-col gap-1 border-t border-[#BFDBFE] pt-2">
              <p><strong className="font-semibold">Faculty:</strong> {booking.contact_name}{booking.faculty_id ? ` (${booking.faculty_id})` : ''}</p>
              {booking.contact_email && <p className="break-all"><strong className="font-semibold">Email:</strong> {booking.contact_email}</p>}
              <p className="tabular-nums"><strong className="font-semibold">Phone:</strong> {booking.contact_phone}</p>
            </div>
            {booking.manager_note && (
              <p className="mt-1.5 border-t border-[#BFDBFE] pt-2">
                <strong className="font-semibold">Manager note:</strong> {booking.manager_note}
              </p>
            )}
            {onDownloadPdf && (
              <div className="mt-2 border-t border-[#BFDBFE] pt-3">
                <Button
                  variant="secondary"
                  size="sm"
                  className="w-full sm:w-auto"
                  disabled={downloadingPdf}
                  onClick={() => onDownloadPdf(booking)}
                >
                  {downloadingPdf ? <Spinner className="size-3.5" /> : <FilePdf size={15} weight="bold" />}
                  {downloadingPdf ? 'Preparing PDF…' : 'Download Permission Letter PDF'}
                </Button>
              </div>
            )}
          </div>

          <div>
            <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#334E88]">
              Audit History
            </h4>
            {loading ? (
              <div className="flex flex-col gap-4 border-l-2 border-[#BFDBFE] pl-4" aria-busy="true">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="relative flex flex-col gap-1.5">
                    <span className="absolute -left-[21px] top-1.5 size-2.5 rounded-full bg-[#BFDBFE]" />
                    <Skeleton className="h-4 w-24 rounded" />
                    <Skeleton className="h-3.5 w-48 max-w-full rounded" />
                    <Skeleton className="h-3 w-32 rounded" />
                  </div>
                ))}
              </div>
            ) : events.length === 0 ? (
              <p className="text-sm text-[#334E88]">No events recorded yet.</p>
            ) : (
              <ol className="fade-in flex flex-col gap-4 border-l-2 border-[#BFDBFE] pl-4">
                {events.map((ev) => (
                  <li key={ev.id} className="relative flex flex-col gap-0.5">
                    <span className="absolute -left-[21px] top-1.5 size-2.5 rounded-full bg-[#1A5BFA]" />
                    <p className="text-sm font-bold capitalize text-[#0B1F52]">
                      {ev.action === 'forwarded' ? 'Forwarded to Principal' : ev.action}
                    </p>
                    {ev.note && <p className="text-sm text-[#334E88]">{ev.note}</p>}
                    {(ev.action === 'rescheduled' || ev.action === 'resubmitted') && ev.metadata?.previous_date && (
                      <p className="text-xs font-medium text-[#1A5BFA] tabular-nums">
                        Moved from {formatDate(ev.metadata.previous_date)} ({formatTime12h(ev.metadata.previous_start_time)}–{formatTime12h(ev.metadata.previous_end_time)})
                        {' '}to {formatDate(ev.metadata.new_date)} ({formatTime12h(ev.metadata.new_start_time)}–{formatTime12h(ev.metadata.new_end_time)})
                      </p>
                    )}
                    <p className="text-xs text-[#334E88]/75 tabular-nums">
                      {ev.actor?.display_name || 'System'} • {new Date(ev.created_at).toLocaleString()}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      )}
    </Sheet>
  )
}
