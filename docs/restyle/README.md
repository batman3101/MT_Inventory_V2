# 화면 스타일 변경 (ALMUS WorkBoard 와 같은 인상) — 확인 자료

브랜치 `feat/workboard-style`, 기준 커밋 `adb5323` (= 작업 시작 시점 `origin/main`, 2026-11-27).
코드 커밋 `6fc73eb`(스타일 전체) + `3353040`(표 가로 스크롤 폭 되돌림) + `2129d6c`(Codex 감사 지적 MT-RESTYLE-01·02 수정)
+ 주인 승인으로 넣은 기존 결함 수정 2건: `94dd6ca`(Excel 일괄 등록 무반응, MT-EXISTING-01), `f06c675`(화면의 한국어 직접 문구 → 번역 키), 그리고 감사 2 의 Excel 일괄 등록 무결성 수정 `0c73071`(`docs/audits/restyle-fix-response-2-2026-11-27.md`, 원문 `bulk-import-audit2-result.txt`).
감사 3 수정 `2622025`(1904 날짜 체계, 응답 유실 후 재시도 — `docs/audits/restyle-fix-response-3-2026-11-27.md`, 원문 `bulk-import-audit3-result.txt`). **병합 전 확인:** 저장소의 RLS 정책 파일 그대로인 DB 에서는 재고 일괄 등록이 막힌다(처리 문서 3장).
"변경 후" 스크린샷과 화면 대비 수치는 `f06c675` 기준이다(`0c73071` 은 Excel 창의 동작·문구만 바꾸고 화면 스타일은 바꾸지 않음). 빌드·타입·lint·테마 검증 수치는 `2622025` 기준.
감사 보고서와 지적별 처리 결과: `docs/audits/restyle-adversarial-audit-2026-11-27.md`, `docs/audits/restyle-fix-response-2026-11-27.md`.

