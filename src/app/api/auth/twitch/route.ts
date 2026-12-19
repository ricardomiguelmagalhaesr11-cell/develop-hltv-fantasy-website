import { NextResponse } from "next/server";
import crypto from "crypto";
import { cookies } from "next/headers";
import { getTwitchCredentials, getTwitchRedirectUri, twitchAuthRedirect } from "./config";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const credentials = getTwitchCredentials();
  const redirectUri = getTwitchRedirectUri(request);
  if (!credentials || !redirectUri) {
    return twitchAuthRedirect("twitch_not_configured");
  }

  const state = crypto.randomBytes(16).toString("hex");
  const cookieStore = await cookies();
  cookieStore.set("twitch_oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    secure: redirectUri.startsWith("https://"),
    path: "/",
    maxAge: 600,
  });

  const params = new URLSearchParams({
    client_id: credentials.clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "user:read:email",
    state,
    force_verify: "false",
  });

  return NextResponse.redirect(`https://id.twitch.tv/oauth2/authorize?${params}`, {
    headers: { "Cache-Control": "no-store" },
  });
}
