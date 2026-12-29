import { supabase } from './supabase'

export async function sendBookingEmail({ bookingId, kind = 'submitted' }) {
  if (!supabase || !bookingId) {
    return { ok: false, error: 'Email service is not available.' }
  }
  try {
    const { data, error } = await supabase.functions.invoke('send-booking-email', {
      body: { bookingId, kind },
    })
    if (error) {
      let message = error.message || 'Failed to send email notification.'
      if (error.context && typeof error.context.json === 'function') {
        const body = await error.context.json().catch(() => null)
        if (body?.error) message = body.error
      }
      return { ok: false, error: message }
    }
    if (data?.error) {
      return { ok: false, error: data.error }
    }
    return { ok: true, data }
  } catch (err) {
    return { ok: false, error: err?.message || 'Failed to send email notification.' }
  }
}
