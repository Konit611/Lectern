// 401 응답 본문. 브라우저가 Basic Auth 창을 띄우지 않거나(홈 화면 앱) 취소했을 때 보이는 로그인 폼.
// 프록시에서 쓰므로 React 없이 문자열로 만든다.

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export function loginPageHtml({ next, error = false }: { next: string; error?: boolean }): string {
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<title>Lectern</title>
<style>
:root{--bg:#fbf8f1;--fg:#262320;--muted:#7a736a;--line:#e6dfd2}
@media (prefers-color-scheme:dark){:root{--bg:#17150f;--fg:#e8e2d6;--muted:#9a9286;--line:#2f2b24}}
*{box-sizing:border-box}body{margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;background:var(--bg);color:var(--fg);font:16px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;padding:16px}
form{width:100%;max-width:320px;display:flex;flex-direction:column;gap:12px}
h1{font:400 28px Georgia,serif;margin:0 0 8px}
input{font:inherit;padding:12px;border:1px solid var(--line);border-radius:10px;background:transparent;color:inherit}
button{font:inherit;padding:12px;border:0;border-radius:999px;background:var(--fg);color:var(--bg)}
p{color:var(--muted);margin:0;font-size:14px}
</style></head><body>
<form method="post" action="/login">
<h1>Lectern</h1>
${error ? "<p>아이디 또는 비밀번호가 맞지 않아요.</p>" : ""}
<input name="user" autocomplete="username" placeholder="아이디" required autocapitalize="off">
<input name="password" type="password" autocomplete="current-password" placeholder="비밀번호" required>
<input type="hidden" name="next" value="${escapeHtml(next)}">
<button type="submit">들어가기</button>
</form></body></html>`;
}
