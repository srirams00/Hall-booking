import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "Missing Authorization header." }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const adminClient = createClient(supabaseUrl, serviceKey);

  const { data: userData, error: userErr } = await callerClient.auth.getUser();
  if (userErr || !userData?.user) return json({ error: "Unauthorized." }, 401);

  const { data: callerProfile } = await adminClient
    .from("profiles")
    .select("role")
    .eq("id", userData.user.id)
    .single();

  if (callerProfile?.role !== "manager") {
    return json({ error: "Only the Manager can manage departments." }, 403);
  }

  let payload: Record<string, unknown>;
  try {
    payload = await req.json();
  } catch {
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
      return json({ error: "ID Code must be 2–12 letters, numbers, hyphens, or underscores." }, 400);
    }
    if (!name) return json({ error: "Department name is required." }, 400);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return json({ error: "Enter a valid email address." }, 400);
    }
    if (password.length < 8) {
      return json({ error: "Password must be at least 8 characters." }, 400);
    }

    const { data: dept, error: deptErr } = await adminClient
      .from("departments")
      .insert({ code, name })
      .select()
      .single();
    if (deptErr) return json({ error: deptErr.message }, 400);

    const { data: authRes, error: authErr } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: name },
    });
    if (authErr || !authRes?.user) {
      await adminClient.from("departments").delete().eq("id", dept.id);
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
      return json({ error: profErr.message }, 400);
    }

    return json({ department: dept, email });
  }

  if (action === "update") {
    if (!id) return json({ error: "Department ID is required." }, 400);
    if (!code || !/^[A-Z0-9_-]{2,12}$/.test(code)) {
      return json({ error: "ID Code must be 2–12 letters, numbers, hyphens, or underscores." }, 400);
    }
    if (!name) return json({ error: "Department name is required." }, 400);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return json({ error: "Enter a valid email address." }, 400);
    }
    if (password && password.length < 8) {
      return json({ error: "New password must be at least 8 characters." }, 400);
    }

    const { data: dept, error: deptErr } = await adminClient
      .from("departments")
      .update({ code, name })
      .eq("id", id)
      .select()
      .single();
    if (deptErr) return json({ error: deptErr.message }, 400);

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
      if (authErr) return json({ error: authErr.message }, 400);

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
      return json({ error: "This department has no login yet — enter a password (8+ chars) to create one." }, 400);
    }

    return json({ department: dept, email });
  }

  if (action === "delete") {
    if (!id) return json({ error: "Department ID is required." }, 400);

    const { count } = await adminClient
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .eq("department_id", id);

    if ((count || 0) > 0) {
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
    if (delErr) return json({ error: delErr.message }, 400);

    return json({ deleted: true, id });
  }

  return json({ error: `Unknown action: ${action}` }, 400);
});
