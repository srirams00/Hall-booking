import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

function buildCorsHeaders(req: Request) {
  const allowedRaw = Deno.env.get("ALLOWED_ORIGINS")?.trim();
  let allowOrigin = "*";
  if (allowedRaw) {
    const allowed = allowedRaw.split(",").map((s) => s.trim()).filter(Boolean);
    const reqOrigin = req.headers.get("origin")?.trim() || "";
    allowOrigin = allowed.includes(reqOrigin) ? reqOrigin : allowed[0] || "*";
  }
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-request-id",
    "Access-Control-Expose-Headers": "x-request-id",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
}

const DEFAULT_REPLY_TO = "silvest43n85@gmail.com";
const DEFAULT_FROM = "SJC Hall Booking <onboarding@resend.dev>";

function makeResponder(requestId: string, startedAt: number, corsHeaders: Record<string, string>) {
  const log = (
    level: "info" | "warn" | "error",
    event: string,
    fields: Record<string, unknown> = {}
  ) => {
    console[level](
      JSON.stringify({
        ts: new Date().toISOString(),
        level,
        fn: "send-booking-email",
        requestId,
        event,
        durationMs: Date.now() - startedAt,
        ...fields,
      })
    );
  };

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json", "x-request-id": requestId },
    });

  return { log, json };
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDate(dateStr: string): string {
  const [y, m, d] = String(dateStr || "").slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return String(dateStr || "");
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatTime12h(timeStr: string): string {
  const match = String(timeStr || "").trim().match(/^(\d{2}):(\d{2})/);
  if (!match) return String(timeStr || "");
  const h24 = Number(match[1]);
  const mins = match[2];
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 || 12;
  return `${h12}:${mins} ${period}`;
}

Deno.serve(async (req: Request) => {
  const corsHeaders = buildCorsHeaders(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const requestId = req.headers.get("x-request-id")?.trim() || crypto.randomUUID();
  const { log, json } = makeResponder(requestId, Date.now(), corsHeaders);

  if (req.method !== "POST") {
    log("warn", "email_request_rejected", { reason: "method_not_allowed", status: 405 });
    return json({ error: "Method not allowed." }, 405);
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    log("warn", "email_request_rejected", { reason: "missing_auth", status: 401 });
    return json({ error: "Missing Authorization header." }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const resendApiKey = Deno.env.get("RESEND_API_KEY")?.trim();

  if (!resendApiKey) {
    log("error", "email_request_rejected", { reason: "missing_resend_api_key", status: 503 });
    return json({ error: "RESEND_API_KEY is not configured in Supabase Secrets." }, 503);
  }

  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const adminClient = createClient(supabaseUrl, serviceKey);

  const { data: userData, error: userErr } = await callerClient.auth.getUser();
  if (userErr || !userData?.user) {
    log("warn", "email_request_rejected", { reason: "unauthorized", status: 401 });
    return json({ error: "Unauthorized." }, 401);
  }

  let payload: Record<string, unknown>;
  try {
    payload = await req.json();
  } catch {
    log("warn", "email_request_rejected", { reason: "invalid_json", status: 400 });
    return json({ error: "Invalid JSON body." }, 400);
  }

  const bookingId = String(payload.bookingId || "").trim();
  const kind = String(payload.kind || "submitted").trim();
  if (!bookingId) {
    log("warn", "email_request_rejected", { reason: "missing_booking_id", kind, status: 400 });
    return json({ error: "bookingId is required." }, 400);
  }
  if (kind !== "submitted" && kind !== "status_update") {
    log("warn", "email_request_rejected", { reason: "invalid_kind", bookingId, kind, status: 400 });
    return json({ error: "Invalid email kind." }, 400);
  }

  const { data: booking, error: fetchErr } = await adminClient
    .from("bookings")
    .select(
      "id, booking_code, created_by, event_date, start_time, end_time, event_title, expected_audience, contact_name, faculty_id, contact_email, contact_phone, status, manager_note, decided_by, decided_at, hall:halls(name), department:departments(name)"
    )
    .eq("id", bookingId)
    .single();

  if (fetchErr || !booking) {
    log("warn", "email_request_rejected", { reason: "booking_not_found", bookingId, kind, status: 404 });
    return json({ error: "Booking not found." }, 404);
  }

  const { data: callerProfile, error: profileErr } = await adminClient
    .from("profiles")
    .select("role, display_name")
    .eq("id", userData.user.id)
    .maybeSingle();

  if (profileErr) {
    log("error", "email_request_failed", { stage: "load_caller_profile", bookingId, kind, errorCode: profileErr.code, status: 500 });
    return json({ error: "Unable to verify sender permissions." }, 500);
  }

  const isOwner = booking.created_by === userData.user.id;
  const isAdmin = callerProfile?.role === "manager" || callerProfile?.role === "principal";
  if (kind === "status_update" ? !isAdmin : !isOwner && !isAdmin) {
    log("warn", "email_request_rejected", { reason: "forbidden", bookingId, kind, status: 403 });
    return json({ error: "Forbidden." }, 403);
  }
  if (kind === "status_update") {
    if (
      booking.decided_by !== userData.user.id ||
      !["approved", "declined", "rescheduled"].includes(String(booking.status))
    ) {
      log("warn", "email_request_rejected", { reason: "ineligible_decision", bookingId, kind, bookingStatus: booking.status, status: 409 });
      return json({ error: "There is no eligible booking decision to notify." }, 409);
    }
    if (booking.status === "approved" && callerProfile?.role !== "principal") {
      log("warn", "email_request_rejected", { reason: "principal_required", bookingId, kind, status: 403 });
      return json({ error: "Only the Principal can send an approval notification." }, 403);
    }
  }

  const facultyEmail = String(booking.contact_email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(facultyEmail)) {
    log("warn", "email_request_rejected", { reason: "invalid_recipient_email", bookingId, kind, status: 400 });
    return json({ error: "Booking has no valid faculty email address." }, 400);
  }

  // Resend requires a verified custom domain in EMAIL_FROM to send as a non-resend.dev sender.
  // Gmail addresses cannot be used as From in Resend, so Reply-To routes responses to your inbox.
  const from = Deno.env.get("EMAIL_FROM")?.trim() || DEFAULT_FROM;
  const replyTo = Deno.env.get("REPLY_TO_EMAIL")?.trim() || DEFAULT_REPLY_TO;
  const origin = req.headers.get("origin")?.trim();
  const portalUrl = Deno.env.get("PORTAL_URL")?.trim() || (origin ? `${origin}/department` : "#");

  const departmentName = (booking.department as { name?: string } | null)?.name || "Department";
  const hallName = (booking.hall as { name?: string } | null)?.name || "Campus Hall";
  const eventDate = formatDate(booking.event_date);
  const startTime = formatTime12h(booking.start_time);
  const endTime = formatTime12h(booking.end_time);

  let subject: string;
  let text: string;
  let html: string;

  if (kind === "status_update") {
    const statusLabels: Record<string, string> = {
      approved: "Approved by Principal",
      declined: "Declined",
      rescheduled: "Date Change Requested",
      pending: "Pending Review",
      cancelled: "Cancelled",
    };
    const statusLabel = statusLabels[booking.status] || String(booking.status || "Updated");
    const reviewerName =
      callerProfile?.display_name?.trim() ||
      (callerProfile?.role === "principal" ? "Principal" : "Hall Manager");
    const managerNote = String(booking.manager_note || "").trim();

    subject = `Booking ${statusLabel}: ${booking.event_title} (${booking.booking_code})`;
    text = [
      `Your hall booking request (${booking.booking_code}) for the Department of ${departmentName} has been updated to ${statusLabel}.`,
      managerNote ? `Note from reviewer: ${managerNote}` : "",
      "",
      `Booking ID: ${booking.booking_code}`,
      `Venue / Hall: ${hallName}`,
      `Event: ${booking.event_title}`,
      `Date: ${eventDate}`,
      `Time: ${startTime} - ${endTime}`,
      `Updated by: ${reviewerName}`,
      "",
      `Open my bookings: ${portalUrl}`,
    ]
      .filter((line, idx, arr) => !(line === "" && arr[idx - 1] === ""))
      .join("\n");

    const noteBlock = managerNote
      ? `<tr><td style="padding:6px 28px 18px 28px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#FFFBEB;border:1px solid #FCD34D;border-radius:8px;"><tr><td style="padding:12px 14px;font-size:13px;line-height:1.55;color:#78350F;"><strong style="color:#92400E;">Note from reviewer:</strong> ${escapeHtml(managerNote)}</td></tr></table></td></tr>`
      : "";

    html = `<!doctype html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background-color:#F4F7FB;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0B1F52;">
<div style="display:none;font-size:1px;color:#F4F7FB;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">Your request for ${escapeHtml(hallName)} on ${escapeHtml(eventDate)} has been updated to ${escapeHtml(statusLabel)}.</div>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F4F7FB;padding:28px 12px;">
<tr><td align="center">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:100%;max-width:600px;background-color:#FFFFFF;border:1px solid #BFDBFE;border-radius:12px;overflow:hidden;">
<tr><td style="background-color:#1A5BFA;padding:22px 28px;color:#FFFFFF;">
<p style="margin:0;font-size:18px;font-weight:700;line-height:1.25;color:#FFFFFF;">St. Joseph&#8217;s College (Autonomous)</p>
<p style="margin:4px 0 0 0;font-size:13px;line-height:1.4;color:#FFFFFF;">Hall Management System &middot; Tiruchirappalli</p>
</td></tr>
<tr><td style="padding:30px 28px 16px 28px;">
<p style="margin:0 0 12px 0;"><span style="display:inline-block;background-color:#EFF5FF;border:1px solid #93C5FD;color:#0B1F52;font-size:12px;font-weight:700;padding:4px 10px;border-radius:999px;">${escapeHtml(statusLabel)}</span></p>
<h1 style="margin:0;font-size:21px;line-height:1.3;font-weight:700;color:#0B1F52;">${escapeHtml(booking.event_title)}</h1>
<p style="margin:10px 0 0 0;font-size:14px;line-height:1.6;color:#334E88;">Your hall booking request (<strong>${escapeHtml(booking.booking_code)}</strong>) for the Department of ${escapeHtml(departmentName)} has been updated to <strong>${escapeHtml(statusLabel)}</strong>.</p>
</td></tr>
${noteBlock}
<tr><td style="padding:0 28px 10px 28px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F5F9FF;border:1px solid #BFDBFE;border-radius:8px;">
<tr><td style="padding:10px 14px;font-size:13px;color:#334E88;border-bottom:1px solid #DBEAFE;width:40%;">Booking ID</td><td style="padding:10px 14px;font-size:13px;font-weight:700;color:#1A5BFA;border-bottom:1px solid #DBEAFE;text-align:right;font-family:ui-monospace,Consolas,monospace;">${escapeHtml(booking.booking_code)}</td></tr>
<tr><td style="padding:10px 14px;font-size:13px;color:#334E88;border-bottom:1px solid #DBEAFE;">Venue / Hall</td><td style="padding:10px 14px;font-size:13px;font-weight:600;color:#0B1F52;border-bottom:1px solid #DBEAFE;text-align:right;">${escapeHtml(hallName)}</td></tr>
<tr><td style="padding:10px 14px;font-size:13px;color:#334E88;border-bottom:1px solid #DBEAFE;">Date</td><td style="padding:10px 14px;font-size:13px;font-weight:600;color:#0B1F52;border-bottom:1px solid #DBEAFE;text-align:right;">${escapeHtml(eventDate)}</td></tr>
<tr><td style="padding:10px 14px;font-size:13px;color:#334E88;border-bottom:1px solid #DBEAFE;">Time</td><td style="padding:10px 14px;font-size:13px;font-weight:600;color:#0B1F52;border-bottom:1px solid #DBEAFE;text-align:right;">${escapeHtml(startTime)} &#8211; ${escapeHtml(endTime)}</td></tr>
<tr><td style="padding:10px 14px;font-size:13px;color:#334E88;">Updated by</td><td style="padding:10px 14px;font-size:13px;font-weight:600;color:#0B1F52;text-align:right;">${escapeHtml(reviewerName)}</td></tr>
</table>
</td></tr>
<tr><td align="center" style="padding:22px 28px 30px 28px;">
<a href="${escapeHtml(portalUrl)}" style="display:inline-block;background-color:#1A5BFA;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:600;padding:12px 24px;border-radius:8px;">Open my bookings</a>
</td></tr>
<tr><td style="background-color:#EFF5FF;border-top:1px solid #BFDBFE;padding:18px 28px;font-size:12px;line-height:1.55;color:#334E88;">
<p style="margin:0;">This is a transactional notification from the St. Joseph&#8217;s College Hall Management System regarding booking <strong>${escapeHtml(booking.booking_code)}</strong>.</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
  } else {
    const managerApprovedOnCreation = booking.status === "approved";
    const submissionMessage = managerApprovedOnCreation
      ? `Your booking for the Department of ${departmentName} has been confirmed by the Hall Manager.`
      : `Your hall booking request from the Department of ${departmentName} has been sent to the Hall Manager for review.`;
    subject = `${managerApprovedOnCreation ? "Booking Confirmed" : "Booking Request Submitted"}: ${booking.event_title} (${booking.booking_code})`;
    text = [
      submissionMessage,
      "",
      `Booking ID: ${booking.booking_code}`,
      `Venue / Hall: ${hallName}`,
      `Event: ${booking.event_title}`,
      `Date: ${eventDate}`,
      `Time: ${startTime} - ${endTime}`,
      `Expected audience: ${booking.expected_audience} guests`,
      `Faculty coordinator: ${booking.contact_name} (${booking.faculty_id})`,
      `Faculty phone: ${booking.contact_phone}`,
      "",
      `View My Bookings: ${portalUrl}`,
    ].join("\n");

    html = `<!doctype html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background-color:#F4F7FB;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0B1F52;">
<div style="display:none;font-size:1px;color:#F4F7FB;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">${escapeHtml(submissionMessage)}</div>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F4F7FB;padding:28px 12px;">
<tr><td align="center">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:100%;max-width:600px;background-color:#FFFFFF;border:1px solid #BFDBFE;border-radius:12px;overflow:hidden;">
<tr><td style="background-color:#1A5BFA;padding:22px 28px;color:#FFFFFF;">
<p style="margin:0;font-size:18px;font-weight:700;line-height:1.25;color:#FFFFFF;">St. Joseph&#8217;s College (Autonomous)</p>
<p style="margin:4px 0 0 0;font-size:13px;line-height:1.4;color:#FFFFFF;">Hall Management System &middot; Tiruchirappalli</p>
</td></tr>
<tr><td style="padding:30px 28px 18px 28px;">
<h1 style="margin:0;font-size:20px;line-height:1.3;font-weight:700;color:#0B1F52;">${managerApprovedOnCreation ? "Booking Confirmed" : "Booking Request Submitted"}</h1>
<p style="margin:12px 0 0 0;font-size:15px;line-height:1.6;color:#334E88;">${escapeHtml(submissionMessage)}</p>
</td></tr>
<tr><td style="padding:0 28px 10px 28px;">
<p style="margin:0 0 10px 0;font-size:13px;font-weight:700;color:#0B1F52;">Booking reference</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F5F9FF;border:1px solid #BFDBFE;border-radius:8px;">
<tr><td style="padding:10px 14px;font-size:13px;color:#334E88;border-bottom:1px solid #DBEAFE;width:40%;">Booking ID</td><td style="padding:10px 14px;font-size:13px;font-weight:700;color:#1A5BFA;border-bottom:1px solid #DBEAFE;text-align:right;font-family:ui-monospace,Consolas,monospace;">${escapeHtml(booking.booking_code)}</td></tr>
<tr><td style="padding:10px 14px;font-size:13px;color:#334E88;border-bottom:1px solid #DBEAFE;">Venue / Hall</td><td style="padding:10px 14px;font-size:13px;font-weight:600;color:#0B1F52;border-bottom:1px solid #DBEAFE;text-align:right;">${escapeHtml(hallName)}</td></tr>
<tr><td style="padding:10px 14px;font-size:13px;color:#334E88;border-bottom:1px solid #DBEAFE;">Event</td><td style="padding:10px 14px;font-size:13px;font-weight:600;color:#0B1F52;border-bottom:1px solid #DBEAFE;text-align:right;">${escapeHtml(booking.event_title)}</td></tr>
<tr><td style="padding:10px 14px;font-size:13px;color:#334E88;border-bottom:1px solid #DBEAFE;">Date</td><td style="padding:10px 14px;font-size:13px;font-weight:600;color:#0B1F52;border-bottom:1px solid #DBEAFE;text-align:right;">${escapeHtml(eventDate)}</td></tr>
<tr><td style="padding:10px 14px;font-size:13px;color:#334E88;border-bottom:1px solid #DBEAFE;">Time</td><td style="padding:10px 14px;font-size:13px;font-weight:600;color:#0B1F52;border-bottom:1px solid #DBEAFE;text-align:right;">${escapeHtml(startTime)} &#8211; ${escapeHtml(endTime)}</td></tr>
<tr><td style="padding:10px 14px;font-size:13px;color:#334E88;border-bottom:1px solid #DBEAFE;">Expected audience</td><td style="padding:10px 14px;font-size:13px;font-weight:600;color:#0B1F52;border-bottom:1px solid #DBEAFE;text-align:right;">${escapeHtml(booking.expected_audience)} guests</td></tr>
<tr><td style="padding:10px 14px;font-size:13px;color:#334E88;border-bottom:1px solid #DBEAFE;">Faculty coordinator</td><td style="padding:10px 14px;font-size:13px;font-weight:600;color:#0B1F52;border-bottom:1px solid #DBEAFE;text-align:right;">${escapeHtml(booking.contact_name)} (${escapeHtml(booking.faculty_id)})</td></tr>
<tr><td style="padding:10px 14px;font-size:13px;color:#334E88;">Faculty phone</td><td style="padding:10px 14px;font-size:13px;font-weight:600;color:#0B1F52;text-align:right;">${escapeHtml(booking.contact_phone)}</td></tr>
</table>
</td></tr>
<tr><td align="center" style="padding:22px 28px 30px 28px;">
<a href="${escapeHtml(portalUrl)}" style="display:inline-block;background-color:#1A5BFA;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:600;padding:12px 24px;border-radius:8px;">View My Bookings</a>
</td></tr>
<tr><td style="background-color:#EFF5FF;border-top:1px solid #BFDBFE;padding:18px 28px;font-size:12px;line-height:1.55;color:#334E88;">
<p style="margin:0;">This notification was sent to <strong>${escapeHtml(facultyEmail)}</strong> regarding booking <strong>${escapeHtml(booking.booking_code)}</strong>. Reply to this email if you need help from the Hall Manager office.</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
  }

  const idempotencyKey =
    kind === "status_update"
      ? `booking-status/${booking.id}/${booking.status}/${booking.decided_at || "manual"}`
      : `booking-submitted/${booking.id}`;

  const providerStartedAt = Date.now();
  const resendRes = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey.slice(0, 256),
    },
    body: JSON.stringify({
      from,
      to: [facultyEmail],
      reply_to: replyTo,
      subject,
      html,
      text,
    }),
  });
  const providerDurationMs = Date.now() - providerStartedAt;

  const resendData = await resendRes.json().catch(() => ({}));
  if (!resendRes.ok) {
    log("error", "email_provider_failed", {
      provider: "resend",
      bookingId: booking.id,
      bookingCode: booking.booking_code,
      kind,
      providerStatus: resendRes.status,
      providerDurationMs,
      errorName: typeof resendData?.name === "string" ? resendData.name : undefined,
      status: 502,
    });
    return json({ error: resendData?.message || "Failed to send email via Resend." }, 502);
  }

  log("info", "email_sent", {
    provider: "resend",
    bookingId: booking.id,
    bookingCode: booking.booking_code,
    kind,
    providerStatus: resendRes.status,
    providerDurationMs,
    messageId: resendData?.id,
    status: 200,
  });
  return json({ sent: true, id: resendData?.id, recipient: facultyEmail });
});
