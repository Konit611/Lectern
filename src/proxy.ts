// Next.js 16에서 middleware.ts는 proxy.ts로 이름이 바뀌었다 (스펙의 src/middleware.ts에 해당).
// v0.1 접근 제한: 로그인 쿠키 또는 Basic Auth. 둘 다 없으면 401 + 로그인 폼(홈 화면 앱용).
import { NextResponse, type NextRequest } from "next/server";
import {
  AUTH_COOKIE,
  AUTH_COOKIE_MAX_AGE,
  authCookieValue,
  checkAuthCookie,
  checkBasicAuth,
} from "@/lib/basic-auth";
import { loginPageHtml } from "@/lib/login-page";

export async function proxy(request: NextRequest) {
  const user = process.env.BASIC_AUTH_USER;
  const password = process.env.BASIC_AUTH_PASSWORD;

  if (!user || !password) {
    return new NextResponse("Lectern is locked: BASIC_AUTH_USER / BASIC_AUTH_PASSWORD are not set.", { status: 503 });
  }

  if (await checkAuthCookie(request.cookies.get(AUTH_COOKIE)?.value, user, password)) {
    return NextResponse.next();
  }

  if (checkBasicAuth(request.headers.get("authorization"), user, password) === "ok") {
    // 다음부터는 쿠키로 (홈 화면 앱에서 다시 묻지 않게)
    const res = NextResponse.next();
    res.cookies.set(AUTH_COOKIE, await authCookieValue(user, password), {
      httpOnly: true,
      secure: request.nextUrl.protocol === "https:",
      sameSite: "lax",
      path: "/",
      maxAge: AUTH_COOKIE_MAX_AGE,
    });
    return res;
  }

  const next = request.nextUrl.pathname + request.nextUrl.search;
  return new NextResponse(loginPageHtml({ next }), {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Basic realm="Lectern", charset="UTF-8"',
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export const config = {
  // 정적 빌드 파일, PWA 매니페스트·아이콘(홈 화면 추가 때 쿠키 없이 받아 간다), 로그인 처리만 뺀다
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|icon-192.png|icon-512.png|apple-touch-icon.png|login$).*)",
  ],
};
