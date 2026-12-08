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

function safeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}
