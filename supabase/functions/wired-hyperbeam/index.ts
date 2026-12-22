import { createClient } from "npm:@supabase/supabase-js@2.89.0";

const engine = "https://engine.hyperbeam.com/v0/vm";
const sites = new Map([
  ["search", "https://duckduckgo.com/"],
  ["netflix", "https://www.netflix.com/"],
  ["prime", "https://www.primevideo.com/"],
  ["youtube", "https://www.youtube.com/"],
  ["hulu", "https://www.hulu.com/"],
  ["hbomax", "https://www.hbomax.com/"],
  ["peacock", "https://www.peacocktv.com/"],
  ["tubi", "https://tubitv.com/"],
  ["wco", "https://www.wco.tv/"],
]);
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
const json = (body: unknown, status = 200) => Response.json(body, { status, headers });

function embedUrl(value: unknown) {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.port &&
      url.hostname.endsWith(".hyperbeam.com") && !!url.searchParams.get("token");
  } catch {
    return false;
  }
}

async function openSite(embed: string, adminToken: string, url: string) {
  const endpoint = new URL(embed);
  endpoint.search = "";
  endpoint.hash = "";
  endpoint.pathname = endpoint.pathname.replace(/\/$/, "") + "/tabs.update";
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
    body: JSON.stringify([{ url }]),
    redirect: "error",
    signal: AbortSignal.timeout(6000),
  });
  return response.ok;
}

