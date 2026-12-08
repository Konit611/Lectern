// 로그인 폼 처리. 맞으면 쿠키를 주고 원래 가려던 곳으로 보낸다. (프록시가 이 경로는 막지 않는다)
import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, AUTH_COOKIE_MAX_AGE, authCookieValue, safeEqual, safeNextPath } from "@/lib/basic-auth";
import { loginPageHtml } from "@/lib/login-page";

export async function POST(request: NextRequest) {
  const expectedUser = process.env.BASIC_AUTH_USER;
  const expectedPassword = process.env.BASIC_AUTH_PASSWORD;
  if (!expectedUser || !expectedPassword) {
    return new NextResponse("Lectern is locked: BASIC_AUTH_USER / BASIC_AUTH_PASSWORD are not set.", { status: 503 });
  }

  const form = await request.formData();
  const user = String(form.get("user") ?? "");
  const password = String(form.get("password") ?? "");
  const next = safeNextPath(String(form.get("next") ?? "/"));

  const userOk = safeEqual(user, expectedUser);
  const passOk = safeEqual(password, expectedPassword);
  if (!(userOk && passOk)) {
    return new NextResponse(loginPageHtml({ next, error: true }), {
      status: 401,
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  const res = NextResponse.redirect(new URL(next, request.url), 303);
  res.cookies.set(AUTH_COOKIE, await authCookieValue(expectedUser, expectedPassword), {
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:",
    sameSite: "lax",
    path: "/",
    maxAge: AUTH_COOKIE_MAX_AGE,
  });
  return res;
}
