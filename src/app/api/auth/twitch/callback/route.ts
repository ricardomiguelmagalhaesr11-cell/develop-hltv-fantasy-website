import crypto from "crypto";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { leagueMembers, leagues, users } from "@/db/schema";
import { createSession, hashPassword } from "@/lib/auth";
import { getTwitchCredentials, getTwitchRedirectUri, twitchAuthRedirect } from "../config";

export const dynamic = "force-dynamic";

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
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const error = url.searchParams.get("error");

  const cookieStore = await cookies();
  const expectedState = cookieStore.get("twitch_oauth_state")?.value;
  cookieStore.delete("twitch_oauth_state");

  if (!state || !expectedState || state !== expectedState) {
    return twitchAuthRedirect("twitch_state");
  }
  if (error) {
    return twitchAuthRedirect(error === "access_denied" ? "access_denied" : "twitch_callback");
  }
  if (!code) {
    return twitchAuthRedirect("twitch_state");
  }

  const credentials = getTwitchCredentials();
  const redirectUri = getTwitchRedirectUri(request);
  if (!credentials || !redirectUri) {
    return twitchAuthRedirect("twitch_not_configured");
  }
  const { clientId, clientSecret } = credentials;

  try {
    const tokenRes = await fetch("https://id.twitch.tv/oauth2/token", {
      method: "POST",
      cache: "no-store",
      redirect: "error",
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
      return twitchAuthRedirect("twitch_token");
    }
    const tokenData = await tokenRes.json() as { access_token?: string };
    if (!tokenData.access_token) {
      return twitchAuthRedirect("twitch_token");
    }

    const userRes = await fetch("https://api.twitch.tv/helix/users", {
      cache: "no-store",
      redirect: "error",
      headers: {
        "Client-ID": clientId,
        Authorization: `Bearer ${tokenData.access_token}`,
      },
    });
    if (!userRes.ok) {
      return twitchAuthRedirect("twitch_profile");
    }
    const userData = await userRes.json() as { data?: Array<{ id: string; login: string; display_name: string; email?: string; profile_image_url?: string }> };
    const twitchUser = userData.data?.[0];
    if (!twitchUser?.id) {
      return twitchAuthRedirect("twitch_profile");
    }

    const twitchId = twitchUser.id;
    const displayName = twitchUser.display_name || twitchUser.login || "TwitchUser";
    const twitchLogin = twitchUser.login || displayName;
    const email = (twitchUser.email?.trim() || `${twitchLogin.toLowerCase()}+${twitchId}@twitch.local`).toLowerCase();
    const avatarUrl = twitchUser.profile_image_url || null;

    let [user] = await db.select().from(users).where(eq(users.twitchId, twitchId)).limit(1);

    if (!user) {
      const [byEmail] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
      if (byEmail) {
        return twitchAuthRedirect("twitch_email_conflict");
      }

      const username = await uniqueUsername(displayName);
      const passwordHash = await hashPassword(crypto.randomBytes(32).toString("hex"));
      const [created] = await db.insert(users).values({
        username,
        email,
        passwordHash,
        role: "user",
        country: "PT",
        twitchId,
        twitchLogin,
        avatarUrl,
      }).onConflictDoNothing({ target: users.email }).returning();
      if (!created) {
        return twitchAuthRedirect("twitch_email_conflict");
      }
      user = created;

      const [globalLeague] = await db.select({ id: leagues.id }).from(leagues).where(eq(leagues.inviteCode, "RICX-GLOBAL")).limit(1);
      if (globalLeague) {
        await db.insert(leagueMembers).values({ leagueId: globalLeague.id, userId: created.id }).onConflictDoNothing();
      }
    } else {
      await db.update(users).set({ twitchLogin, avatarUrl: avatarUrl ?? user.avatarUrl }).where(eq(users.id, user.id));
    }

    await createSession(user.id);
    return twitchAuthRedirect();
  } catch {
    console.error("Twitch callback failed");
    return twitchAuthRedirect("twitch_callback");
  }
}
