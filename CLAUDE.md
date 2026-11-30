# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

CNC equipment parts inventory management system (Korean/Vietnamese bilingual). React + TypeScript frontend with Express backend for auth, Supabase PostgreSQL for all data operations.

## Commands

```bash
npm run dev              # Run frontend (Vite:5173) + backend (Express:3001) concurrently
npm run dev:client       # Frontend only
npm run dev:server       # Backend only (cd server && node index.js)
npm run build            # Production build (vite build → dist/)
npm run lint             # ESLint (flat config)
npm run lint:i18n        # ko.json / vi.json key parity
npm run lint:contrast    # WCAG AA contrast of the design values in src/styles/tokens.ts (Node 22.18+)
npm run preview          # Preview production build
```

Server dependencies are separate: `cd server && npm install`

## Architecture

**Data flow:** Components → Zustand stores (`use[Feature]Store`) → Services (`[feature].service.ts`) → Supabase client directly

- Frontend services call Supabase JS client directly for all CRUD operations
- Express server is only used for **custom authentication** (POST `/api/auth/login`) using bcryptjs against a `users` table
- Vite dev server proxies `/api` requests to `localhost:3001`
- In production, Express serves the built React app from `dist/`

**Key directories:**
- `src/store/` — Zustand stores with `persist` middleware (localStorage)
- `src/services/` — Supabase data access layer
- `src/pages/` — Route-level page components
- `src/components/` — Shared UI components (Layout, forms, tables)
- `src/i18n/` — i18next config + `locales/ko.json`, `locales/vi.json`
- `src/types/database.types.ts` — Complete Supabase schema types
- `server/` — Express server (separate package.json and node_modules)

## Database (Supabase)

Tables: `parts`, `inventory`, `inbound`, `outbound`, `suppliers`, `users`, `departments`

- UUIDs for all primary keys
- Parts use codes like MT001, MT002
- `inventory` links to `parts` via `part_id` FK
- `inbound`/`outbound` link to `parts` and `suppliers` via FKs
- User roles: `admin`, `manager`, `user`

## Auth

Custom auth (not Supabase Auth). Login endpoint validates email+password with bcrypt against `users` table using Supabase service role key. Frontend stores session in Zustand auth store. `ProtectedRoute` component guards authenticated routes.

## Tech Stack

- **UI**: Ant Design 5 + Tailwind CSS 4 (look: `src/styles/` — see "화면 스타일")
- **State**: Zustand 5 with persist
- **Routing**: React Router 7
- **Charts**: Recharts
- **i18n**: i18next (ko/vi, default: ko)
- **Excel**: XLSX library for export
- **Dates**: dayjs

## Environment Variables

Required in `.env.local`:
```
VITE_SUPABASE_URL=        # Supabase project URL (used by frontend + server)
VITE_SUPABASE_ANON_KEY=   # Supabase anon key (frontend)
SUPABASE_SERVICE_KEY=     # Supabase service role key (server only)
PORT=3001                 # Express server port
NODE_ENV=development      # development | production
```

## Deployment

Vercel with `vercel.json`: region `icn1` (Seoul), SPA rewrites, security headers. Build output: `dist/`.

## 화면 스타일 (2026-11-27 WorkBoard 스타일 적용 이후)

mro_inventory 와 같은 방식이다 (두 앱이 같은 디자인 값·화면 틀을 쓴다). 자세한 확인 자료는 `docs/restyle/README.md`.

- 색·글꼴·모서리·행 높이 값은 **`src/styles/tokens.ts` 한 곳**에만 적는다 (라이트/다크 두 벌). 다른 파일에 `#hex`·`rgb()` 를 직접 쓰지 않는다.
  - CSS 는 `var(--accent)` 같은 변수로, antd 는 `src/styles/antdTheme.ts`, 차트(recharts)는 `useChartTheme()` (`src/components/chartTheme.ts`) 로 읽는다. `theme.useToken()` 으로 색을 꺼내 인라인에 넣지 않는다.
  - CSS 변수는 빌드할 때 `vite.config.ts` 의 `theme-boot` 가 tokens.ts 에서 만들어 `index.html` 의 `<head>` 에 넣는다 (`src/styles/themeBoot.ts`). 앱의 JS 가 도착하기 전 첫 화면부터 맞는 테마로 그리기 위해서다. `index.html` 에 색을 직접 적지 말 것.
  - 한곳 관리 대상은 색과 앱 전체가 같이 쓰는 크기(모서리·행 높이·상단바·메뉴 폭)다. 한 규칙에서만 쓰는 여백·글자 크기는 `src/styles/app.css` 에 숫자로 둔다.
  - 값을 바꾸거나 더하면 `npm run lint:contrast` 로 글자 대비(WCAG AA 4.5:1)를 확인한다. 새 글자/배경 조합은 `scripts/check-contrast.mjs` 의 목록에 추가.
