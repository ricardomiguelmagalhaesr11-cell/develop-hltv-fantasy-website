import { NextResponse } from "next/server";

const callbackPath = "/api/auth/twitch/callback";
const loopbackHost = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/;

export function getTwitchCredentials() {
  const clientId = process.env.TWITCH_CLIENT_ID?.trim();
  const clientSecret = process.env.TWITCH_CLIENT_SECRET?.trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export function getTwitchRedirectUri(request: Request) {
  const host = (request.headers.get("host") ?? new URL(request.url).host).toLowerCase();
  const configuredUri = process.env.TWITCH_REDIRECT_URI?.trim();
  if (configuredUri) {
    try {
      const url = new URL(configuredUri);
      if (
        (url.protocol === "https:" || (url.protocol === "http:" && loopbackHost.test(url.host))) &&
        url.host === host && url.pathname === callbackPath && !url.search && !url.hash && !url.username && !url.password
      ) {
        return url.href;
      }
    } catch {
      return null;
    }
    return null;
  }

  if (process.env.VERCEL !== "1" && loopbackHost.test(host)) {
    try {
      return new URL(`http://${host}${callbackPath}`).href;
    } catch {
      return null;
    }
  }
  if ([process.env.VERCEL_PROJECT_PRODUCTION_URL, process.env.VERCEL_URL].some((allowed) => allowed?.toLowerCase() === host)) {
    return `https://${host}${callbackPath}`;
  }
  return null;
}

export function twitchAuthRedirect(error?: string) {
  const params = error ? new URLSearchParams({ authError: error }) : new URLSearchParams({ auth: "success" });
  return new NextResponse(null, {
    status: 307,
    headers: { Location: `/?${params}`, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
}
