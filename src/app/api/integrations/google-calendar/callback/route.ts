import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  exchangeGoogleCode,
  saveGoogleCalendarTokens,
  syncGoogleCalendarForUser,
} from "@/lib/google/calendar";

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) {
    return NextResponse.redirect(new URL("/login?next=/calendar", request.url));
  }

  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const expectedState = request.cookies.get("gcal_oauth_state")?.value;

  const target = new URL("/calendar", request.url);
  const clearAndRedirect = (status: string) => {
    target.searchParams.set("google", status);
    const res = NextResponse.redirect(target);
    res.cookies.delete("gcal_oauth_state");
    return res;
  };

  if (!code || !state || !expectedState || state !== expectedState) {
    return clearAndRedirect("invalid_state");
  }

  try {
    const tokens = await exchangeGoogleCode(code, request.nextUrl.origin);
    await saveGoogleCalendarTokens(userId, tokens);
    await syncGoogleCalendarForUser(userId);
    return clearAndRedirect("connected");
  } catch {
    return clearAndRedirect("error");
  }
}