기능·데이터 흐름·API·DB 는 바꾸지 않았고 화면 모양만 바꿨다. 방식은 같은 날 끝난 mro_inventory 작업(PR #4, `2a47447`)과 같다:
Ant Design 은 그대로 두고 색·글꼴·모서리·행 높이·화면 틀을 WorkBoard 에 맞췄다. 디자인 값·테마 코드는 mro_inventory 의 것을 거의 그대로 가져왔고(두 앱이 같은 값을 쓴다),
mro_inventory 감사(`docs/audits/restyle-*` in mro_inventory)에서 나온 결함 5가지는 처음부터 막았다 (아래 "자동 확인 결과").

## 무엇이 어디에 있나

| 내용 | 위치 |
|---|---|
| 디자인 값 (색·글꼴·모서리·행 높이, 라이트/다크) | `src/styles/tokens.ts` — 한 곳 (mro_inventory 와 같은 값) |
| 그 값을 antd 에 넘기는 곳 | `src/styles/antdTheme.ts` |
| 화면 틀·공통 클래스 | `src/styles/app.css` (색은 전부 `var(--…)`) |
| 라이트/다크/시스템 선택과 저장 (저장값 검증 포함) | `src/store/theme.store.ts`, `src/components/ThemeSwitcher.tsx` |
| 앱 JS 가 오기 전 첫 화면의 테마 (index.html 에 넣는 CSS 변수·스크립트) | `src/styles/themeBoot.ts`, `vite.config.ts` 의 `theme-boot` |
| 정적 알림·삭제 확인창이 테마를 따르게 | `src/AntConfigProvider.tsx` 의 `StaticHolder` |
| 화면 틀 | `src/components/layout/TopBar.tsx`, `Sidebar.tsx`, `MainLayout.tsx` |
| 페이지 제목·숫자 카드·차트 색 | `src/components/PageHeader.tsx`, `StatCard.tsx`, `chartTheme.ts` |
| 지켜야 할 규칙 | 저장소 루트 `CLAUDE.md` 의 "화면 스타일" |

## 기능은 그대로, 자리만 바뀐 것 (mro_inventory 와 같은 배치)

| 기능 | 변경 전 | 변경 후 |
|---|---|---|
| 공장 선택 (ALT / ALV) | 사이드바 아래 버튼 | 상단바 오른쪽. 누를 때의 동작은 같다: system_admin 은 공장 전환, 그 외는 다른 공장을 읽기 전용으로 봄(관찰 모드) |
| 관찰 모드 표시 | 선택 버튼이 주황색 + 깜박이는 점, 본문 위 안내 띠 | 선택된 공장 칸이 주황(warn) 바탕 + 점 (깜박임 없음), 본문 위 안내 띠는 그대로 |
| 언어 전환 | 사이드바 아래 국기 버튼 (🇰🇷/🇻🇳, Windows 에선 "KR"/"VN" 글자로 보임) | 상단바 오른쪽 KO / VI. 저장 위치(`localStorage.language`)는 같다 |
| 로그아웃, 내 이메일 | 사이드바 아래 (이메일 글자 + 빨간 로그아웃 버튼) | 상단바 맨 오른쪽 동그란 버튼 → 계정 팝업 (이름·이메일·역할·로그아웃) |
| 메뉴 접기 (새로 생김) | 없음 (PC 에서는 항상 펼침, 휴대폰 폭에서는 서랍 메뉴) | 상단바 맨 왼쪽 버튼, 메뉴 전체를 숨김 (WorkBoard 와 같음) |
| 화면 테마 (새로 생김) | 없음 | 사이드바 아래 (라이트 / 다크 / 시스템) |
| 앱 이름·로고 | 사이드바 위 | 상단바 왼쪽 |
| 사이드바의 작업자 그림(`worker2.png`) | 사이드바 아래 | **없앰** (WorkBoard·mro_inventory 에 없는 장식. 기능 아님) |
| 휴대폰 폭의 서랍 메뉴 | 768px 미만에서 상단 ≡ 버튼 → 서랍 | **없앰** (이번 작업은 PC 1280px 이상만 대상) |

메뉴 항목(8개)과 순서, 권한별 노출은 그대로다. 원래도 사이드바에 역할별 필터가 없었다 (사용자 관리 화면은 페이지 안에서 권한을 확인해 403 화면을 보여 준다 — 그대로).

## 스크린샷 (`screenshots/`)

파일 이름: `<before|after>-<light|dark>-<ko|vi>-<화면>.png`, 창 폭 1440px, 화면 전체 (페이지가 길면 창을 늘려 한 장에).

- `before/` 58장 — 기준 커밋 `adb5323` 에서 찍음. 화면 9개(Login, Dashboard, Inventory, Parts, Inbound, Outbound, Suppliers, Users, Analytics) + 창 6개(부품 추가, 부품 상세, 새 입고, 삭제 확인, 새 출고, Excel 일괄 등록), 라이트·다크 × 한국어·베트남어.
  변경 전에는 다크 모드가 없어서 `before-dark-*` 는 PC 를 다크로 두어도 라이트와 같게 나온다는 것을 보여 준다.
- `after/` 68장 — `f06c675` 에서 찍음. 위와 같은 구성 + 한국어에는 계정 팝업·메뉴를 닫은 모습, 그리고 관찰 모드(일반 사용자가 다른 공장을 볼 때) 2장(`after-*-ko-observer.png`).
- Login 은 언어 전환이 로그인 뒤에만 있어 한국어만 있다 (변경 전·후 같음).
- 찍기 전에 **주소·페이지 제목·창 제목**을 앱의 번역 파일 글자로 확인하고, 다르거나 로그인 화면이 보이면 멈춘다 (mro_inventory 감사 RESTYLE-02: 엉뚱한 버튼을 눌러 로그인 화면이 "모달"로 찍혔던 일). 버튼은 페이지 영역 안에서 이름으로 찾는다. 결과 원문: `shoot-result.txt`.

**찍은 방법.** 운영 DB 에는 접속하지 않았다. PC 안에 임시 Supabase(테스트용 DB)를 띄우고 저장소의 `database/*.sql` 로 테이블을 만든 뒤, 지어낸 데이터(`tools/seed.sql`: 부품 32, 공급업체 16, 입고 80, 출고 160 …)를 넣고 임시 계정으로 로그인해 찍었다.
화면에 보이는 사람·업체 이름은 모두 가짜다. 로그인은 저장소의 Express 서버(`server/index.js`)를 이 임시 DB 에 연결해 그대로 썼다.

## 자동 확인 결과

| 확인 | 결과 | 원문 |
|---|---|---|
| 빌드·타입·lint·i18n | 빌드 통과. `tsc`(app) 오류 89건 = 기준 89건, 오류 목록 동일(새 오류 0). `tsc`(node) 0건. lint 0건(기준도 0). ko/vi 키 443개 일치 | `checks-result.txt` |
| 디자인 값의 글자/배경 대비 (WCAG AA: 글자 4.5:1, 입력칸 테두리 3:1) | 라이트 39쌍·다크 39쌍 모두 통과 (mro_inventory 33쌍 + 이 앱의 입고 유형 행 바탕 6쌍) | `token-contrast-result.txt` (`npm run lint:contrast`) |
| 실제 화면의 글자 대비 (axe-core `color-contrast`) | 46개 화면 상태(라이트·다크 각각: 로그인 1 + ko·vi × 8화면 + 창 3개 + 삭제 확인창 + 계정 팝업 + 관찰 모드)에서 위반 0건 · 글자 6,924개 통과 · 894개 자동 측정 불가 | `contrast-scan-result.txt` |
| 테마 전환·저장, 메뉴 접기, 언어·공장 전환, 관찰 모드, 로그아웃 | 동작함 (관찰 모드: 안내 띠 표시·"새 입고" 비활성, 자기 공장으로 돌아가면 해제) | 같은 파일 끝부분 |
| 깨진 테마 저장값 (mro RESTYLE-01) | 잘못된 문자열·null·숫자·객체·`__proto__`·깨진 JSON 등 14가지 + 정상 3가지 모두 로그인 화면이 뜸 (개발 서버·배포용 빌드) | `verify-theme-result.txt` 01 |
| 앱 JS 가 오기 전 첫 화면의 색 (mro RESTYLE-04, MT-RESTYLE-02) | 저장한 테마와 PC 설정이 반대여도 처음부터 저장한 테마의 바탕색. 저장값 version 이 0 이 아닌 숫자(99, -1)면 앱과 똑같이 저장값을 무시하고 PC 설정을 따름 (개발·배포 빌드, 13가지 조합) | 같은 파일 04 |
| 떠 있는 알림이 테마를 따르는지 (mro RESTYLE-03) | 이미 떠 있는 알림이 라이트→다크→라이트→다크→시스템 전환을 바로 따름, 언어를 바꿔도 남아 있음 (**개발 서버만** — 아래 한계) | 같은 파일 03 |
| 삭제 확인창(정적 `Modal.confirm`)이 테마를 따르는지 | 라이트·다크·라이트 모두 화면 테마와 같은 색 (개발·배포 빌드). 변경 전에는 antd 가 "Static function can not consume context like dynamic theme" 경고를 냈고, 변경 후 0건 | 같은 파일 05, `shoot-result.txt` |
| 개발 서버와 배포용 빌드의 스타일 차이 (CSS 적용 순서) | 라이트·다크 각 18개 요소 × 10개 속성 계산값 동일 (차이 0) | 같은 파일 끝 |
| 글자 잘림 (제목·버튼·표 머리글·태그·세그먼트, 표 칸) | 머리글·버튼·태그·상단바·메뉴: 변경 전 10건 → 변경 후 4건 (부품 화면 베트남어 머리글 2개 × 라이트·다크, 아래 "남은 것"). 표 칸은 이 앱이 원래 한 줄+"…" 로 자르는 설계라 긴 이름은 그대로 잘림 | `shoot-result.txt` |
| 대시보드 최근 활동의 수량 (감사 MT-RESTYLE-01) | 긴 부품명이어도 "(수량 단위)" 가 숨는 줄 0개 — 1440·1280·1024px × 라이트·다크 × ko·vi, 개발·배포 빌드. 수정 전에는 1440·1280px 에서 2줄, 1024px 에서 10줄 전부 숨음. `shoot.mjs` 가 찍을 때마다 같이 검사 | `verify-theme-result.txt` 끝, `shoot-result.txt` |
| 차트 회색 대비 (mro 지적) | 이 앱의 차트는 대시보드 선 그래프 1개(계열 2개 = `viz1`·`viz2`)뿐이라 회색 계열이 쓰이지 않는다. 축 글자는 `ink-2` | — |

자동 측정 불가 890개는 주로 ① 차트 안의 글자(SVG 라 도구가 배경을 못 읽음 — 값은 `ink-2`, 토큰 검사에서 확인) ② 가로로 넘치는 표에서 고정된 "작업" 열 밑에 깔린 칸이다.

## 다시 돌려 보려면

`tools/` 의 스크립트는 프로젝트 의존성이 아닌 `playwright-core`·`axe-core` 를 쓴다 (프로젝트에 패키지를 추가하지 않으려고 저장소 밖 폴더에 설치해 실행했다).

1. 임시 Supabase: 빈 폴더에서 `supabase init` → 다른 프로젝트와 겹치지 않게 포트를 바꿈(이번엔 55720~55729, studio·storage·realtime 끔) →
   `database/db_setup.sql`, `db_migration.sql`, `multi_factory_migration.sql`, `inbound_type_migration.sql`, `multi_factory_rpc.sql` 을 이어 붙여 첫 마이그레이션으로 → `tools/seed.sql` 을 `supabase/seed.sql` 로 → `supabase start`.
   저장소 SQL 을 그대로 쓰면 안 되는 곳이 있어 **임시 DB 에서만** 고쳤다 (저장소 파일은 그대로):
   - `db_setup.sql` 의 정책 "일반 관리자 사용자 관리" 는 정책 안에 `NEW.role` 을 써서 실행되지 않음 → 그 문장만 뺌.
   - `multi_factory_rpc.sql` 의 `get_latest_part_prices` 는 `column reference "part_id" is ambiguous` 오류 → 안쪽 `SELECT DISTINCT part_id` 에 별칭을 붙임. (운영 DB 의 함수가 이 파일과 같은지는 확인하지 않았다. 운영에 접속하지 않았기 때문이다.)
   - 앱 타입(`database.types.ts`)이 읽는데 SQL 파일에 없는 열(users 의 `position` 등, parts 의 `updated_by`)을 추가, 화면 확인용이라 RLS 를 끄고 anon 에 권한을 줌.
2. 로그인 서버: `cd server && VITE_SUPABASE_URL=… SUPABASE_SERVICE_KEY=… PORT=… node index.js` (이 PC 는 3001 을 다른 프로젝트가 써서 3071 로 띄우고, Vite 프록시만 임시 설정으로 바꿨다 — 커밋하지 않음).
3. `VITE_SUPABASE_URL=… VITE_SUPABASE_ANON_KEY=… npx vite --port 5188` (배포용 빌드 확인은 `vite build` + `vite preview --port 5189`).
4. `SHOT_EMAIL=admin@example.com SHOT_PASSWORD=restyle-local-1 node shoot.mjs after <폴더> light,dark ko,vi` (관찰 모드 사진은 `OBSERVER_EMAIL=user.alv@example.com` 추가) / `node contrast-scan.mjs` / `node verify-theme.mjs http://localhost:5188 dev <폴더>`
   - 저장소 밖 폴더에 복사해 돌릴 때는 `LOCALES_DIR=<저장소>/src/i18n/locales` 를 준다. `MODALS=0` 은 창을, `PAGES=0` 은 화면을 뺀다.
   - 포트는 쓰기 전에 `127.0.0.1` 과 `[::1]` 둘 다 비어 있는지 확인한다.

## WorkBoard·mro_inventory 와 다르게 남은 것

- **antd 부품의 생김새**: 표의 정렬·필터 아이콘, 페이지 번호, 달력, 드롭다운, 탭, 업로드 상자는 antd 모양 그대로다 (색·모서리·글꼴만 맞춤). WorkBoard 는 직접 만든 부품이라 세부가 다르다 (mro_inventory 와 같음).
- **표가 카드 안에 있다**: WorkBoard 는 표를 작업면에 바로 놓는다. 기존 화면 구조(카드 안의 검색줄 + 표)를 유지했다 (mro_inventory 와 같음).
- **표의 고정 "작업" 열과 가로 스크롤**: 부품·입고·출고·공급업체·사용자 표는 열 합계가 화면보다 넓어 가로로 스크롤되고, 오른쪽 고정 "작업" 열 밑에 다른 열 일부가 깔린다 (변경 전과 같음). 넓히면 단가·유형 열이 숨어서 스크롤 폭은 원래 값으로 되돌렸다(`3353040`).
- **부품 화면 베트남어 머리글 2개 잘림**: "Tên phụ tùng"·"Tên tiếng Việt" 열은 폭이 지정되지 않은 열이라 남는 폭(80px)만 받는다. 변경 전에도 잘렸다(90px). 근본적으로는 표의 열 구성을 바꿔야 해서 손대지 않았다.
- **mro_inventory 와 다른 점**: 이 앱의 상단바에는 로그인 계정 이름 첫 글자를 쓴다(같음), 공장 칸은 관찰 모드일 때 주황으로 표시한다(이 앱에만 있는 기능). 로그인 화면은 ALMUS 심볼 그림을 그대로 쓴다(mro 는 워드마크를 테마 색으로 칠함 — 이 앱에는 워드마크 파일이 없다).
- **글꼴 IBM Plex Mono 는 넣지 않았다**: 고정폭 글꼴을 쓰는 곳이 없다. 숫자는 Inter 의 같은 폭 숫자(`tabular-nums`).
- **상단바**: WorkBoard 의 검색·알림·도움말은 이 앱에 기능이 없어 넣지 않았다.

## 주인 확인이 필요한 것 (색의 뜻·자리)

1. **입고 유형 색**: 신품(파랑)·보증수리(초록)·유상수리(주황) 태그와 행 바탕을 state 색 accent·ok·warn 으로 옮겨 구분을 유지했다. "색은 상태에만" 원칙의 예외로 `CLAUDE.md` 에 적었다. 신품을 색 없이 둘지 결정이 필요하다.
2. **역할 태그**: 관리자(빨강)·매니저(파랑)·사용자(초록) → "시스템 관리자"만 강조하고 나머지는 회색 (mro_inventory 와 같은 규칙). 공장 코드·위치 태그의 파랑도 회색으로.
3. **숫자 카드 색**: 단순 개수(총 재고, 총 건수, 금액 등)의 파랑·초록을 없애고 본문 색으로. 상태인 것만 색: 재고 부족(대시보드 주의·재고 화면 위험), 재고 없음(위험), 0 이면 정상(초록).
4. **대시보드 차트**: 입고 초록·출고 빨강 선 → WorkBoard 차트 색 파랑(`viz1`)·주황(`viz2`). 최근 입고/출고 목록의 화살표도 회색으로.
5. **상태 태그**: 부품·공급업체의 ACTIVE/NEW/INACTIVE/DISCONTINUED 는 뜻을 그대로 옮김 (초록→success, 파랑→processing, 빨강→error, 주황→warning).
6. **사이드바 작업자 그림을 없앴다**, **휴대폰 서랍 메뉴를 없앴다** (위 표).

## 확인하지 못한 것과 남은 위험

- 운영 데이터·운영 DB 함수와 같은 조건인지는 모른다 (임시 DB 는 저장소 SQL + 위의 임시 수정으로 만들었다).
- **떠 있는 알림의 테마 전환(03)은 개발 서버에서만 자동 확인했다.** 배포용 빌드는 파일 하나로 묶여 바깥에서 antd 를 부를 수 없다. 같은 코드 경로(`StaticHolder`)를 쓰는 삭제 확인창(05)은 배포 빌드에서 확인했다.
  - Excel 일괄 등록의 정적 알림(형식 오류 등)은 `94dd6ca` 이후 실제로 뜨며, 라이트·다크에서 화면 테마 색으로 나오는 것을 확인했다 (`bulk-import-and-i18n-result.txt`). 다만 "이미 떠 있는 알림이 테마 전환을 따라가는지"는 알림이 3초 만에 사라지고 그동안 창이 메뉴를 가려 자동화하지 않았다.
- 브라우저는 Chromium 하나, 폭은 1440px 만 (1280px·확대 배율 미확인). 실제 Google Fonts 를 받은 상태로 찍었다.
- 열리는 팝업류 중 필터·달력·드롭다운 목록, 단가 빠른 수정 팝오버는 찍지 않았다. Excel 일괄 등록 미리보기는 시험 중 캡처만 했다(저장소에는 결과 원문만).
- system_admin 과 일반 사용자(관찰 모드)만 로그인해 봤다. admin·viewer 역할로는 화면을 보지 않았다.
- 원래부터 있던 것: 사용자 화면의 한국어 직접 글자는 `f06c675` 에서 번역 키로 옮겼다. 남은 것은 store·service 계층의 오류 대체 문구(서버 메시지가 없을 때만 쓰임, 목록은 처리 문서). 입고 화면을 열 때 antd 의 "useForm 이 Form 에 연결되지 않음" 경고, 로그아웃 때 "calling notice in render" 경고가 콘솔에 남는다(둘 다 기준 커밋에서도 같음).
- 배포 환경에 인라인 스크립트를 막는 `Content-Security-Policy` 가 생기면 첫 화면 선적용 스크립트가 막힌다 (지금 `vercel.json` 에는 없음). 그 경우 앱은 정상 동작하고 JS 가 오기 전 첫 화면만 라이트 바탕이 된다 (코드상 추정, 시험 안 함).
