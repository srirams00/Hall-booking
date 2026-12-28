# SJC Hall Management System — Email Templates

Standalone, email-client-safe HTML templates (`table` layout, inline CSS, `600px` max width, hidden preheader, no JavaScript or remote fonts). Open either `.html` file directly in a browser to preview.

## Files
- `booking-request-letter.html` — Faculty booking receipt (*"Your hall booking request from the Department of `{{department_name}}` has been sent to the Principal for review."*) sent to `{{faculty_email}}` via `supabase/functions/send-booking-email` with `Reply-To: silvest43n85@gmail.com`. (No automatic email is sent to the Principal.)
- `booking-status-update.html` — Transactional update sent to the **Department & Faculty** on approval, decline, or reschedule request.

## Merge Variables
| Token | Example |
|-------|---------|
| `{{booking_code}}` | `BK-000012` |
| `{{department_name}}` | `Computer Science` |
| `{{event_title}}` | `National Seminar` |
| `{{hall_name}}` | `Board Room` |
| `{{event_date}}` | `29 Dec 2026` |
| `{{start_time}}` / `{{end_time}}` | `9:30 AM` / `12:30 PM` |
| `{{expected_audience}}` | `40` |
| `{{faculty_name}}` / `{{faculty_id}}` | `Dr. Kumar` / `FAC-102` |
| `{{faculty_email}}` / `{{faculty_phone}}` | `kumar@sjc.edu` / `9876543210` |
| `{{status_label}}` | `Approved` / `Declined` / `Action Needed` |
| `{{manager_note}}` | `Please move to 2:00 PM.` |
| `{{reviewer_name}}` | `Hall Manager` |
| `{{portal_url}}` | `https://your-portal-url/manager` |

> **Security note:** Always HTML-escape user-entered merge values (`department_name`, `event_title`, `manager_note`, `faculty_name`) before substituting them on the server (e.g., in a Resend Edge Function). Omit the reviewer-note row when `manager_note` is empty.
