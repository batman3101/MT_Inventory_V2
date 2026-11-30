# MT_Inventory_V2 화면 개편 브랜치 적대적 감사 — 2026-11-27

**결론: 이번 변경에서 확인한 새 지적은 Medium 1건·Low 1건이다.** 대시보드 최근 활동의 수량이 말줄임에 함께 숨는 회귀와, 저장 테마 버전이 다를 때 첫 화면 색이 뒤집히는 경계 결함을 수정할 필요가 있다. 별도로 Excel 일괄 등록 무반응은 **기준 커밋에도 존재하는 Medium 1건**으로 재현·원인 확인했다. 전체 등록 지적은 **Critical 0 / High 0 / Medium 2 / Low 1 = 3건**, 그중 변경 유발 2건·기존 1건이다.

빌드·lint·번역 키·토큰 대비 검사는 통과했다. 앱 타입 검사는 실패하지만, 기준과 최종 모두 89건이며 위치를 제외한 오류 목록이 동일하다. API·DB·인증·권한 분기 변경은 정적 비교에서 발견하지 못했다. 실제 DB를 사용한 기능 통합 검증이나 배포 승인 결과는 아니다.

## 1. 고정한 범위와 증거 경계

- 작업공간: `C:/Users/USER/orca/workspaces/MT_Inventory_V2/workboard-style`
- 브랜치: `feat/workboard-style`
- 시작 확인 HEAD: `e26906bbec07e943f5f5f395d8a217b85605bf5e` — 요청과 일치.
- 기준: `adb53231051a19ae3fd61afdf95d2d847add6587`; 비교 범위 `adb5323..e26906b`.
- 커밋: `6fc73eb8` → `33530404` → `e26906bb`.
- 작성자 보고서: `C:/Users/USER/AppData/Roaming/orca/chat-scratch/3faf620029c4f14b01537007175f28c4/mt-restyle-worker-report.md`.
- mro 참조: `C:/Work Drive/APP/mro_inventory`의 로컬 `origin/main` = `2a47447f10980fa5850a881253611e061d3db697`. `git show origin/main:docs/audits/restyle-adversarial-audit-2026-11-27.md`, `restyle-fix-response-2026-11-27.md`, 테마 소스를 읽었다. fetch·checkout·main 변경 없음.
- WorkBoard 참조: `C:/Work Drive/APP/ALMUS-CNC-WORKBOARD/apps/web/src/styles/prototype.css`, `app.css` 읽기만 수행.
- 제품 코드 수정·커밋·push·PR·마이그레이션·운영 Supabase 접속 없음. 임시 DB나 Express 서버도 만들지 않았다. 기존 3001 포트는 사용하지 않았다.
- 브라우저 검증은 (a) 실제 로컬 `/login`, (b) 실제 컴포넌트를 가져오는 별도 검사 페이지로 구분했다. (b)는 Zustand에 합성 사용자·공장·활동을 주입한 **컴포넌트 검사**이며 로그인 성공, 서버 권한, 데이터 저장을 증명하지 않는다. 보호 라우트로 진입해 서버 인증을 시험한 것이 아니다.
- 개발 서버 127.0.0.1:5197, 로컬 빌드 preview 127.0.0.1:5198. 개발/검사용 빌드의 Supabase URL은 사용하지 않는 `http://127.0.0.1:59998`, 키는 무효한 검사 문자열로 강제했다. 브라우저에서 해당 로컬 Vite 출처 외 요청과 `/api` 요청을 차단했다. Google Fonts도 차단했으므로 브라우저 치수는 폴백 글꼴 조건이다.

## 2. 지적

