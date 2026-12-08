// Next.js 16에서 middleware.ts는 proxy.ts로 이름이 바뀌었다 (스펙의 src/middleware.ts에 해당).
import { NextResponse, type NextRequest } from "next/server";
import { checkBasicAuth } from "@/lib/basic-auth";

export function proxy(request: NextRequest) {
  const result = checkBasicAuth(
    request.headers.get("authorization"),
    process.env.BASIC_AUTH_USER,
    process.env.BASIC_AUTH_PASSWORD,
  );

  if (result === "ok") return NextResponse.next();

  if (result === "misconfigured") {
    return new NextResponse("Lectern is locked: BASIC_AUTH_USER / BASIC_AUTH_PASSWORD are not set.", {
      status: 503,
    });
  }

  return new NextResponse("Authentication required", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Lectern", charset="UTF-8"' },
  });
}

export const config = {
  // 정적 빌드 파일만 빼고 모두 막는다. (manifest·아이콘은 S5에서 PWA를 붙일 때 다시 본다)
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
