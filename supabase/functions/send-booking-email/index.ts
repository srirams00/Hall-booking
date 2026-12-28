import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const DEFAULT_RECIPIENTS = ["silvest43n85@gmail.com"];
const DEFAULT_FROM = "SJC Hall Booking <onboarding@resend.dev>";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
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
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "Missing Authorization header." }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const resendApiKey = Deno.env.get("RESEND_API_KEY")?.trim();

  if (!resendApiKey) {
    return json({ error: "RESEND_API_KEY is not configured in Supabase Secrets." }, 503);
  }

  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const adminClient = createClient(supabaseUrl, serviceKey);

  const { data: userData, error: userErr } = await callerClient.auth.getUser();
  if (userErr || !userData?.user) return json({ error: "Unauthorized." }, 401);

  let payload: Record<string, unknown>;
  try {
    payload = await req.json();
  } catch {
    return json({ error: "Invalid JSON body." }, 400);
  }

  const bookingId = String(payload.bookingId || "").trim();
  if (!bookingId) return json({ error: "bookingId is required." }, 400);

  const { data: booking, error: fetchErr } = await adminClient
    .from("bookings")
    .select(
      "id, booking_code, created_by, event_date, start_time, end_time, event_title, expected_audience, contact_name, faculty_id, contact_email, contact_phone, status, hall:halls(name), department:departments(name)"
    )
    .eq("id", bookingId)
    .single();

  if (fetchErr || !booking) return json({ error: "Booking not found." }, 404);

  const { data: callerProfile } = await adminClient
    .from("profiles")
    .select("role")
    .eq("id", userData.user.id)
    .maybeSingle();

  const isOwner = booking.created_by === userData.user.id;
  const isAdmin = callerProfile?.role === "manager" || callerProfile?.role === "principal";
  if (!isOwner && !isAdmin) {
    return json({ error: "Forbidden." }, 403);
  }

  const recipientsRaw = Deno.env.get("BOOKING_ALERT_EMAILS")?.trim();
  const recipients = recipientsRaw
    ? recipientsRaw.split(",").map((e) => e.trim()).filter(Boolean)
    : DEFAULT_RECIPIENTS;
  const from = Deno.env.get("EMAIL_FROM")?.trim() || DEFAULT_FROM;
  const origin = req.headers.get("origin")?.trim();
  const portalUrl = Deno.env.get("PORTAL_URL")?.trim() || (origin ? `${origin}/login` : "#");

  const departmentName = (booking.department as { name?: string } | null)?.name || "Department";
  const hallName = (booking.hall as { name?: string } | null)?.name || "Campus Hall";
  const eventDate = formatDate(booking.event_date);
  const startTime = formatTime12h(booking.start_time);
  const endTime = formatTime12h(booking.end_time);

  const subject = `New Hall Booking Request: ${departmentName} (${booking.booking_code})`;
  const text = [
    `A hall booking request has been submitted by the Department of ${departmentName}.`,
    "",
    `Booking ID: ${booking.booking_code}`,
    `Venue / Hall: ${hallName}`,
    `Event: ${booking.event_title}`,
    `Date: ${eventDate}`,
    `Time: ${startTime} - ${endTime}`,
    `Expected audience: ${booking.expected_audience} guests`,
    `Faculty coordinator: ${booking.contact_name} (${booking.faculty_id})`,
    `Faculty email: ${booking.contact_email}`,
    `Faculty phone: ${booking.contact_phone}`,
    "",
    `Admin Login Portal: ${portalUrl}`,
  ].join("\n");

  const html = `<!doctype html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background-color:#F4F7FB;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0B1F52;">
<div style="display:none;font-size:1px;color:#F4F7FB;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">A hall booking request has been submitted by the Department of ${escapeHtml(departmentName)} (${escapeHtml(booking.booking_code)}).</div>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F4F7FB;padding:28px 12px;">
<tr><td align="center">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:100%;max-width:600px;background-color:#FFFFFF;border:1px solid #BFDBFE;border-radius:12px;overflow:hidden;">
<tr><td style="background-color:#1A5BFA;padding:22px 28px;color:#FFFFFF;">
<p style="margin:0;font-size:18px;font-weight:700;line-height:1.25;color:#FFFFFF;">St. Joseph&#8217;s College (Autonomous)</p>
<p style="margin:4px 0 0 0;font-size:13px;line-height:1.4;color:#FFFFFF;">Hall Management System &middot; Tiruchirappalli</p>
</td></tr>
<tr><td style="padding:30px 28px 18px 28px;">
<h1 style="margin:0;font-size:20px;line-height:1.3;font-weight:700;color:#0B1F52;">New Hall Booking Request</h1>
<p style="margin:12px 0 0 0;font-size:15px;line-height:1.6;color:#334E88;">A hall booking request has been submitted by the <strong style="color:#0B1F52;">Department of ${escapeHtml(departmentName)}</strong>.</p>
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
<tr><td style="padding:10px 14px;font-size:13px;color:#334E88;border-bottom:1px solid #DBEAFE;">Faculty email</td><td style="padding:10px 14px;font-size:13px;color:#0B1F52;border-bottom:1px solid #DBEAFE;text-align:right;"><a href="mailto:${escapeHtml(booking.contact_email)}" style="color:#1A5BFA;text-decoration:none;">${escapeHtml(booking.contact_email)}</a></td></tr>
<tr><td style="padding:10px 14px;font-size:13px;color:#334E88;">Faculty phone</td><td style="padding:10px 14px;font-size:13px;font-weight:600;color:#0B1F52;text-align:right;">${escapeHtml(booking.contact_phone)}</td></tr>
</table>
</td></tr>
<tr><td align="center" style="padding:22px 28px 30px 28px;">
<a href="${escapeHtml(portalUrl)}" style="display:inline-block;background-color:#1A5BFA;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:600;padding:12px 24px;border-radius:8px;">Open Admin Login Portal</a>
</td></tr>
<tr><td style="background-color:#EFF5FF;border-top:1px solid #BFDBFE;padding:18px 28px;font-size:12px;line-height:1.55;color:#334E88;">
<p style="margin:0;">This is a transactional notification from the St. Joseph&#8217;s College Hall Management System regarding booking <strong>${escapeHtml(booking.booking_code)}</strong>. Reply directly to this email to reach the faculty coordinator.</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  const resendRes = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: recipients,
      reply_to: booking.contact_email,
      subject,
      html,
      text,
    }),
  });

  const resendData = await resendRes.json().catch(() => ({}));
  if (!resendRes.ok) {
    return json({ error: resendData?.message || "Failed to send email via Resend." }, 502);
  }

  return json({ sent: true, id: resendData?.id, recipientsCount: recipients.length });
});
