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
        fn: "manage-department",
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

Deno.serve(async (req: Request) => {
  const corsHeaders = buildCorsHeaders(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const requestId = req.headers.get("x-request-id")?.trim() || crypto.randomUUID();
  const { log, json } = makeResponder(requestId, Date.now(), corsHeaders);

  if (req.method !== "POST") {
    log("warn", "department_request_rejected", { reason: "method_not_allowed", status: 405 });
    return json({ error: "Method not allowed." }, 405);
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    log("warn", "department_request_rejected", { reason: "missing_auth", status: 401 });
    return json({ error: "Missing Authorization header." }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const adminClient = createClient(supabaseUrl, serviceKey);

  const { data: userData, error: userErr } = await callerClient.auth.getUser();
  if (userErr || !userData?.user) {
    log("warn", "department_request_rejected", { reason: "unauthorized", status: 401 });
    return json({ error: "Unauthorized." }, 401);
  }

  const { data: callerProfile } = await adminClient
    .from("profiles")
    .select("role")
    .eq("id", userData.user.id)
    .single();

  if (callerProfile?.role !== "manager") {
    log("warn", "department_request_rejected", { reason: "forbidden", status: 403 });
    return json({ error: "Only the Manager can manage departments." }, 403);
  }

  let payload: Record<string, unknown>;
  try {
    payload = await req.json();
  } catch {
    log("warn", "department_request_rejected", { reason: "invalid_json", status: 400 });
    return json({ error: "Invalid JSON body." }, 400);
  }

  const action = String(payload.action || "");
  const code = String(payload.code || "").trim().toUpperCase();
  const name = String(payload.name || "").trim();
  const email = String(payload.email || "").trim().toLowerCase();
  const password = String(payload.password || "");
  const id = String(payload.id || "").trim();

  if (action === "create") {
    if (!code || !/^[A-Z0-9_-]{2,12}$/.test(code)) {
      log("warn", "department_action_rejected", { action, reason: "invalid_code", status: 400 });
      return json({ error: "ID Code must be 2–12 letters, numbers, hyphens, or underscores." }, 400);
    }
    if (!name) {
      log("warn", "department_action_rejected", { action, reason: "missing_name", status: 400 });
      return json({ error: "Department name is required." }, 400);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      log("warn", "department_action_rejected", { action, reason: "invalid_email", status: 400 });
      return json({ error: "Enter a valid email address." }, 400);
    }
    if (password.length < 8) {
      log("warn", "department_action_rejected", { action, reason: "weak_password", status: 400 });
      return json({ error: "Password must be at least 8 characters." }, 400);
    }

    const { data: dept, error: deptErr } = await adminClient
      .from("departments")
      .insert({ code, name })
      .select()
      .single();
    if (deptErr) {
      log("error", "department_action_failed", { action, stage: "insert_department", errorCode: deptErr.code, status: 400 });
      return json({ error: deptErr.message }, 400);
    }

    const { data: authRes, error: authErr } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: name },
    });
    if (authErr || !authRes?.user) {
      await adminClient.from("departments").delete().eq("id", dept.id);
      log("error", "department_action_failed", { action, stage: "create_auth_user", departmentId: dept.id, errorCode: authErr?.code, status: 400 });
      return json({ error: authErr?.message || "Failed to create login account." }, 400);
    }

    const { error: profErr } = await adminClient.from("profiles").insert({
      id: authRes.user.id,
      role: "department",
      display_name: name,
      department_id: dept.id,
      email,
    });
    if (profErr) {
      await adminClient.auth.admin.deleteUser(authRes.user.id);
      await adminClient.from("departments").delete().eq("id", dept.id);
      log("error", "department_action_failed", { action, stage: "insert_profile", departmentId: dept.id, errorCode: profErr.code, status: 400 });
      return json({ error: profErr.message }, 400);
    }

    log("info", "department_action_succeeded", { action, departmentId: dept.id, code, status: 200 });
    return json({ department: dept, email });
  }

  if (action === "update") {
    if (!id) {
      log("warn", "department_action_rejected", { action, reason: "missing_id", status: 400 });
      return json({ error: "Department ID is required." }, 400);
    }
    if (!code || !/^[A-Z0-9_-]{2,12}$/.test(code)) {
      log("warn", "department_action_rejected", { action, departmentId: id, reason: "invalid_code", status: 400 });
      return json({ error: "ID Code must be 2–12 letters, numbers, hyphens, or underscores." }, 400);
    }
    if (!name) {
      log("warn", "department_action_rejected", { action, departmentId: id, reason: "missing_name", status: 400 });
      return json({ error: "Department name is required." }, 400);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      log("warn", "department_action_rejected", { action, departmentId: id, reason: "invalid_email", status: 400 });
      return json({ error: "Enter a valid email address." }, 400);
    }
    if (password && password.length < 8) {
      log("warn", "department_action_rejected", { action, departmentId: id, reason: "weak_password", status: 400 });
      return json({ error: "New password must be at least 8 characters." }, 400);
    }

    const { data: dept, error: deptErr } = await adminClient
      .from("departments")
      .update({ code, name })
      .eq("id", id)
      .select()
      .single();
    if (deptErr) {
      log("error", "department_action_failed", { action, stage: "update_department", departmentId: id, errorCode: deptErr.code, status: 400 });
      return json({ error: deptErr.message }, 400);
    }

    const { data: profile } = await adminClient
      .from("profiles")
      .select("id")
      .eq("department_id", id)
      .eq("role", "department")
      .maybeSingle();

    if (profile?.id) {
      const updatePayload: Record<string, unknown> = {
        email,
        email_confirm: true,
        user_metadata: { display_name: name },
      };
      if (password) updatePayload.password = password;

      const { error: authErr } = await adminClient.auth.admin.updateUserById(profile.id, updatePayload);
      if (authErr) {
        log("error", "department_action_failed", { action, stage: "update_auth_user", departmentId: id, errorCode: authErr.code, status: 400 });
        return json({ error: authErr.message }, 400);
      }

      await adminClient
        .from("profiles")
        .update({ email, display_name: name })
        .eq("id", profile.id);
    } else if (password) {
      const { data: authRes, error: authErr } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { display_name: name },
      });
      if (authErr || !authRes?.user) {
        log("error", "department_action_failed", { action, stage: "create_missing_auth_user", departmentId: id, errorCode: authErr?.code, status: 400 });
        return json({ error: authErr?.message || "Failed to create login account." }, 400);
      }
      await adminClient.from("profiles").insert({
        id: authRes.user.id,
        role: "department",
        display_name: name,
        department_id: id,
        email,
      });
    } else {
      log("warn", "department_action_rejected", { action, departmentId: id, reason: "missing_password_for_new_login", status: 400 });
      return json({ error: "This department has no login yet — enter a password (8+ chars) to create one." }, 400);
    }

    log("info", "department_action_succeeded", { action, departmentId: dept.id, code, status: 200 });
    return json({ department: dept, email });
  }

  if (action === "delete") {
    if (!id) {
      log("warn", "department_action_rejected", { action, reason: "missing_id", status: 400 });
      return json({ error: "Department ID is required." }, 400);
    }

    const { count } = await adminClient
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .eq("department_id", id);

    if ((count || 0) > 0) {
      log("warn", "department_action_rejected", { action, departmentId: id, reason: "has_bookings", bookingCount: count, status: 409 });
      return json({ error: `Cannot delete: this department has ${count} booking record(s).` }, 409);
    }

    const { data: profiles } = await adminClient
      .from("profiles")
      .select("id")
      .eq("department_id", id)
      .eq("role", "department");

    for (const p of profiles || []) {
      await adminClient.auth.admin.deleteUser(p.id);
    }

    const { error: delErr } = await adminClient.from("departments").delete().eq("id", id);
    if (delErr) {
      log("error", "department_action_failed", { action, stage: "delete_department", departmentId: id, errorCode: delErr.code, status: 400 });
      return json({ error: delErr.message }, 400);
    }

    log("info", "department_action_succeeded", { action, departmentId: id, status: 200 });
    return json({ deleted: true, id });
  }

  log("warn", "department_action_rejected", { action, reason: "unknown_action", status: 400 });
  return json({ error: `Unknown action: ${action}` }, 400);
});