| ID | 심각도 | 유입 구분 | 핵심 문제 | 증거 수준 |
|---|---|---|---|---|
| MT-RESTYLE-01 | Medium | 이번 변경 | 최근 입출고 활동의 수량·단위가 부품명과 함께 잘리고 확인 수단이 없음 | 실제 Dashboard 컴포넌트 + 합성 상태, CSS·기준 diff |
| MT-RESTYLE-02 | Low | 이번 변경, mro에서 복사된 미포함 경계 | 저장 테마 버전 불일치 시 첫 화면과 앱 기동 후 테마가 다름 | 실제 `/login`, 개발·로컬 배포 빌드 모두 재현 |
| MT-EXISTING-01 | Medium | 기준부터 존재 | Excel 일괄 등록에서 파일 선택 후 아무 동작도 하지 않음 | 기준·최종 컴포넌트 재현 + 설치된 antd 구현 확인 |

### MT-RESTYLE-01 — 최근 활동의 핵심 수량이 말줄임에 포함됨

- **위치:** `src/pages/Dashboard.tsx:163`, `src/styles/app.css:26`, `src/styles/app.css:88`, `src/styles/app.css:134`, `src/styles/app.css:137`.
- **문제:** 이전 `List.Item`의 활동 문자열을 새 `<div className="what ell">{item.text}</div>`로 옮겼다. 이 문자열은 `부품코드 - 부품명 (수량 단위)` 전체다. `overflow:hidden; white-space:nowrap; text-overflow:ellipsis`와 고정된 두 열 배치 때문에 긴 이름 뒤의 수량이 숨는다. 해당 요소에 title·Tooltip·펼치기·상세 링크가 없어서 그 활동 항목 안에서 숨은 수량을 확인할 수 없다. 날짜는 별도 고정 영역으로 남는다. 이는 DB 값 변경이 아니라 화면의 정보 접근 회귀다.
- **재현:** 1280×800 또는 1440×800에서 사이드바를 열고 Dashboard에 다음 활동을 표시한다. 부품명은 커밋된 `docs/restyle/tools/seed.sql`에도 사용하는 예제다.
  - `part_code: MT002`
  - `part_name: Ball screw support bearing (long name for width check)`
  - `quantity: 36`, `part_unit: EA`, `created_at: 2026-11-27T09:00:00`
- **실측:** 독립 검사 페이지에서 실제 `Dashboard`에 같은 활동 상태를 주고 `.lines .what`의 치수를 읽었다.

```text
1440px: clientWidth=364, scrollWidth=487, title=null, textOverflow=ellipsis
1280px: clientWidth=284, scrollWidth=487, title=null, textOverflow=ellipsis
1024px: clientWidth=156, scrollWidth=487
800px:  clientWidth=44,  scrollWidth=487
```

1280px 이미지를 직접 확인했으며 `MT002 - Ball screw support bearing (lon...`까지만 보이고 `(36 EA)`가 숨었다. 1440px에서도 넘침을 확인했다. 1024px에서는 짧은 `MT001 - Spindle bearing (128 EA)`도 clientWidth 156 / scrollWidth 233으로 잘렸다. 휴대폰 전용 이슈가 아니다. 기준 소스는 이 위치에 `.ell`을 적용하지 않은 `List.Item`이었다. 기준 전체 화면의 새 실행 비교는 하지 않았다.
- **작성자 검사에서 빠진 이유:** `docs/restyle/tools/shoot.mjs:122`의 잘림 검사 선택자에 `.lines .what`이 없다. 따라서 보고된 “잘림 4건”이 전체 화면의 정보 손실이 네 곳뿐이라는 증거는 아니다.
- **권장 수정:** 수량·단위를 별도 축소되지 않는 요소로 분리하고 부품명만 말줄임하거나, 활동을 줄바꿈한다. 이름 전체도 키보드와 포인터로 확인할 수 있게 한다. 1440·1280·좁은 PC 창과 긴 한국어/베트남어 이름을 검사에 추가한다.

### MT-RESTYLE-02 — 저장 테마 버전 불일치에서 선적용 규칙과 hydration 규칙이 다름

