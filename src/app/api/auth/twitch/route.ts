import { NextResponse } from "next/server";
import crypto from "crypto";
import { cookies } from "next/headers";

export const dynamic = "force-dynamic";

function getBaseUrl(request: Request) {
  const url = new URL(request.url);
  const proto = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  const host = request.headers.get("x-forwarded-host") ?? url.host;
  return `${proto}://${host}`;
}

export async function GET(request: Request) {
  const clientId = process.env.TWITCH_CLIENT_ID;
  if (!clientId) {
    return NextResponse.redirect(new URL("/?authError=twitch_not_configured", getBaseUrl(request)));
  }

  const state = crypto.randomBytes(16).toString("hex");
  const cookieStore = await cookies();
  cookieStore.set("twitch_oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    secure: (request.headers.get("x-forwarded-proto") ?? "http") === "https",
    path: "/",
    maxAge: 600,
  });

  const redirectUri = process.env.TWITCH_REDIRECT_URI ?? `${getBaseUrl(request)}/api/auth/twitch/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "user:read:email",
    state,
    force_verify: "false",
  });

  return NextResponse.redirect(`https://id.twitch.tv/oauth2/authorize?${params.toString()}`);
}
