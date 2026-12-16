import { NextResponse } from "next/server";
import { eq, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { leagueMembers, leagues, users } from "@/db/schema";
import { createSession, hashPassword } from "@/lib/auth";

const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "O nickname deve ter pelo menos 3 caracteres.")
    .max(24, "Máximo 24 caracteres.")
    .regex(/^[a-zA-Z0-9_.-]+$/, "Use apenas letras, números, _, . ou -."),
  email: z.string().trim().email("Email inválido.").toLowerCase(),
  password: z.string().min(6, "A password deve ter pelo menos 6 caracteres."),
  country: z.string().trim().min(2).max(5).optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
        { status: 400 }
      );
    }

    const { username, email, password, country } = parsed.data;

    const existing = await db
      .select({ id: users.id, email: users.email, username: users.username })
      .from(users)
      .where(or(eq(users.email, email), eq(users.username, username)))
      .limit(1);

    if (existing.length > 0) {
      return NextResponse.json(
        {
          error:
            existing[0].email === email
              ? "Este email já está registado."
              : "Este nickname já está em uso.",
        },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(password);
    const [created] = await db
      .insert(users)
      .values({
        username,
        email,
        passwordHash,
        role: "user",
        country: (country ?? "PT").toUpperCase(),
      })
      .returning({
        id: users.id,
        username: users.username,
        email: users.email,
        role: users.role,
        country: users.country,
      });

    // Auto-join Global Open league if it exists
    const [globalLeague] = await db
      .select({ id: leagues.id })
      .from(leagues)
      .where(eq(leagues.inviteCode, "RICX-GLOBAL"))
      .limit(1);

    if (globalLeague) {
      await db
        .insert(leagueMembers)
        .values({ leagueId: globalLeague.id, userId: created.id })
        .onConflictDoNothing();
    }

    await createSession(created.id);

    return NextResponse.json({ user: created }, { status: 201 });
  } catch (err) {
    console.error("Register error:", err);
    return NextResponse.json(
      { error: "Erro ao criar conta." },
      { status: 500 }
    );
  }
}