- **위치:** `src/styles/themeBoot.ts:21`, `src/styles/themeBoot.ts:22`, `src/store/theme.store.ts:29`; 검사 누락은 `docs/restyle/tools/verify-theme.mjs:46`, `:79`.
- **문제:** HTML 선적용 스크립트는 저장 JSON의 `state.mode`만 읽고 `version`을 무시한다. Zustand persist는 버전이 현재 기본값 0과 다르고 migrate가 없으면 저장 상태를 사용하지 않는다. 따라서 HTML은 저장된 light, 앱은 기본 system→dark가 된다. 잘못된 mode로 앱 전체가 비는 mro 결함은 방어됐지만, 버전 불일치에서 첫 화면 색 일치는 남아 있지 않다.
- **재현:** 로컬 출처에 아래 값을 저장하고 OS 테마를 dark로 설정한다. Vite의 `/src/main.tsx` 또는 preview의 `/assets/index-*.js` 응답을 잠시 보류한 다음 해제한다.

```js
localStorage.setItem('mt-theme-storage', JSON.stringify({
  state: { mode: 'light' }, version: 99
}));
```

```text
개발 서버: BEFORE theme=light, html bg=rgb(233,237,242), root children=0
           AFTER  theme=dark,  html bg=rgb(14,17,21),    root children=1
로컬 빌드: BEFORE theme=light, html bg=rgb(233,237,242), root children=0
           AFTER  theme=dark,  html bg=rgb(14,17,21),    root children=1
```

- **범위:** 저장 데이터 손상·수동 변경·다른 스키마 버전 같은 경계 조건이다. 정상 UI가 version 99를 기록한다고 주장하지 않는다. 로그인은 최종적으로 정상 렌더링되므로 Low다. 실배포망에서 깜빡임 시간을 측정한 것은 아니다.
- **기존 도구의 한계:** 01 검사에는 version 99가 있어 **최종 dark**를 확인하지만, 04의 첫 화면 7가지 조합에는 이 경우가 빠져 있다. 도구 24/24 통과와 이 결함은 양립한다.
- **권장 수정:** 선적용과 persist가 같은 버전 수용 규칙을 사용하도록 정렬한다. 선적용에서 숫자 버전 불일치를 무시하거나 명시적인 동일 migration 규칙을 둔다. 04에 이 사례와 반대 테마 조합을 추가한다. mro에서 가져온 동일 패턴도 별도 수정 대상으로 전달할 수 있으나 이번 감사에서 참조 저장소는 수정하지 않았다.

### MT-EXISTING-01 — Excel 파일 콜백 형태를 잘못 가정하여 일괄 등록을 시작하지 못함

- **위치:** `src/components/BulkImportModal.tsx:61`, `:64`, `:289`, `:290`. 기준 `adb5323`에서는 같은 처리기가 62행부터, 조기 반환은 65행에 있다.
- **문제:** Dragger의 `beforeUpload={() => false}`는 서버 업로드를 막는다. 설치된 Ant Design의 `Upload.js`는 이 경우 `onChange`의 `info.file`로 복제한 원시 `File`을 넘긴다. `info.fileList`의 객체와 달리 이 `File`에는 `originFileObj`가 없다. 처리기는 `if (!uploadFile.originFileObj) return`에서 종료하여 형식 검사·크기 검사·Excel 파싱·미리보기까지 도달하지 않는다.
- **재현:** 실제 최종 BulkImportModal과 `git show adb5323:src/components/BulkImportModal.tsx`로 추출한 기준 컴포넌트를 같은 설치 의존성에서 각각 열었다. 관찰 모드는 false다. 숨겨진 `input[type=file]`에 Playwright `setInputFiles`로 정상 XLSX를 선택했다. XLSX는 xlsx 라이브러리로 만든 2행 파일이며 실제 DB 검증 전 단계만 관찰했다. 잘못된 `.txt`도 별도 선택했다.

```text
정상 XLSX / 최종: messages=0, preview tables=0, upload area=true
정상 XLSX / 기준: messages=0, preview tables=0, upload area=true
잘못된 txt / 최종·기준: 오류 알림=0, 미리보기 없음
같은 antd Upload의 onChange 실측: {type:'File', origin:false, name:'valid.xlsx'}
```