function roomResponse(state: { state: string; url?: string; expires_at?: string | null; session_id?: string; can_manage?: boolean; setup_private?: boolean; members?: unknown }) {
  if (state.state !== "ready") return state;
  const noDeadline = state.expires_at === null;
  // Older tabs require a date and pass its delay to setTimeout, which is limited to about 24.8 days.
  const expiresAt = noDeadline ? new Date(Date.now() + 24 * 86400 * 1000).toISOString() : state.expires_at;
  return {
    state: state.state, url: state.url, expires_at: expiresAt, no_deadline: noDeadline,
    session_id: state.session_id, can_manage: state.can_manage, setup_private: state.setup_private === true, members: state.members,
  };
}
Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);
  const token = request.headers.get("Authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return json({ error: "Sign in to open a shared browser." }, 401);
  const body = await request.json().catch(() => null);
  const thread = body?.thread;
  const action = body?.action;
  const manage = action === "appoint" || action === "revoke";
  const handoff = action === "transfer_host" || action === "claim_host";
  const roleRefresh = action === "roles";
  const sharing = action === "share";
  const switching = action === "switch";
  const startUrl = sites.get(body?.site ?? "search");
  if (typeof thread !== "string" || !uuid.test(thread) || !["join", "start", "share", "switch", "appoint", "revoke", "transfer_host", "claim_host", "roles"].includes(action) || ((action === "start" || switching) && !startUrl) ||
      ((manage || action === "transfer_host") && (typeof body.member !== "string" || !uuid.test(body.member))) ||
      ((manage || sharing || switching || handoff || roleRefresh) && (typeof body.session_id !== "string" || !uuid.test(body.session_id)))) {
    return json({ error: "Invalid chat or browser action." }, 400);
  }

  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: { user }, error } = await db.auth.getUser(token);
    if (error || !user) return json({ error: "Sign in to open a shared browser." }, 401);
    const room = async (operation: string, fields = {}) => {
      const result = await db.rpc("wired_hyperbeam_room", { tid: thread, uid: user.id, action: operation, ...fields });
      if (result.error) throw new Error("Room lookup failed");
      return result.data;
    };
    const key = Deno.env.get("HYPERBEAM_API_KEY");
    const providerHeaders = { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
    let state = await room(manage || sharing || switching || handoff || roleRefresh ? "join" : action);
    if (roleRefresh) {
      if (state.state !== "ready" || state.session_id !== body.session_id) return json({ error: "The shared browser has changed. Rejoin to refresh controls." }, 409);
      return json(roomResponse(state));
    }
    if (state.state === "ready" && state.expires_at === null) {
      if (!key) return json({ error: "Hyperbeam is not configured on WIRED." }, 503);
      if (typeof state.session_id !== "string" || !uuid.test(state.session_id)) {
        return json({ error: "Could not identify the shared browser." }, 502);
      }
      const check = await fetch(`${engine}/${state.session_id}`, {
        headers: providerHeaders,
        signal: AbortSignal.timeout(5000),
      });
      if (!check.ok && check.status !== 404 && check.status !== 410) {
        return json({ error: "Could not check whether the shared browser is still running. Try again shortly." }, 502);
      }
      const ended = !check.ok || typeof (await check.json()).termination_date === "string";
      if (ended) {
        await room("discard_ended", { provider_id: state.session_id });
        state = await room(manage || sharing || switching || handoff ? "join" : action);
      }
    }
    if (state.state === "forbidden") return json({ error: "This chat’s shared browser is unavailable to you." }, 403);
    if (handoff) {
      if (state.state !== "ready" || state.session_id !== body.session_id || state.setup_private) return json({ error: "Only a live shared browser can be transferred." }, 409);
      const recipient = action === "claim_host" ? user.id : body.member;
      const result = await db.rpc("wired_hyperbeam_handoff", { tid: thread, uid: user.id, expected_session: body.session_id, recipient, operation: action });
      if (result.error || result.data?.state !== "transferred") return json({ error: "Host transfer was not confirmed. Refresh host controls and try again." }, 409);
      const updated = await room("join");
      if (updated.state !== "ready" || updated.session_id !== body.session_id) return json({ error: "Transfer may have completed. Refresh host controls before leaving." }, 409);
      return json(roomResponse(updated));
    }
    if (sharing) {
      if (state.state !== "ready" || state.session_id !== body.session_id || !state.can_manage) {
        return json({ error: "Only the current host can share this browser." }, 403);
      }
      const shared = await room("share", { provider_id: body.session_id });
      if (shared.state !== "ready") return json({ error: "Could not share this browser." }, 409);
      return json(roomResponse(shared));
    }
    if (manage) {
      if (state.state !== "ready" || state.session_id !== body.session_id) {
        return json({ error: "This shared browser has changed. Join the current room to manage its co-hosts." }, 409);
      }
      if (!state.can_manage) return json({ error: "Only the original host can manage co-hosts." }, 403);
      const updated = await room(action, { lease: body.member, provider_id: body.session_id });
      if (updated.state === "invalid_member") return json({ error: "Choose an eligible member of this chat." }, 400);
      if (updated.state !== "ready") return json({ error: "Could not update co-hosts in this room." }, 403);
      return json(roomResponse(updated));
    }
    if (switching && (state.state !== "ready" || state.session_id !== body.session_id)) {
      return json({ error: "Join the current shared browser before changing sites." }, 409);
    }
    if (state.state === "ready" && action === "start" && !state.setup_private) {
      return json({ error: "A shared browser is already running. Select Join shared browser." }, 409);
    }
    if (state.state === "ready" && (switching || (action === "start" && state.setup_private))) {
      const target = await room(switching ? "navigate" : "navigate_private");
      if (target.state !== "ready") {
        return json({ error: "A shared browser is already running. Select Join shared browser or ask a host or co-host to open the site." }, 409);
      }
      if (!embedUrl(target.url) || typeof target.admin_token !== "string" || !target.admin_token) {
        return json({ error: "This room started before site switching was available. Join it and open the site in its address bar, or try again after the room expires." }, 409);
      }
      try {
        if (await openSite(target.url, target.admin_token, startUrl!)) return json(roomResponse(state));
      } catch {
        // The selected site could not be opened in this room.
      }
      return json({ error: "Hyperbeam could not open the selected site. Try again shortly." }, 502);
    }
    if (state.state !== "claimed") return json(roomResponse(state));

    const lease = state.lease;
    let id: string | undefined;
    try {
      if (!key) return json({ error: "Hyperbeam is not configured on WIRED." }, 503);
      const created = await fetch(engine, {
        method: "POST",
        headers: providerHeaders,
        body: JSON.stringify({
          start_url: startUrl,
          offline_timeout: 1200,
        }),
        signal: AbortSignal.timeout(15000),
      });
      if (!created.ok) return json({ error: `Hyperbeam rejected the session request (HTTP ${created.status}).` }, 502);
      const { session_id, embed_url, admin_token } = await created.json();
      if (typeof session_id === "string" && uuid.test(session_id)) id = session_id;
      if (!id || !embedUrl(embed_url)) return json({ error: "Hyperbeam returned an invalid browser session." }, 502);
      if (typeof admin_token !== "string" || !admin_token) {
        return json({ error: "Hyperbeam did not provide browser setup credentials." }, 502);
      }
      if (!await openSite(embed_url, admin_token, startUrl!)) {
        return json({ error: "Hyperbeam could not open the selected site. Try again shortly." }, 502);
      }
      const published = await room("publish", { lease, provider_id: id, provider_url: JSON.stringify({ url: embed_url, admin_token, no_deadline: true }) });
      if (published.state !== "ready") return json({ error: "The browser session expired during setup. Try again." }, 409);
      id = undefined;
      return json(roomResponse(published));
    } catch {
      return json({ error: "Could not start the shared browser. Try again shortly." }, 502);
    } finally {
      await Promise.allSettled([
        room("release", { lease }),
        ...(id ? [fetch(`${engine}/${id}`, {
          method: "DELETE", headers: providerHeaders, signal: AbortSignal.timeout(5000),
        })] : []),
      ]);
    }
  } catch {
    return json({ error: "Could not reach WIRED’s shared browser service." }, 500);
  }
});
