import React from "react";
import { LeaguesClient } from "@/components/LeaguesClient";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function LeaguesPage() {
  const user = await getCurrentUser();
  return <LeaguesClient initialUser={user} />;
}