설치된 `node_modules/antd/es/upload/Upload.js`의 `beforeUpload return false` 분기는 `new File(...)` → `clone.uid=...` → `triggerFileObj=clone` → `onInternalChange(...)`다. file input은 원래 숨겨진 요소이므로 visible 대기 대신 attached 대기로 수정한 후 검증했다. 이는 도구의 클릭 선택 오류로 추정만 한 결과가 아니다.
- **귀속:** 범위 diff에서 `beforeUpload`, 콜백·파싱·검증·등록 로직은 불변이고 package-lock도 불변이다. 이번 화면 개편이 만든 회귀로 계산하지 않는다. 작성자가 밝힌 무반응 현상은 실제 기존 결함으로 지지된다. 현재 브랜치에서도 일괄 등록 흐름이 작동한다고 승인할 수 없다.
- **권장 수정:** `originFileObj ?? info.file` 형태로 실제 File/Blob을 정상화하고 해당 값을 검증·파싱한다. 유효 XLSX→미리보기, 잘못된 확장자→오류, 관찰 모드→선택 불가를 별도 검증한다. 이번 작업에서는 수정하지 않았다.

## 3. 기능·레이아웃·테마 검토 결과

### 기능·권한·데이터 흐름

- `git diff adb5323..e26906b -- server api database`는 출력 없음. `src/services`, 기존 인증·공장·도메인 store, router, ProtectedRoute도 변경 목록에 없다. 새 store는 theme뿐이다.
- MainLayout은 Drawer/Grid/Layout을 제거하고 상단바·왼쪽 메뉴·본문 스크롤로 재작성됐다. Sidebar 메뉴 8개와 순서는 동일하며 이전부터 역할별 메뉴 필터가 없었다. Users 페이지의 권한 거절 조건도 불변이다. 메뉴를 보여 주는 것과 서버 권한 검증을 혼동하지 않았다.
- 실제 FactorySelector/TopBar/MainLayout을 사용한 분리 검사: system_admin은 ALT→ALV에서 active=b / observer=false. admin·manager·user·viewer는 active=a 유지 / viewing=b / observer=true였고 자기 ALT 복귀 시 false로 해제됐다. 안내는 실제 코드대로 info Alert다. 경고색 클래스가 아닌 `.ant-alert-info`로 확인했다. DB 조회 결과 갱신까지 검증한 것은 아니다.
- KO→VI 전환과 `localStorage.language=vi`, 메뉴 8개, 사이드바 접힘(`visibility:hidden`, x=-256), 재열기, 계정 팝업 로그아웃 후 `isAuthenticated=false`, 공장 배열 0개를 확인했다. 로그아웃의 signOut→알림→navigate 순서는 기존과 같다. MemoryRouter 분리 검사이므로 Express 로그인 및 실제 보호 라우트 리다이렉트의 통합 증거는 아니다.
- Inbound/Outbound/Inventory/Suppliers의 관찰 모드 disabled 조건, Parts의 단가 팝오버 open/onOpenChange/저장 이벤트, Form rules/validateFields, 표 sorter/filter, Excel 콜백을 diff로 검토했다. 새 삭제·저장·API 호출 또는 검증 제거는 발견하지 못했다. 변경된 render는 의미색·클래스·통계 카드·레이아웃 위주다.
- 표 열 폭은 일부 변경됐다(예: Parts min_stock 100→120, Inbound reference 140→200/type 80→130, Users role 120→180). `3353040`은 scroll.x만 되돌리므로 표 전체 배치가 이전과 완전히 같다는 뜻은 아니다. 기준/최종 부품 스크린샷을 직접 열어 고정 작업 열·잘림의 기존 존재를 확인했지만 전체 열의 스크롤·리사이즈·단가 접근을 실데이터로 재검증하지 않았다.

### 좁은 PC 창