- **색은 상태 표시에만** 쓴다 (정상 ok · 주의 warn · 위험 danger · 선택/진행 accent). 단순 숫자·위치·공장 코드에 색을 입히지 않는다.
  - 지금 있는 예외 (늘리면 여기에 적는다): ① 대시보드 차트의 계열 구분색 (입고 `viz1`, 출고 `viz2`), ② 역할 태그 중 "시스템 관리자" 하나의 강조, ③ 입고 유형(신품·보증수리·유상수리) 태그와 행 바탕 — 원래 화면의 구분을 유지하려고 state 색(accent·ok·warn)으로 옮겼다.
  - `Tag` 는 `color="success|processing|error|warning"` 또는 색 없음. `green`·`blue`·`red`·`orange` 같은 antd 기본 색 이름 금지 (디자인 값을 따르지 않고 다크에서 대비가 깨진다). 상태 태그의 뜻은 그대로 옮긴다: 초록→success, 파랑→processing, 빨강→error, 주황→warning.
- 페이지에 `style={{...}}` 를 새로 쓰지 않는다. `src/styles/app.css` 의 클래스(`toolbar`, `stats`, `fill`, `muted`, `t-danger` …)를 쓰고, 없으면 거기에 추가한다. 페이지 제목은 `PageHeader`, 숫자 카드는 `StatCard`, Tailwind 색 클래스(`bg-gray-…`, `text-blue-…`)는 쓰지 않는다.
  - 남아 있는 인라인 스타일은 계산된 값뿐이다: 열 너비 조절(`ResizableTable`)과 대시보드 차트 범례 글자색 `style={chart.legendText}` 1곳.
- 화면 틀: 상단바(`components/layout/TopBar.tsx`: 메뉴 접기·앱 이름·공장 선택·언어·계정/로그아웃) + 왼쪽 메뉴(`Sidebar.tsx`: 메뉴 항목·화면 테마) + 작업면(`MainLayout.tsx`). 페이지만 스크롤된다.
- 다크 모드: `<html data-theme="light|dark">`. 선택(라이트/다크/시스템)은 `theme.store.ts` 가 브라우저(`mt-theme-storage`)에 저장한다. 화면을 고치면 라이트·다크 둘 다 확인.
  - 저장된 값은 믿지 않는다: `theme.store.ts` 의 `merge` 가 `light|dark|system` 이 아닌 값을 `system` 으로 바꾼다 (TypeScript 타입은 localStorage 내용을 보장하지 않는다 — mro_inventory 에서 검증이 없을 때 깨진 값 하나로 로그인 화면까지 빈 화면이 됐다). 저장하는 설정을 늘릴 때도 같은 식으로 검증할 것.
  - 테마를 정하는 규칙은 두 군데에 같은 내용으로 있다: `resolveTheme()` + zustand persist (앱) 과 `themeBoot.ts` 의 `bootScript()` (JS 도착 전 index.html). 한쪽을 바꾸면 다른 쪽도 바꾼다.
    - 저장값의 `version` 규칙도 같아야 한다: zustand 는 version 이 숫자이고 `THEME_STORAGE_VERSION`(0) 과 다르면 저장값을 버린다 → `bootScript()` 도 버린다 (감사 MT-RESTYLE-02: 다르면 첫 화면과 앱 기동 후 색이 뒤집혔다). 버전을 올리거나 `migrate` 를 넣으면 bootScript 도 같이 고칠 것.
- 함정: antd `darkAlgorithm` 은 준 색을 그대로 쓰지 않고 더 어둡게 바꾼다 (태그·삭제 버튼 글자가 AA 아래로 떨어진다). `antdTheme.ts` 의 `exactColours` 가 원래 값으로 되돌리므로 지우지 말 것.
- `message.success()`·`Modal.confirm()` 같은 정적 호출은 `ConfigProvider` 밖(antd 가 따로 만든 React 루트)에서 그려진다 → `AntConfigProvider.tsx` 의 `StaticHolder` 가 테마·언어를 넘겨준다 (없으면 다크에서 삭제 확인창·알림만 밝게 나온다).
  - `StaticHolder` 는 테마 store 와 i18n 을 직접 구독한다. `holderRender` 에 그때의 theme 객체를 넘기는 방식으로 되돌리지 말 것 — 이미 떠 있는 알림이 테마 전환을 따라가지 못하고 이전 색으로 남는다.
- 베트남어가 한국어보다 길다. 표의 상태·역할·유형 열 너비, 버튼·세그먼트 글자는 베트남어로도 잘리지 않는지 확인한다 (`docs/restyle/tools/shoot.mjs` 가 찍으면서 검사).
- 휴대폰 화면은 대상이 아니다 (PC 폭 1280px 이상 기준).
- 화면 확인은 운영 DB 가 아닌 로컬 임시 Supabase + 지어낸 데이터로 한다 (`docs/restyle/README.md` 의 "다시 돌려 보려면").

## Path Aliases

`@/*` maps to `src/*` (configured in vite.config.ts and tsconfig).
