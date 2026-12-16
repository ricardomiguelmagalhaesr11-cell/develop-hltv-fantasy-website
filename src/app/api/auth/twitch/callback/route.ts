import { NextResponse } from "next/server";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { leagueMembers, leagues, users } from "@/db/schema";
import { createSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

function getBaseUrl(request: Request) {
  const url = new URL(request.url);
  const proto = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  const host = request.headers.get("x-forwarded-host") ?? url.host;
  return `${proto}://${host}`;
}

async function uniqueUsername(base: string): Promise<string> {
  const clean = base.replace(/[^a-zA-Z0-9_.-]/g, "").slice(0, 18) || "twitch";
  let candidate = clean;
  for (let i = 0; i < 20; i++) {
    const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.username, candidate)).limit(1);
    if (!existing) return candidate;
    candidate = `${clean}${Math.floor(1000 + Math.random() * 9000)}`.slice(0, 24);
  }
  return `${clean}${Date.now().toString().slice(-6)}`.slice(0, 24);
}

export async function GET(request: Request) {
  const baseUrl = getBaseUrl(request);
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const error = url.searchParams.get("error");

  if (error) {
    return NextResponse.redirect(new URL(`/?authError=${encodeURIComponent(error)}`, baseUrl));
  }

  const cookieStore = await cookies();
  const expectedState = cookieStore.get("twitch_oauth_state")?.value;
  cookieStore.delete("twitch_oauth_state");

  if (!code || !state || !expectedState || state !== expectedState) {
    return NextResponse.redirect(new URL("/?authError=twitch_state", baseUrl));
  }

  const clientId = process.env.TWITCH_CLIENT_ID;
  const clientSecret = process.env.TWITCH_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return NextResponse.redirect(new URL("/?authError=twitch_not_configured", baseUrl));
  }

  const redirectUri = process.env.TWITCH_REDIRECT_URI ?? `${baseUrl}/api/auth/twitch/callback`;

  try {
    const tokenRes = await fetch("https://id.twitch.tv/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        grant_type: "authorization_code",
        redirect_uri: redirectUri,
      }),
    });
    if (!tokenRes.ok) {
      return NextResponse.redirect(new URL("/?authError=twitch_token", baseUrl));
    }
    const tokenData = await tokenRes.json() as { access_token?: string };
    if (!tokenData.access_token) {
      return NextResponse.redirect(new URL("/?authError=twitch_token", baseUrl));
    }

    const userRes = await fetch("https://api.twitch.tv/helix/users", {
      headers: {
        "Client-ID": clientId,
        Authorization: `Bearer ${tokenData.access_token}`,
      },
    });
    if (!userRes.ok) {
      return NextResponse.redirect(new URL("/?authError=twitch_profile", baseUrl));
    }
    const userData = await userRes.json() as { data?: Array<{ id: string; login: string; display_name: string; email?: string; profile_image_url?: string }> };
    const twitchUser = userData.data?.[0];
    if (!twitchUser) {
      return NextResponse.redirect(new URL("/?authError=twitch_profile", baseUrl));
    }

    const twitchId = twitchUser.id;
    const displayName = twitchUser.display_name || twitchUser.login || "TwitchUser";
    const twitchLogin = twitchUser.login || displayName;
    const email = (twitchUser.email || `${twitchLogin.toLowerCase()}+${twitchId}@twitch.local`).toLowerCase();
    const avatarUrl = twitchUser.profile_image_url || null;

    let [user] = await db.select().from(users).where(eq(users.twitchId, twitchId)).limit(1);

    if (!user) {
      // Try to link by email if it already exists
      const [byEmail] = await db.select().from(users).where(eq(users.email, email)).limit(1);
      if (byEmail) {
        const [updated] = await db.update(users).set({ twitchId, twitchLogin, avatarUrl: avatarUrl ?? byEmail.avatarUrl }).where(eq(users.id, byEmail.id)).returning();
        user = updated;
      } else {
        const username = await uniqueUsername(displayName);
        const passwordHash = await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 10);
        const [created] = await db.insert(users).values({
          username,
          email,
          passwordHash,
          role: "user",
          country: "PT",
          twitchId,
          twitchLogin,
          avatarUrl,
        }).returning();
        user = created;

        const [globalLeague] = await db.select({ id: leagues.id }).from(leagues).where(eq(leagues.inviteCode, "RICX-GLOBAL")).limit(1);
        if (globalLeague) {
          await db.insert(leagueMembers).values({ leagueId: globalLeague.id, userId: created.id }).onConflictDoNothing();
        }
      }
    } else {
      // Refresh profile details
      await db.update(users).set({ twitchLogin, avatarUrl: avatarUrl ?? user.avatarUrl }).where(eq(users.id, user.id));
    }

    await createSession(user.id);
    return NextResponse.redirect(new URL("/?auth=success", baseUrl));
  } catch (err) {
    console.error("Twitch callback error:", err);
    return NextResponse.redirect(new URL("/?authError=twitch_callback", baseUrl));
  }
}
