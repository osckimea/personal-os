import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_CALENDAR_API = "https://www.googleapis.com/calendar/v3";

/** Read-only scope by default so Personal OS never modifies external calendar events without permission. */
const CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.readonly";

export function isGoogleCalendarConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim(),
  );
}

export function getGoogleRedirectUri(origin: string): string {
  const base = (process.env.NEXT_PUBLIC_SITE_URL || origin).replace(/\/$/, "");
  return `${base}/api/integrations/google-calendar/callback`;
}

export function buildGoogleAuthUrl(origin: string, state: string): string {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  if (!clientId) throw new Error("GOOGLE_CLIENT_ID is not configured.");

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getGoogleRedirectUri(origin),
    response_type: "code",
    scope: CALENDAR_SCOPE,
    access_type: "offline",
    prompt: "consent",
    state,
  });
  return `${GOOGLE_AUTH_URL}?${params.toString()}`;
}

type TokenResponse = {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
};

export async function exchangeGoogleCode(code: string, origin: string): Promise<TokenResponse> {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) throw new Error("Google OAuth credentials are not configured.");

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: getGoogleRedirectUri(origin),
      grant_type: "authorization_code",
    }),
  });

  if (!res.ok) {
    throw new Error(`Google token exchange failed (${res.status}).`);
  }
  return (await res.json()) as TokenResponse;
}

async function refreshAccessToken(refreshToken: string): Promise<TokenResponse> {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) throw new Error("Google OAuth credentials are not configured.");

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) throw new Error(`Failed to refresh Google access token (${res.status}).`);
  return (await res.json()) as TokenResponse;
}

export async function saveGoogleCalendarTokens(userId: string, tokens: TokenResponse): Promise<string> {
  const admin = createAdminClient();
  const expiresAt = tokens.expires_in
    ? new Date(Date.now() + tokens.expires_in * 1000).toISOString()
    : null;

  const { data: integration, error: iErr } = await admin
    .from("integrations")
    .upsert(
      {
        user_id: userId,
        provider: "google_calendar",
        sync_status: "connected",
        credentials_ref: "integration_secrets",
      },
      { onConflict: "user_id,provider" },
    )
    .select("id")
    .single();

  if (iErr || !integration) throw new Error(`Failed to save integration: ${iErr?.message}`);

  const { error: sErr } = await admin.from("integration_secrets").upsert(
    {
      integration_id: integration.id,
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token ?? null,
      expires_at: expiresAt,
      scope: tokens.scope ?? CALENDAR_SCOPE,
    },
    { onConflict: "integration_id" },
  );
  if (sErr) throw new Error(`Failed to store OAuth tokens: ${sErr.message}`);

  return integration.id;
}

type GoogleEventItem = {
  id: string;
  status?: string;
  summary?: string;
  description?: string;
  location?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
};

/** Pull upcoming 30 days of events from the user's primary Google Calendar into `public.events`. */
export async function syncGoogleCalendarForUser(userId: string): Promise<{ synced: number }> {
  const admin = createAdminClient();
  const { data: integration } = await admin
    .from("integrations")
    .select("id, sync_status")
    .eq("user_id", userId)
    .eq("provider", "google_calendar")
    .maybeSingle();

  if (!integration) throw new Error("Google Calendar is not connected.");

  const { data: secret } = await admin
    .from("integration_secrets")
    .select("*")
    .eq("integration_id", integration.id)
    .single();

  if (!secret) throw new Error("Google Calendar credentials are missing. Reconnect to sync.");

  let accessToken = secret.access_token;
  const expired = secret.expires_at ? new Date(secret.expires_at).getTime() < Date.now() + 60_000 : false;

  if (expired && secret.refresh_token) {
    const refreshed = await refreshAccessToken(secret.refresh_token);
    accessToken = refreshed.access_token;
    await admin
      .from("integration_secrets")
      .update({
        access_token: refreshed.access_token,
        expires_at: refreshed.expires_in
          ? new Date(Date.now() + refreshed.expires_in * 1000).toISOString()
          : secret.expires_at,
      })
      .eq("integration_id", integration.id);
  }

  const timeMin = new Date(Date.now() - 24 * 60 * 60_000).toISOString();
  const timeMax = new Date(Date.now() + 30 * 24 * 60 * 60_000).toISOString();
  const params = new URLSearchParams({
    singleEvents: "true",
    orderBy: "startTime",
    timeMin,
    timeMax,
    maxResults: "250",
  });

  const res = await fetch(`${GOOGLE_CALENDAR_API}/calendars/primary/events?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    await admin
      .from("integrations")
      .update({ sync_status: "error" })
      .eq("id", integration.id);
    throw new Error(`Google Calendar API returned ${res.status}.`);
  }

  const body = (await res.json()) as { items?: GoogleEventItem[] };
  let synced = 0;

  for (const item of body.items ?? []) {
    if (!item.id || item.status === "cancelled") continue;
    const isAllDay = Boolean(item.start?.date && !item.start?.dateTime);
    const startAt = item.start?.dateTime ?? (item.start?.date ? `${item.start.date}T00:00:00.000Z` : null);
    const endAt = item.end?.dateTime ?? (item.end?.date ? `${item.end.date}T00:00:00.000Z` : null);
    if (!startAt || !endAt || new Date(endAt) <= new Date(startAt)) continue;

    const { data: existing } = await admin
      .from("events")
      .select("id")
      .eq("user_id", userId)
      .eq("source", "google")
      .eq("external_event_id", item.id)
      .maybeSingle();

    if (existing) {
      await admin
        .from("events")
        .update({
          title: (item.summary ?? "(No title)").slice(0, 500),
          description: item.description ?? null,
          location: item.location ?? null,
          start_at: startAt,
          end_at: endAt,
          is_all_day: isAllDay,
          deleted_at: null,
        })
        .eq("id", existing.id);
    } else {
      await admin.from("events").insert({
        user_id: userId,
        title: (item.summary ?? "(No title)").slice(0, 500),
        description: item.description ?? null,
        location: item.location ?? null,
        start_at: startAt,
        end_at: endAt,
        is_all_day: isAllDay,
        source: "google",
        external_event_id: item.id,
        origin: "sync",
      });
    }
    synced += 1;
  }

  await admin
    .from("integrations")
    .update({ sync_status: "connected", last_synced_at: new Date().toISOString() })
    .eq("id", integration.id);

  return { synced };
}

export async function disconnectGoogleCalendar(userId: string): Promise<void> {
  const admin = createAdminClient();
  const { data: integration } = await admin
    .from("integrations")
    .select("id")
    .eq("user_id", userId)
    .eq("provider", "google_calendar")
    .maybeSingle();

  if (!integration) return;
  await admin.from("integration_secrets").delete().eq("integration_id", integration.id);
  await admin
    .from("integrations")
    .update({ sync_status: "disconnected", credentials_ref: null })
    .eq("id", integration.id);
}
