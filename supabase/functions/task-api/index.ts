// @ts-nocheck
import { createClient } from "npm:@supabase/supabase-js@2";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5";

const FIREBASE_PROJECT_ID = "student-task-web-app";

// Google's public keys, used to check Firebase login tokens are genuine
const JWKS = createRemoteJWKSet(new URL(
  "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"
));

// Server-side client (service role = bypasses RLS, so WE must check ownership)
const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function reply(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// SECURITY CHECK 1: verify the Firebase token and get the user's UID
async function getUid(req: Request): Promise<string | null> {
  const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, JWKS, {
      issuer: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
      audience: FIREBASE_PROJECT_ID,
    });
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

// SECURITY CHECK 2: only return the task if this user owns it
async function getOwnedTask(taskId: unknown, uid: string) {
  if (typeof taskId !== "string" || !taskId.trim()) return null;
  const { data } = await supabase.from("tasks").select("*").eq("id", taskId).maybeSingle();
  if (!data || data.user_id !== uid) return null;
  return data;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const uid = await getUid(req);
  if (!uid) return reply(401, { error: "Please login first." });

  let body;
  try { body = await req.json(); } catch { return reply(400, { error: "Invalid request." }); }
  const { action, title, taskId } = body ?? {};

  // CREATE TASK
  if (action === "create") {
    if (typeof title !== "string" || !title.trim() || title.trim().length > 100) {
      return reply(400, { error: "Task title must contain 1-100 characters." });
    }
    const { data, error } = await supabase
      .from("tasks").insert({ user_id: uid, title: title.trim() })
      .select("id").single();
    if (error) return reply(500, { error: "Could not create task." });
    return reply(200, { success: true, message: "Task created successfully!", taskId: data.id });
  }

  // TOGGLE TASK STATUS
  if (action === "toggle") {
    const task = await getOwnedTask(taskId, uid);
    if (!task) return reply(404, { error: "Task not found." });
    const newStatus = !task.completed;
    const { error } = await supabase.from("tasks").update({ completed: newStatus }).eq("id", task.id);
    if (error) return reply(500, { error: "Could not update task." });
    return reply(200, { success: true, completed: newStatus });
  }

  // DELETE TASK
  if (action === "delete") {
    const task = await getOwnedTask(taskId, uid);
    if (!task) return reply(404, { error: "Task not found." });
    const { error } = await supabase.from("tasks").delete().eq("id", task.id);
    if (error) return reply(500, { error: "Could not delete task." });
    return reply(200, { success: true, message: "Task deleted successfully!" });
  }

  return reply(400, { error: "Unknown action." });
});