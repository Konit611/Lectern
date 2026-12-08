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
:root{--bg:#fff;--fg:#111;--muted:#8b8b8b;--field:#f2f2f2;--accent:#ffc72c}
@media (prefers-color-scheme:dark){:root{--bg:#121212;--fg:#f2f2f2;--muted:#9a9a9a;--field:#1f1f1f}}
*{box-sizing:border-box}
body{margin:0;min-height:100dvh;display:flex;flex-direction:column;background:var(--accent);color:#111;font:16px -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}
.hero{flex:1;display:flex;flex-direction:column;justify-content:center;padding:max(48px,env(safe-area-inset-top)) 28px 32px;max-width:440px;width:100%;margin:0 auto}
.mark{width:58px;height:58px;border-radius:16px;background:#111;color:var(--accent);display:grid;place-items:center}
h1{font:900 44px/1 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;letter-spacing:-.04em;margin:22px 0 0}
.tag{font-weight:600;font-size:15px;opacity:.7;margin:10px 0 0}
form{background:var(--bg);color:var(--fg);border-radius:28px 28px 0 0;padding:26px 24px max(36px,env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:10px}
form>*{width:100%;max-width:392px;margin:0 auto}
input{font:inherit;height:50px;padding:0 16px;border:0;border-radius:14px;background:var(--field);color:inherit;outline:none}
input:focus{box-shadow:0 0 0 2px var(--accent)}
button{font:700 16px inherit;height:52px;border:0;border-radius:999px;background:var(--fg);color:var(--bg);margin-top:6px;cursor:pointer}
.err{color:#e8432f;font-size:14px;margin-bottom:2px}
</style></head><body>
<div class="hero">
<div class="mark"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7l8-3 8 3-8 3-8-3z"/><path d="M12 10v10M8 20h8"/></svg></div>
<h1>Lectern</h1>
<p class="tag">고전을 한 문장씩.</p>
</div>
<form method="post" action="/login">
${error ? '<p class="err">아이디 또는 비밀번호가 맞지 않아요.</p>' : ""}
<input name="user" autocomplete="username" placeholder="아이디" required autocapitalize="off" aria-label="아이디">
<input name="password" type="password" autocomplete="current-password" placeholder="비밀번호" required aria-label="비밀번호">
<input type="hidden" name="next" value="${escapeHtml(next)}">
<button type="submit">들어가기</button>
</form></body>
</html>`;
}
