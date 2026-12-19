import { NextResponse } from "next/server";
import { getTwitchCredentials, getTwitchRedirectUri } from "../config";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return NextResponse.json({ configured: Boolean(getTwitchCredentials() && getTwitchRedirectUri(request)) }, {
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}
