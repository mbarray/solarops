import { NextResponse } from "next/server";
import { deleteSession } from "@/lib/auth/users";
import {
  getSessionTokenFromRequest,
  SESSION_COOKIE,
} from "@/lib/auth/session";

export async function POST(request: Request) {
  const token = getSessionTokenFromRequest(request);
  if (token) deleteSession(token);

  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL),
    path: "/",
    maxAge: 0,
  });
  return response;
}
