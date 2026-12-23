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

// Conservative issuance threshold, not an invoice cap. Analytics can lag.
const STOP_BYTES = 800_000_000_000;
async function turnUsage() {
  const account = Deno.env.get("WIRED_CF_ACCOUNT_ID");
  const token = Deno.env.get("WIRED_CF_ANALYTICS_TOKEN");
  if (!account || !/^[a-f0-9]{32}$/i.test(account) || !token) throw new Error("Analytics not configured.");
  const now = new Date();
  const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString().slice(0, 10);
  const to = now.toISOString().slice(0, 10);
  // Aggregate across every TURN key in the account; do not group by user or key.
  const query = `{ viewer { accounts(filter: { accountTag: "${account}" }) {
    callsTurnUsageAdaptiveGroups(limit: 1, filter: { date_geq: "${from}", date_leq: "${to}" }) {
      sum { egressBytes }
    }
  } } }`;
  const response = await fetch("https://api.cloudflare.com/client/v4/graphql", {
    method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ query }), signal: AbortSignal.timeout(6000), redirect: "error",
  });
  if (!response.ok) throw new Error("Analytics request failed.");
  const data = await response.json();
  const accounts = data?.data?.viewer?.accounts;
  const groups = accounts?.[0]?.callsTurnUsageAdaptiveGroups;
  // An empty or malformed result is not proof of zero traffic.
  if (data?.errors?.length || !Array.isArray(accounts) || accounts.length !== 1 ||
      !Array.isArray(groups) || groups.length !== 1) throw new Error("Analytics unavailable.");
  const bytes = groups[0]?.sum?.egressBytes;
  if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes < 0) throw new Error("Invalid usage.");
  return { bytes, thresholdBytes: STOP_BYTES, from, to, checkedAt: new Date().toISOString(), blocked: bytes >= STOP_BYTES };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  const jwt = req.headers.get("Authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!jwt) return json({ error: "Sign in to use screen sharing." }, 401);
  const body = await req.json().catch(() => null);
  const thread = body?.thread, connection = body?.connection;
  const staffUsage = body?.action === "usage";
  if (!staffUsage && (typeof thread !== "string" || !uuid.test(thread) ||
      typeof connection !== "string" || !uuid.test(connection))) {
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

    if (staffUsage) {
      const { data: staff, error: staffError } = await client.rpc("is_wired_staff");
      if (staffError || staff !== true) return json({ error: "Staff access required." }, 403);
      const enabled = Deno.env.get("WIRED_TURN_ENABLED") === "true";
      const provider = Deno.env.get("WIRED_TURN_PROVIDER") ?? "coturn";
      const budgetVerified = Deno.env.get("WIRED_CF_TURN_BUDGET_VERIFIED") === "true";
      try {
        const usage = await turnUsage();
        return json({ enabled, provider, budgetVerified, usage, thresholdBytes: STOP_BYTES });
      } catch {
        return json({ enabled, provider, budgetVerified, usage: null, thresholdBytes: STOP_BYTES });
      }
    }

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
    // Disabled unless the operator has explicitly enabled the chosen provider.
    // This switch is NOT a billing cap: previously issued credentials can persist.
    if (Deno.env.get("WIRED_TURN_ENABLED") !== "true") {
      return json({ error: "Screen sharing relay is disabled." }, 503);
    }
    const provider = Deno.env.get("WIRED_TURN_PROVIDER") ?? "coturn";
    if (provider === "cloudflare") {
      // No paid usage approved: do not activate Cloudflare until an independently
      // verified account-wide spending safeguard is in place.
      if (Deno.env.get("WIRED_CF_TURN_BUDGET_VERIFIED") !== "true") {
        return json({ error: "Cloudflare relay spending safeguard is not verified." }, 503);
      }
      const keyId = Deno.env.get("WIRED_CF_TURN_KEY_ID");
      const keySecret = Deno.env.get("WIRED_CF_TURN_KEY_SECRET");
      if (!keyId || !/^[a-zA-Z0-9_-]{1,128}$/.test(keyId) || !keySecret) {
        return json({ error: "Cloudflare relay is not configured." }, 503);
      }
      const usage = await turnUsage().catch(() => null);
      if (!usage || usage.blocked) return json({ error: "Screen sharing relay usage limit reached or usage unavailable." }, 503);
      const ttl = 3 * 3600;
      const response = await fetch(
        "https://rtc.live.cloudflare.com/v1/turn/keys/" + keyId + "/credentials/generate-ice-servers",
        {
          method: "POST",
          headers: { Authorization: "Bearer " + keySecret, "Content-Type": "application/json" },
          body: JSON.stringify({ ttl, customIdentifier: "wired-screen-economy" }),
          signal: AbortSignal.timeout(6000),
          redirect: "error",
        },
      );
      if (!response.ok) return json({ error: "Cloudflare relay unavailable." }, 503);
      const result = await response.json();
      // Cloudflare supplies STUN as well; the client already includes STUN.
      const servers = Array.isArray(result?.iceServers) ? result.iceServers.flatMap((s: any) => {
        const urls = (Array.isArray(s?.urls) ? s.urls : [s?.urls]).filter(
          (url: unknown) => typeof url === "string" && /^turns?:turn\.cloudflare\.com:\d+\?transport=(udp|tcp)$/.test(url),
        );
        return urls.length && typeof s.username === "string" && typeof s.credential === "string"
          ? [{ urls, username: s.username, credential: s.credential }] : [];
      }) : [];
      if (!servers.length) return json({ error: "Cloudflare returned no usable relay." }, 503);
      return json({ expiresAt: Math.floor(Date.now() / 1000) + ttl, iceServers: servers });
    }
    if (provider !== "coturn") return json({ error: "Unknown relay provider." }, 503);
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
