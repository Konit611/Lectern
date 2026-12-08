// v0.1 접근 제한: Basic Auth. v1.0에서 Supabase Auth로 바꾼다.
// 순수 함수로 두어 proxy와 테스트에서 같이 쓴다.

export type AuthResult = "ok" | "unauthorized" | "misconfigured";

export function checkBasicAuth(
  authorization: string | null,
  expectedUser: string | undefined,
  expectedPassword: string | undefined,
): AuthResult {
  // 환경 변수가 비어 있으면 앱을 열지 않는다 (실수로 공개 방지)
  if (!expectedUser || !expectedPassword) return "misconfigured";
  if (!authorization?.startsWith("Basic ")) return "unauthorized";

  let decoded: string;
  try {
    decoded = atob(authorization.slice("Basic ".length).trim());
  } catch {
    return "unauthorized";
  }
  const sep = decoded.indexOf(":");
  if (sep < 0) return "unauthorized";
  const user = decoded.slice(0, sep);
  const password = decoded.slice(sep + 1);

  // 두 값을 모두 비교해 시간 차이로 어느 쪽이 틀렸는지 드러나지 않게 한다
  const userOk = safeEqual(user, expectedUser);
  const passOk = safeEqual(password, expectedPassword);
  return userOk && passOk ? "ok" : "unauthorized";
}

export function safeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

// ── 로그인 쿠키 ──────────────────────────────────────────────────────────────
// iPhone "홈 화면에 추가" 앱은 Safari와 쿠키가 따로이고 Basic Auth 창을 띄우지 않을 수 있다.
// 그래서 Basic Auth나 로그인 폼이 성공하면 서명된 쿠키를 주고, 다음부터는 쿠키로 들어온다.
// 쿠키 값은 비밀번호로 서명한 값이라 비밀번호를 바꾸면 모든 쿠키가 무효가 된다.

export const AUTH_COOKIE = "lectern_auth";
export const AUTH_COOKIE_MAX_AGE = 60 * 60 * 24 * 180; // 180일

export async function authCookieValue(user: string, password: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(password), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(`lectern-v1:${user}`));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function checkAuthCookie(
  cookie: string | undefined,
  expectedUser: string | undefined,
  expectedPassword: string | undefined,
): Promise<boolean> {
  if (!cookie || !expectedUser || !expectedPassword) return false;
  return safeEqual(cookie, await authCookieValue(expectedUser, expectedPassword));
}

/** 로그인 뒤 돌아갈 곳. 같은 사이트의 경로만 (`//evil.com`, `https://…` 금지) */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  return next;
}