- 두 공장·일반 길이 이름·베트남어 UI의 실제 TopBar를 1440, 1280, 1024, 800, 768, 640 CSS px로 검사했다. 공장·언어·계정·메뉴 버튼은 화면 안에 남았다. 이 조건에서 Drawer 제거 때문에 상단 조작이 사라진 증거는 없다.
- 본문 대시보드 두 열과 말줄임은 좁은 PC 창에서 악화된다(MT-RESTYLE-01). “PC 전용”은 휴대폰 제외를 뜻하지만, 작성자 주석/README의 “1280px 이상만”을 사용자가 별도로 승인한 최소 폭으로 간주하지 않았다.
- 다수 공장·매우 긴 코드·브라우저 확대·짧은 창 높이·모든 모달/표의 좁은 창 동작은 미검증이다.

### 테마·i18n·참조 디자인

- `tokens.ts`, `antdTheme.ts`는 mro `origin/main` 파일과 행 끝 차이를 제외한 diff가 없었다. WorkBoard의 최종 app.css Inter/Noto Sans KR 선언, ground/surface, 48px top, 256px side, 36px row, 모서리 규칙을 참조한 방향이 지지된다. antd 컴포넌트 구조가 WorkBoard와 픽셀 단위로 같다는 판정은 아니다.
- 깨진 저장값 17가지와 정상/손상값 첫 화면 7가지: 실제 로그인 페이지에서 개발·로컬 빌드 각각 24/24 통과. 잘못된 문자열·null·객체·__proto__에 의한 앱 전체 공백은 재발하지 않았다. 추가 버전 불일치 첫 화면 검사는 MT-RESTYLE-02로 실패했다.
- 실제 StaticHolder/antd를 쓰는 분리 검사에서 열린 message의 light→dark→light→system 색 전환 확인. 정적 Modal.confirm도 열린 상태에서 light→dark→light 바탕색 255,255,255→23,27,33→255,255,255로 변경됐다. 실제 삭제 onOk는 실행하지 않았다. 이 추가 정적 알림 검사는 개발 모듈 기반이며 배포 번들에서 앱 자체 이벤트로 실행한 것은 아니다.
- 차트 여섯 번째 색은 `lineInput`이라 mro의 line2 회색 문제가 복사되지 않았다. 실제 MT Dashboard는 viz1/viz2 두 선만 사용한다. 토큰 검사에서 라이트 viz1 4.42:1, viz2 3.20:1로 비문자 3:1 이상이다. viz3/viz4의 라이트 3:1 미달은 도구가 info로만 출력하며 이 화면에 사용하지 않으므로 제품 결함으로 추가 계수하지 않았다.
- ko/vi 새 키는 layout 2개+theme 4개이며 양쪽 모두 존재한다. 기존 한국어 직접 문구(Users 성명·직책·활성화·모든 사용자 활성화 및 확인/알림)는 남아 있다. 새로 도입된 번역 키 누락은 발견하지 못했다. `lint:i18n`은 키 집합 일치 검사이므로 모든 하드코딩 문구를 검출하거나 번역 품질을 보증하지 않는다.
- src의 hex/rgb 실색 검색은 tokens 밖 새 하드코딩 색을 찾지 못했다. inline 배치값, 차트 token 객체, 의미색 `success/processing`은 색 리터럴 유출로 분류하지 않았다. Contrast 검사는 나열된 조합의 보증이며 전체 hover/disabled/popup 상태의 접근성 인증은 아니다.

## 4. 저장소 위생와 작성자 주장 검증

