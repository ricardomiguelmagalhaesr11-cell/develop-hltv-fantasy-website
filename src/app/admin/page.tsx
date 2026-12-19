import React from "react";
import { redirect } from "next/navigation";
import { AdminClient } from "@/components/AdminClient";
import { getCurrentUser } from "@/lib/auth";
import { getFullTournamentPayload } from "@/lib/tournament-service";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    redirect("/");
  }

  const payload = await getFullTournamentPayload();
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
