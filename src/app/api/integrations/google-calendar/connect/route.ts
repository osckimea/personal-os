import { NextResponse, type NextRequest } from "next/server";
import { randomBytes } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { buildGoogleAuthUrl, isGoogleCalendarConfigured } from "@/lib/google/calendar";

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) {
    return NextResponse.redirect(new URL("/login?next=/calendar", request.url));
  }

  if (!isGoogleCalendarConfigured()) {
    return NextResponse.redirect(new URL("/calendar?google=not_configured", request.url));
  }

  const state = randomBytes(24).toString("hex");
  const authUrl = buildGoogleAuthUrl(request.nextUrl.origin, state);
  const res = NextResponse.redirect(authUrl);
  res.cookies.set("gcal_oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    secure: request.nextUrl.protocol === "https:",
    maxAge: 600,
    path: "/",
  });
  return res;
}