- 스크린샷 **126개, 18,541,424 bytes (약 18.54 MB / 17.68 MiB)**. 보고된 58+68개·약 18MB는 맞다. 원래 다크가 없었던 before 라이트/다크 중복은 용량 비용이다. 보관/스쿼시 정책은 유지관리 결정이며 별도 기능 결함으로 계수하지 않았다.
- `server/node_modules`는 현재 **842개 추적 파일**이지만, 감사 범위에서 변경은 0개다. 기존 위생 문제와 이번 커밋 혼입을 구분했다.
- `package.json`은 lint:i18n/lint:contrast 2줄 추가, package-lock/의존성 변경 없음. `vite.config.ts`는 theme-boot HTML 주입이며 기존 /api→localhost:3001 프록시를 바꾸지 않았다.
- `docs/restyle` 텍스트·seed·도구의 URL/키/암호 관련 항목을 읽었다. seed의 공개 암호·bcrypt는 명시된 로컬 일회용 계정이며 example.com/가상 데이터다. 운영 서비스 키·실제 운영 URL이 새 자료에 포함된 증거는 발견하지 못했다. 모든 PNG의 개인정보를 전수 시각 판독한 것은 아니다.
- shoot 도구는 page 영역에서 번역된 버튼 이름을 찾고 주소·페이지 제목·모달 제목을 확인한다. mro의 첫 primary 버튼 오클릭 방식은 고쳐져 있다. 기준/최종 부품 화면 및 감사 재현 이미지는 직접 봤으나, 126장 모두 재촬영하거나 도구의 전체 로그인 시나리오를 다시 돌리지는 않았다.

| 작성자 주장 | 감사 판정 |
|---|---|
| 빌드 통과 | 재현. 15.26초, 500kB chunk 경고 있음 |
| 타입 새 오류 0, lint 0 | 타입 기준·최종 각각 89건, 위치 제외 오류 목록 동일; lint 통과 재현. 타입 검사 자체는 실패 |
| 패키지 추가/서버 의존성 혼입 없음 | 범위 diff로 지지 |
| mro 결함들을 처음부터 방어 | mode 손상·열린 메시지·일반 첫 화면은 지지. 버전 불일치 첫 화면은 빠져 있음 |
| 잘림 4건 | 도구가 선택한 요소의 기존 기록. 최근 활동은 검사 대상 밖이고 추가 정보 손실 재현 |
| 업로드 함수가 반응하지 않으며 이번 로직 변경 아님 | 양쪽 실제 컴포넌트 재현과 콜백 형태로 확인. 기존 결함 |
| axe 위반 0 | 저장된 46상태/6,868통과/890미측정 기록은 읽었으나 이번에 전체 axe 재실행하지 않음 |
| 기능·데이터 흐름 불변 | 서비스·인증/DB 변경 없음은 지지. 화면 정보 접근 회귀 1건이 있어 전체 기능 무회귀로 확대 불가 |

## 5. 실제 실행 검증

| 명령/검사 | 이번 결과 |
|---|---|
| `git rev-parse HEAD`, `git branch --show-current`, `git log --oneline adb5323..e26906b` | 요청 HEAD·브랜치·3개 커밋 일치 |
| `git diff adb5323..e26906b`, `git diff --check adb5323..e26906b` | diff 검토; whitespace check exit 0 |
| `npm run build` | exit 0, 15.26초, main JS 약 2,556kB, chunk 크기 경고 |
| 로컬 무효 Supabase 환경변수를 지정한 `npm run build` | exit 0, 12.89초; preview 검사 전용 재빌드 |
| `npx tsc --noEmit -p tsconfig.app.json` | exit 2, 89건 |
| 기준 src/config/assets를 `git archive`로 TEMP에 추출하고 같은 node_modules로 `node node_modules/typescript/bin/tsc --noEmit -p <baseline>/tsconfig.app.json` | exit 2, 89건; 위치를 정규화한 오류 행의 `Compare-Object` 출력 없음 |
| `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.node.json` | exit 0 |
| `npm run lint` | exit 0 |
| `npm run lint:i18n` | exit 0, 양 언어 426 keys |
| `npm run lint:contrast` | exit 0, light/dark 각각 39개 text/control 쌍 PASS |
| `node <TEMP>/verify-theme-safe.mjs http://127.0.0.1:5197 dev <TEMP>/theme-dev 01,04` | exit 0, 24/24, failed checks 0 |
| 같은 도구 `http://127.0.0.1:5198 prod ... 01,04` | exit 0, 24/24, failed checks 0 |
| 별도 `probe.mjs`, `boundary.mjs`, `last-probe.mjs` | 역할·메뉴·언어·로그아웃·알림·confirm 측정, 기준/최종 업로드 결함 및 첫 화면/활동 잘림 재현; 위 본문에 출력 수록 |

