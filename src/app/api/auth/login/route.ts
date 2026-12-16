import { NextResponse } from "next/server";
import { eq, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, verifyPassword } from "@/lib/auth";

const loginSchema = z.object({
  identifier: z.string().trim().min(1, "Indique o email ou nickname."),
  password: z.string().min(1, "Indique a password."),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Credenciais inválidas." },
        { status: 400 }
      );
    }

    const { identifier, password } = parsed.data;
    const lower = identifier.toLowerCase();

    const [user] = await db
      .select()
      .from(users)
      .where(or(eq(users.email, lower), eq(users.username, identifier)))
      .limit(1);

    if (!user) {
      return NextResponse.json(
        { error: "Email/nickname ou password incorretos." },
        { status: 401 }
      );
    }

    const ok = await verifyPassword(password, user.passwordHash);
    if (!ok) {
      return NextResponse.json(
        { error: "Email/nickname ou password incorretos." },
        { status: 401 }
      );
    }

    await createSession(user.id);

    return NextResponse.json({
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
        country: user.country,
      },
    });
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "Erro ao iniciar sessão." }, { status: 500 });
  }
}
