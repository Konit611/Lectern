# Lectern

구텐베르크 고전을 문장 단위로 읽는 웹앱. v0.1은 혼자 쓰는 리더.
스펙은 `docs/specs/S1.md` ~ `S5.md` (원본은 Obsidian `Lectern 2027-01`).

Next.js 16 (App Router) · React 19 · TypeScript strict · Tailwind 4 · Drizzle ORM · Supabase (Postgres) · Vercel

## 로컬 실행

필요한 것: Node 24+ · pnpm · Supabase CLI · Docker (OrbStack)

```sh
pnpm install
supabase start                 # 로컬 Postgres 등 컨테이너 (DB: 127.0.0.1:54322)
cp .env.example .env.local     # BASIC_AUTH_USER / BASIC_AUTH_PASSWORD 채우기
pnpm db:migrate                # drizzle/ 마이그레이션 적용
pnpm db:seed                   # 샘플 책 (2장, 문단 6개, 문장 20개)
pnpm dev                       # http://localhost:3000 → 브라우저가 아이디/비밀번호를 묻는다
```

- `BASIC_AUTH_USER`·`BASIC_AUTH_PASSWORD`가 비어 있으면 모든 요청이 **503**(잠김), 틀리면 **401**.
- 끝나면 `supabase stop`.

## 스크립트

| 명령 | 하는 일 |
|---|---|
| `pnpm dev` | 개발 서버 |
| `pnpm test` | Vitest |
| `pnpm lint` / `pnpm typecheck` | ESLint / TypeScript |
| `pnpm db:generate` | `src/db/schema.ts`를 바꾼 뒤 마이그레이션 SQL 만들기 (`drizzle/`) |
| `pnpm db:migrate` | `DATABASE_URL`의 DB에 마이그레이션 적용 |
| `pnpm db:seed` | 샘플 책 넣기 (다시 실행하면 샘플만 새로) |
| `pnpm db:studio` | Drizzle Studio로 DB 보기 |
| `pnpm import:book <번호>` | 구텐베르크 책 가져오기 (받기 → 파싱 → 문장 분리 → 저장). `--replace`, `--no-llm`, `--yes`. 로그는 `logs/` |
| `pnpm eval:sentences <번호>` | 문장 분리 검사 체크리스트 (`data/eval/`) |

## 배포 (Vercel + Supabase 클라우드)

`main`에 push하면 Vercel이 자동 배포한다. PR은 미리보기 주소가 생긴다 (미리보기도 같은 Basic Auth).

**Vercel 환경 변수** (Project → Settings → Environment Variables, Production·Preview):
- `DATABASE_URL`: Supabase → Connect → **Transaction pooler** (포트 6543) 연결 문자열
- `BASIC_AUTH_USER`, `BASIC_AUTH_PASSWORD`

**운영 DB 마이그레이션**은 자동이 아니다. 스키마를 바꾼 PR을 머지하기 전에 mini에서 직접 적용한다:

```sh
# .env.local에 PROD_DATABASE_URL을 넣어 두고
DATABASE_URL="$(grep ^PROD_DATABASE_URL= .env.local | cut -d= -f2-)" pnpm db:migrate
```

마이그레이션은 추가만 하는 방향으로 만든다 (배포 전에 적용해도 이전 코드가 깨지지 않게).

## 비밀 값

`.env.local`(git 제외)과 Vercel 환경 변수에만 둔다. 원본은 비밀번호 관리자. `.env.example`만 저장소에 올라간다.

## 구조

```
src/app/          화면
src/proxy.ts      v0.1 Basic Auth (Next 16에서 middleware → proxy)
src/lib/          basic-auth, gutenberg/(파서), segment/(문장 분리), import/(가져오기)
src/db/           Drizzle 스키마와 연결
scripts/          seed, import, eval-sentences
drizzle/          마이그레이션 SQL (원본)
supabase/         로컬 스택 설정
data/raw/         받은 구텐베르크 원본 HTML (다시 받지 않기 위해 보관)
docs/specs/       에이전트 작업 스펙
```