`verify-theme-safe.mjs`는 커밋된 verify-theme.mjs를 TEMP로 복사해 playwright-core import 경로와 네트워크 차단만 추가했다. 제품 검사 논리는 그대로다. 초기 preview는 환경변수 없는 일반 build라 로그인 마운트가 실패하여 중단했고, 무효 로컬 URL/키를 지정한 검사 전용 build로 재실행해 위 결과를 얻었다. 이를 제품 회귀로 계수하지 않았다. 최초 업로드 검사 도구의 hidden file input visible 대기도 attached로 수정 후 다시 실행했다.

## 6. 미검증 범위와 종료 상태

- 실제 Express 로그인 성공/실패, 세션 복원·만료, 실제/임시 Supabase 권한·RLS·RPC·공장 데이터 갱신, 저장·삭제·Excel 등록의 DB 반영은 미검증이다.
- 모든 페이지·표 컬럼·필터·정렬·리사이즈·단가 빠른 수정·모달 폼 검증의 통합 실행과 전체 46상태 axe/126장 촬영 재실행은 하지 않았다. 단가 팝오버/폼/이벤트의 정적 diff 확인을 실동작 검증으로 표시하지 않았다.
- 외부 폰트 로드 후 치수, 브라우저 확대 배율, 다수 공장·긴 계정/공장코드, Firefox/Safari, 키보드·스크린리더 전수, 운영 CSP·실배포 첫 paint·프로덕션 알림은 미검증이다.
- 휴대폰 UI는 범위 밖이다. 좁은 PC 창은 제한된 컴포넌트 조건만 확인했다.
- 보고서는 미커밋으로 남긴다. 기존 `.omx/`, `.serena/`를 보존한다. 감사용 서버·브라우저·검사 페이지·TEMP 추출물·빌드 산출물은 정리하고 종료 확인을 아래 기록한다.

**종료 확인 및 정리 차단:** 종료 HEAD도 `e26906bbec07e943f5f5f395d8a217b85605bf5e`이며 `git diff --exit-code`는 0이었다. 5197/5198 리스너는 0개이고 감사용 Chromium 잔존 프로세스도 조회 결과 없었다. 다만 자동 승인 검토가 임시 파일 삭제를 `blocked by policy`로 거절했다. 경로 검증을 포함한 정리 명령과, 정확한 임시 junction 하나에 대한 `Remove-Item -LiteralPath ... -Force` 재시도 모두 실행 전에 거절되어 파일 정리는 완료하지 못했다. 승인 우회나 다른 삭제 수단은 사용하지 않았다.

조정자가 정리할 남은 감사 산출물:

- `C:/Users/USER/orca/workspaces/MT_Inventory_V2/workboard-style/__audit_probe__/` — 검사 HTML/entry TSX/기준 BulkImportModal 사본. 제품 파일과 분리된 미추적 임시 디렉터리.
- `C:/Users/USER/orca/workspaces/MT_Inventory_V2/workboard-style/dist/` — 이번 build/preview 산출물, gitignore 대상.
- `C:/Users/USER/AppData/Local/Temp/mt-restyle-audit-20261127/` — 검사 로그·이미지·도구·기준 추출물. 이 안의 `baseline/node_modules`는 **실제 작업공간 node_modules를 가리키는 junction**이므로 링크 자체만 먼저 해제하고 원본 의존성 디렉터리를 삭제하지 않아야 한다. 임시 산출물 정리 후에는 이 보고서가 유일한 새 감사 파일이다.

주요 재현 원문은 아직 위 TEMP의 `probe-result.txt`, `boundary.txt`, `last-probe.txt`, `theme-dev.txt`, `theme-prod.txt`, `types.txt`, `baseline-types.txt`에 있다. 보고서는 gitignore 대상이 아니며 커밋하지 않았다. `.omx/`, `.serena/`는 시작부터 있던 항목으로 보존했다.
