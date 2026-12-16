import React from "react";
import { AdminClient } from "@/components/AdminClient";
import { getCurrentUser } from "@/lib/auth";
import { getFullTournamentPayload } from "@/lib/tournament-service";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const [payload, user] = await Promise.all([
    getFullTournamentPayload(),
    getCurrentUser(),
  ]);

  if (!payload) {
    return null;
  }

  return (
    <AdminClient
      initialData={JSON.parse(JSON.stringify(payload))}
      initialUser={user}
    />
  );
}
