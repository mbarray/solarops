import { NextResponse } from "next/server";
import { authenticate, createSession } from "@/lib/auth/users";
import { SESSION_COOKIE } from "@/lib/auth/session";
import { ensureDirectoryLoaded } from "@/lib/db/directory-store";

export async function POST(request: Request) {
  let body: { email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { email, password } = body;
  if (!email || !password) {
    return NextResponse.json(
      { error: "Email and password required" },
      { status: 400 },
    );
  }

  await ensureDirectoryLoaded();
  const user = authenticate(email.trim().toLowerCase(), password);
  if (!user) {
    return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
  }

  const token = createSession(user);
  const response = NextResponse.json({ user, token });
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL),
    path: "/",
    maxAge: 7 * 24 * 60 * 60,
  });
  return response;
}
