import { createClient } from "npm:@supabase/supabase-js@2.89.0";

// No permanent TURN secret is returned to browsers.
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
const json = (body: unknown, status = 200) => Response.json(body, { status, headers });
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  const jwt = req.headers.get("Authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!jwt) return json({ error: "Sign in to use screen sharing." }, 401);
  const body = await req.json().catch(() => null);
  const thread = body?.thread, connection = body?.connection;
  if (typeof thread !== "string" || !uuid.test(thread) ||
      typeof connection !== "string" || !uuid.test(connection)) {
    return json({ error: "Invalid live room." }, 400);
  }
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const key = Deno.env.get("SUPABASE_ANON_KEY");
    if (!url || !key) return json({ error: "Relay authentication unavailable." }, 503);
    const client = createClient(url, key, {
      global: { headers: { Authorization: "Bearer " + jwt } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: auth, error: authError } = await client.auth.getUser(jwt);
    if (authError || !auth.user) return json({ error: "Sign in to use screen sharing." }, 401);

    // Use the existing authenticated RPC; it checks active membership, blocking,
    // and that the connection belongs to this caller. Never expose poll results.
    const { data: room, error: roomError } = await client.rpc("chat_media_room", {
      p_thread: thread, p_action: "status",
    });
    if (roomError || room?.mode !== "live") return json({ error: "Active livestream required." }, 403);
    const { data: membership, error: memberError } = await client.rpc("chat_media_room", {
      p_thread: thread, p_action: "poll", p_connection: connection, p_cursor: 0,
    });
    if (memberError || !membership || !Array.isArray(membership.peers)) {
      return json({ error: "Join the live room first." }, 403);
    }
    const secret = Deno.env.get("WIRED_TURN_SHARED_SECRET");
    const host = Deno.env.get("WIRED_TURN_HOST");
    if (!secret || secret.length < 32 || !host || !/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/i.test(host)) {
      return json({ error: "Screen sharing relay has not been configured." }, 503);
    }
    // One fixed credential per user per five-minute bucket; expiry covers the
    // existing two-hour live room lifetime with a modest reconnection margin.
    const expires = Math.floor(Date.now() / 300000) * 300 + 3 * 3600;
    const username = expires + ":" + auth.user.id;
    const encoder = new TextEncoder();
    const signingKey = await crypto.subtle.importKey("raw", encoder.encode(secret),
      { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
    const signature = await crypto.subtle.sign("HMAC", signingKey, encoder.encode(username));
    const credential = btoa(String.fromCharCode(...new Uint8Array(signature)));
    return json({ expiresAt: expires, iceServers: [{
      urls: ["turn:" + host + ":3478?transport=udp",
             "turn:" + host + ":3478?transport=tcp",
             "turns:" + host + ":5349?transport=tcp"],
      username, credential,
    }] });
  } catch {
    return json({ error: "Could not prepare the screen sharing relay." }, 503);
  }
});
