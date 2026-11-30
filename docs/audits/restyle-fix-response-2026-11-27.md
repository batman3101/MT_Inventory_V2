# 화면 개편 감사 지적 처리 결과 — 2026-11-27

**결론: 지적 3건을 모두 직접 재현했고 3건 모두 고쳤다.** 이번 변경이 만든 2건(MT-RESTYLE-01 Medium, MT-RESTYLE-02 Low)은 `2129d6c` 에서, 기준부터 있던 1건(MT-EXISTING-01 Medium)은 처음에 보류했다가 주인 승인(2026-11-27 "나머지 수정도 진행")을 받아 `94dd6ca` 에서 고쳤다. 같은 승인으로 보고서 4장에서 "기존 문제"로 남겼던 사용자 화면 등의 한국어 직접 문구도 번역 키로 옮겼다(`f06c675`).
최종(`f06c675`) 기준 빌드 통과, 타입 검사는 기준과 같은 오류 89건(새 오류 0), lint 0건, 번역 키 443개 일치, 대비 위반 0, 테마 검증 개발 41/41·배포용 빌드 34/34 통과.

- 감사 보고서: `docs/audits/restyle-adversarial-audit-2026-11-27.md` (감사 대상 `e26906b`, Codex)
- 수정 커밋 (브랜치 `feat/workboard-style`): `2129d6c` (MT-RESTYLE-01·02), `94dd6ca` (MT-EXISTING-01), `f06c675` (한국어 직접 문구 → 번역 키). 처음 처리 문서는 `fd618cb`, 이 갱신본과 확인 자료는 그 뒤 docs 커밋.
- Excel 등록·번역 시험 원문: `docs/restyle/bulk-import-and-i18n-result.txt` (도구 `docs/restyle/tools/probe-bulk.mjs`, `probe-users.mjs`, `make-bulk-files.mjs`)
- 검증 원문: `docs/restyle/checks-result.txt`, `verify-theme-result.txt`, `contrast-scan-result.txt`, `shoot-result.txt`
- 모든 확인은 PC 안의 임시 Supabase(테스트용 DB) + 지어낸 데이터(`docs/restyle/tools/seed.sql`) + 저장소의 로그인 서버 코드로 했다. 운영 DB 에는 접속하지 않았다. 감사와 달리 실제 로그인(Express → 임시 DB)을 거친 화면에서 재현했다.

## 1. 지적별 처리

| ID | 심각도 | 판정 | 무엇이 문제였나 | 처리 | 커밋 |
|---|---|---|---|---|---|
| MT-RESTYLE-01 | Medium | **수정** | 대시보드 "최근 입고/출고" 줄에서 긴 부품명과 함께 수량·단위가 "…" 로 숨음 | 부품명은 줄바꿈, "(수량 단위)" 는 따로 떼어 줄어들지 않게 | `2129d6c` |
| MT-RESTYLE-02 | Low | **수정** | 저장 테마의 version 이 0 이 아닌 숫자면, 앱이 뜨기 전 첫 화면 색과 앱이 뜬 뒤 색이 다름 | 첫 화면 스크립트가 앱(zustand)과 같은 version 규칙을 쓰게 | `2129d6c` |
| MT-EXISTING-01 | Medium | **수정 (주인 승인 후)** | Excel 일괄 등록에서 파일을 골라도 아무 일도 일어나지 않음 — 기준 커밋 `adb5323` 부터 있던 결함 | 고른 파일을 `originFileObj ?? info.file` 로 정해 검사·읽기 진행. 재고·공급업체·단가 세 종류 모두 미리보기 → 등록 → 연습 DB 반영 확인 | `94dd6ca` |

### MT-RESTYLE-01 — 최근 활동의 수량이 말줄임에 숨음 → 수정

**재현 (수정 전 `e26906b` 코드, 실제 로그인한 대시보드).** 시드 데이터의 긴 부품명 `Ball screw support bearing (long name for width check)` 가 최근 입고·출고에 있다. 각 줄의 "(수량 단위)" 가 보이는지 측정:

```text
1440px / 1280px: 10줄 중 2줄에서 수량이 숨음 ("MT005 - Ball screw support bearing (long name for width check) (13 EA)")
1024px:          10줄 전부 숨음 ("MT009 - Hydraulic filter (1 EA)" 까지)
라이트·다크 × 한국어·베트남어 모두 같음
```

감사 수치(1280px 에서 clientWidth 284 < scrollWidth 487)와 같은 현상이다. 원인도 감사가 적은 대로다: 활동 문자열 전체를 `.what.ell`(한 줄 + 말줄임) 한 칸에 넣었다.
작성자의 잘림 검사(`shoot.mjs`)가 이 칸을 보지 않아 놓쳤다 — 이것도 맞다 (일반 규칙은 자식이 있거나 `overflow:visible` 인 요소를 건너뛴다).

**수정.**
- `src/pages/Dashboard.tsx`: 활동 항목을 `name`("부품코드 - 부품명")과 `qty`("(수량 단위)")로 나눠 `<span class="nm">` + `<span class="qty">` 로 그림.
- `src/styles/app.css`: `.what` 의 말줄임 제거. `.nm` 은 길면 줄바꿈(`overflow-wrap:anywhere`), `.qty` 는 줄바꿈하지 않음(`ink-2`, 대비 검사 대상 쌍). 아이콘·날짜는 첫 줄에 맞춤.
- 이름 전체가 항상 보이므로 툴팁·펼치기 없이 키보드·포인터 모두에서 확인 가능하다.

**검증.**
- 같은 측정, 수정 후: 1440·1280·1024px × 라이트·다크 × ko·vi **12조합 모두 숨는 줄 0개**, 개발 서버와 배포용 빌드 둘 다 (`verify-theme-result.txt` 끝).
- `shoot.mjs` 에 활동 줄 검사를 추가했다: "(수량 단위)" 가 줄 안에 다 들어오는지 본다. 이 검사가 실제로 잡는지 확인하려고 수정 전 Dashboard·app.css 를 잠시 되돌려 돌렸다 → `activity line cut` **2건**, 수정본 → **0건**.
- 변경 후 스크린샷 68장을 `2129d6c` 에서 다시 찍음 (활동 줄 문제 0건).

### MT-RESTYLE-02 — 저장 테마 version 불일치에서 첫 화면과 앱 색이 다름 → 수정

**확인한 규칙 (설치된 zustand 5.0.8 `esm/middleware.mjs` 387행).** 저장된 `version` 이 **숫자이고** 스토어의 version(기본 0)과 다르면, migrate 가 없으므로 저장 상태를 버리고 기본값으로 간다(이 앱에서는 `merge` 가 `system` 으로). version 이 없거나 숫자가 아니면 저장 상태를 그대로 쓴다.
`index.html` 에 들어가는 첫 화면 스크립트(`themeBoot.ts` 의 `bootScript()`)는 `state.mode` 만 읽고 version 을 보지 않았다.

**재현 (수정 전 코드, 개발 서버, 앱 시작 스크립트 응답을 붙잡아 둔 상태).** 기존 `verify-theme.mjs` 04 에 version 사례 6가지를 넣어 돌렸다:

```text
FAIL saved light v99, PC dark   BEFORE app script: data-theme=light ... | AFTER: data-theme=dark
FAIL saved dark v99, PC light   BEFORE app script: data-theme=dark  ... | AFTER: data-theme=light
FAIL saved dark v-1, PC light   BEFORE app script: data-theme=dark  ... | AFTER: data-theme=light
PASS saved light v"0" (text), PC dark / saved dark no version, PC light / JSON null, PC dark
failed checks: 3
```

감사 재현과 같다. 감사 도구의 01 은 최종 색만 봐서 통과했고 04 에 이 사례가 없었다는 지적도 맞다.

**수정.**
- `src/styles/themeBoot.ts`: `THEME_STORAGE_VERSION = 0` 을 두고, `bootScript()` 가 version 이 숫자이고 이 값과 다르면 저장값을 무시(→ PC 설정)하게 함. 숫자가 아니거나 없으면 지금처럼 `state.mode` 를 씀 — zustand 와 같은 규칙.
- `src/store/theme.store.ts`: persist `version` 에 같은 상수를 씀 (값은 0 그대로라 동작 변화 없음, 두 곳이 어긋나지 않게).
- `CLAUDE.md` "화면 스타일": version 을 올리거나 migrate 를 넣으면 `bootScript()` 도 같이 고칠 것.

**검증 (수정 후 `2129d6c`).**
- 04: 위 6가지 포함 13가지 조합 모두 첫 화면과 앱 기동 후 테마·바탕색이 같음 — 개발 서버, 배포용 빌드(`vite build` + `vite preview`) 둘 다.
- 01: 깨진 저장값 17가지 모두 로그인 화면이 뜸 (기존과 같음).
- 전체: 개발 서버 41/41 (01·03·04·05), 배포용 빌드 34/34 (01·04·05). 원문 `verify-theme-result.txt`.
- 도구 수정 하나: 04 의 스크린샷 파일 이름이 숫자를 지워 `v99`·`v-1` 사례가 같은 이름으로 덮어써지던 것을 고침.
- 참고: mro_inventory 에도 같은 패턴(`themeBoot.ts`)이 있다. 이번 작업 범위가 아니어서 그 저장소는 건드리지 않았다.

### MT-EXISTING-01 — Excel 일괄 등록이 파일을 골라도 반응 없음 → 수정 (`94dd6ca`, 주인 승인 2026-11-27)

**재현 (수정 전 `fd618cb`, 실제 로그인 → 재고 → "Excel 일괄 등록" 창).** 숨겨진 파일 입력에 파일을 넣고, 입력의 `change` 이벤트로 브라우저가 파일을 실제로 넘겼는지도 기록했다.

```text
정상 .xlsx : change 이벤트에 파일 전달됨 ["valid.xlsx"] / 알림 0개 / 미리보기 표 0개 / 업로드 상자 그대로 / 콘솔 오류 없음
잘못된 .txt: change 이벤트에 파일 전달됨 ["probe.txt"]  / 알림 0개 (형식 오류 알림이 떠야 함) / 미리보기 없음
```

**원인 (설치된 antd 5.28.1 `es/upload/Upload.js` 182~207행).** `beforeUpload` 가 `false` 를 돌려주면 antd 는 `onChange` 의 `info.file` 로 **원본 File 을 복제한 File 자체**를 넘긴다(`triggerFileObj = clone`). 이 객체에는 `originFileObj` 가 없다.
`src/components/BulkImportModal.tsx` 의 `handleFileChange` 는 64행 `if (!uploadFile.originFileObj) return;` 에서 끝나 형식 검사·크기 검사·Excel 읽기·미리보기에 가지 못한다. 기준 커밋 `adb5323` 에도 같은 코드(65행)가 있다 — 이번 화면 개편이 만든 결함이 아니다(이 파일에서 바꾼 것은 색·여백 클래스뿐).

처음 처리(`fd618cb`)에서는 이번 작업이 화면만 바꾸는 범위라 보류했다. 주인이 이 수정을 이번 브랜치에 넣도록 승인해 고쳤다.

**수정 (`94dd6ca`).** `src/components/BulkImportModal.tsx` 의 `handleFileChange` 한 곳 — 6줄 추가 / 4줄 삭제.
`const rawFile = (uploadFile.originFileObj ?? (uploadFile as unknown as File)) as File | undefined` 로 실제 파일을 정하고, 형식 검사·크기 검사·Excel 읽기에 `rawFile` 을 넘긴다. 그 밖의 검증·등록 로직(`bulkImport.service.ts`, `excelImport.ts`)과 `beforeUpload={() => false}`(서버로 올리지 않음)는 그대로다.

**검증 (연습용 로컬 DB, 실제 로그인한 시스템 관리자·ALT 공장, 개발 서버).** 앱의 템플릿(`src/utils/excelTemplates.ts`)과 같은 시트·머리글로 만든 파일(`docs/restyle/tools/make-bulk-files.mjs`):

| 시험 | 테마·언어 | 결과 |
|---|---|---|
| 재고 템플릿(ko), MT001 77개 T-01 / MT002 0개 T-02 | 라이트·ko | 미리보기 2행 "유효" 2개 → "등록 (2)" → 알림 "0건이 성공적으로 등록되었습니다" + "2건이 업데이트되었습니다". DB: MT001 15개 A-02 → **77개 T-01**, MT002 25개 B-01 → **0개 T-02**, updated_by = 로그인 사용자 ID. 창이 닫히고 표에 반영 |
| 공급업체 템플릿(vi), ALT-S99 | 다크·vi | 미리보기 1행 "Hợp lệ" → "Nhập (1)" → "Đã nhập thành công 1 dòng". DB: 없음 → **ALT-S99 1행** (ALT 공장, ACTIVE) |
| 단가 템플릿(ko), MT003 123456 VND 오늘 ALT-S01 | 다크·ko | 미리보기 1행 → "등록 (1)" → "1건이 성공적으로 등록되었습니다". DB: 없음 → **part_prices 1행** (123456 VND, 공급업체 ALT-S01) |
| 잘못된 확장자 `.txt` | 라이트·ko / 다크·vi / 라이트·vi | "파일 형식이 올바르지 않습니다" / "Định dạng file không hợp lệ" — 미리보기 없음 |
| 6MB 파일(`.xlsx` 이름) | 라이트·ko / 다크·vi | "파일 크기가 5MB를 초과합니다" / "Kích thước file vượt quá 5MB" |
| 머리글만 있는 템플릿 | 라이트·ko / 라이트·vi | "파일에 데이터가 없습니다" / "File không có dữ liệu" |
| 관찰 모드(user.alv 가 ALT 를 봄) | 라이트·ko | 재고·공급업체·단가의 일괄 등록 버튼 모두 **비활성**(창을 열 수 없음). 자기 공장 ALV 로 돌아가면 활성 |

- 알림 색은 화면 테마를 따름: 라이트 글자 rgb(28,34,48)/바탕 rgb(255,255,255), 다크 rgb(227,231,237)/rgb(23,27,33).
- 배포용 빌드(`vite build` + `vite preview`)에서도 템플릿 파일 → 미리보기 표·"등록 (2)" 버튼, `.txt` → 형식 오류 알림 (등록 버튼은 누르지 않음).
- 공급업체 시험 때 콘솔에 `406 (Not Acceptable)` 1건: 공급업체 코드 중복 검사(`isSupplierCodeUnique`)가 `.single()` 로 0행을 조회할 때 Supabase 가 돌려주는 응답이다. 기존 동작이고 결과(중복 아님 → 등록)는 맞다.
- 연습 DB 에 남은 시험 데이터: 재고 MT001·MT002(ALT) 수량·위치 변경, 공급업체 ALT-S99, 단가 MT003 123456 VND 1행.

### 추가 수정 — 화면의 한국어 직접 문구를 번역 키로 (`f06c675`, 주인 승인)

`src` 의 `.ts`·`.tsx` 에서 주석·콘솔 출력을 뺀 한글을 모두 찾아(scratch 스크립트) 분류했다. 화면 글자만 옮기고 동작은 바꾸지 않았다.

**옮긴 것 (화면에 그대로 보이던 글자).**

| 위치 | 전 | 후 (ko / vi) |
|---|---|---|
| `Users.tsx` 표 열 | `성명`, `직책` | `users.fullName` 성명 / Họ tên, `users.position` 직책 / Chức vụ |
| `Users.tsx` 줄 버튼 | `비활성화` / `활성화` | `users.deactivate` 비활성화 / Vô hiệu hóa, `users.activate` 활성화 / Kích hoạt |
| `Users.tsx` 머리 버튼·확인창 제목 | `모든 사용자 활성화` (2곳) | `users.activateAll` 모든 사용자 활성화 / Kích hoạt tất cả người dùng |
| `Users.tsx` 확인창 내용 | `모든 사용자를 활성화하시겠습니까?` | `users.activateAllConfirm` / Bạn có muốn kích hoạt tất cả người dùng không? |
| `Users.tsx` 알림 | `모든 사용자가 활성화되었습니다`, `사용자 활성화 중 오류가 발생했습니다` | `users.activateAllSuccess` / Đã kích hoạt tất cả người dùng, `users.activateAllError` / Lỗi khi kích hoạt người dùng |
| `Users.tsx` 알림 | `사용자가 활성화되었습니다`, `사용자가 비활성화되었습니다`, `사용자 상태 변경 중 오류가 발생했습니다` | `users.statusActivated` / Đã kích hoạt người dùng, `users.statusDeactivated` / Đã vô hiệu hóa người dùng, `users.statusChangeError` / Lỗi khi thay đổi trạng thái người dùng |
| `Users.tsx` 삭제 확인 내용 | `사용자 "${username}"를 삭제하시겠습니까?` | `users.deleteConfirmContent` (변수 `{{username}}`) / Bạn có muốn xóa người dùng "{{username}}" không? |
| `Users.tsx` 폼 라벨 | `성명`, `전화번호`, `직책`, `부서` | `users.fullName`, `users.phone` 전화번호 / Số điện thoại, `users.position`, 기존 `users.department` |
| `Users.tsx` 폼 안내 글자 | `사용자명`, `전체 이름`, `역할 선택`, `예: 팀장, 매니저`, `부서 선택` | 기존 `users.username`, `users.fullNamePlaceholder` 전체 이름 / Họ và tên đầy đủ, `users.rolePlaceholder` 역할 선택 / Chọn vai trò, `users.positionPlaceholder` 예: 팀장, 매니저 / VD: Trưởng nhóm, Quản lý, 기존 `common.selectDepartment` |
| `ResizableTable.tsx` 화면 낭독기용 | `aria-label="컬럼 크기 조절"` | `common.resizeColumn` 컬럼 크기 조절 / Điều chỉnh độ rộng cột |
| `BulkImportModal.tsx` 단가 미리보기 머리글 | 없는 키 `partPrice.effectiveFrom` → 화면에 **"partPrice.effectiveFrom" 글자 그대로** (한국어·베트남어 모두) | 있는 키 `partPrice.effectiveDate` 적용일 / Ngày áp dụng |

새 키 17개(`users.*` 16 + `common.resizeColumn`), ko/vi 443키 일치. `src` 의 글자 그대로 쓴 `t('…')` 659곳의 키가 ko·vi 양쪽에 모두 있음(scratch 검사; 위 `effectiveFrom` 이 유일하게 없던 키).

**같이 지운 것 (실행되지 않던 대체 글자).** `t(key) || '…'` 형태 20곳 — 한국어 15곳(`BulkImportModal.tsx` 미리보기 머리글 11곳·닫기 1곳, `Inventory.tsx`·`Suppliers.tsx` "Excel 가져오기", `Parts.tsx` "단가 가져오기")과 `Users.tsx` 역할 이름 영어 5곳. 키가 모두 있어 `t()` 가 빈 글자를 돌려주지 않으므로 뒤쪽 글자는 나온 적이 없다.

**옮기지 않은 것과 이유 (목록).**
- `src/store/*.store.ts` 의 오류 대체 문구 58곳(`'입고 내역 조회 실패'`, `partPrice.store.ts` 의 `'알 수 없는 에러'` 등), `src/services/*.service.ts` 의 `throw new Error(error?.message || '입고 추가 실패')` 류 13곳: 화면 부품이 아니라 데이터 계층의 문자열이다. 서버가 보낸 메시지가 없을 때만 쓰이며, 옮기려면 store·service 에 i18n 을 넣어야 해서(데이터 계층 변경) 이번 "화면 글자만" 범위에서 뺐다. 화면에 나올 수 있으므로 별도 작업 후보로 남긴다.
- `src/utils/errorTranslation.ts` 의 한국어 패턴 7곳: DB 함수가 보내는 한국어 오류를 **찾아서 번역 키로 바꾸는** 패턴이다(화면 글자가 아님). 바꾸면 번역이 깨진다.
- `src/utils/excelImport.ts`·`excelTemplates.ts` 의 한국어 머리글·안내·파일 이름: Excel 파일의 형식 자체(한국어 템플릿)다. 베트남어 템플릿은 따로 있다.
- `src/services/outbound.service.ts` 의 `'미분류'` 2곳: 출고 통계의 내부 묶음 이름(개수만 화면에 나옴).
- `src/lib/supabase.ts` 환경 변수 누락 오류: 개발자용(설정이 없을 때 앱이 뜨지 않음).
- 베트남어 직접 문구는 i18n·Excel 템플릿 밖에 없음(scratch 검사 0건).

**확인 (`docs/restyle/bulk-import-and-i18n-result.txt`).** 사용자 화면을 라이트·vi, 다크·vi, 다크·ko 로 열어 표 머리글·버튼·확인창 2개(모두 취소)·사용자 폼(취소)의 글자를 읽었다 — 모두 그 언어로 나옴, 잘린 글자 없음. 상태 변경 알림은 시험 계정 lee.mt 를 활성화 → 다시 비활성화해 "Đã kích hoạt người dùng" / "Đã vô hiệu hóa người dùng" 확인(데이터는 원래대로). 단가 미리보기 머리글 "적용일"/"Ngày áp dụng". 변경 후 스크린샷 68장 재촬영에서 사용자 화면 잘림 0.

## 2. 보고서 3~4장의 부수 관찰

| 관찰 | 판정 | 처리 |
|---|---|---|
| 작성자 잘림 검사가 대시보드 활동 줄을 보지 않음 | **맞음 · 수정** | `shoot.mjs` 에 활동 줄 검사 추가 (위 01) |
| 04 첫 화면 검사에 version 사례가 없음 | **맞음 · 수정** | 6가지 추가 (위 02) |
| 좁은 PC 창(1024px 등)에서 대시보드 두 열 말줄임이 악화 | **맞음 · 수정 범위 안** | 01 수정으로 1024px 에서도 수량이 보임. 다른 화면의 좁은 창은 이번에도 보지 않음(아래 3) |
| 표 열 너비가 일부 바뀜(부품 최소재고, 입고 참조번호·유형, 사용자 역할 등) — `3353040` 은 가로 스크롤 폭만 되돌림 | **맞음 · 의도된 변경** | 베트남어·참조번호가 잘리던 열을 넓힌 것. `docs/restyle/README.md` 에 적혀 있음 |
| axe 전체를 감사에서 다시 돌리지 않음 | **다시 돌림** | 46개 화면 상태, 위반 0 (최종 `f06c675`: 글자 6,924개 통과, 894개 측정 불가 — `contrast-scan-result.txt`) |
| 스크린샷 약 18.5MB, 변경 전 라이트/다크 중복 | **보류 (주인·조정자 결정)** | 지워도 과거 기록에는 남는다. 병합 방식(스쿼시 등)과 함께 정할 일 |
| `server/node_modules` 842개 파일이 git 에 추적됨 | **기존 문제 · 손대지 않음** | 이번 커밋에는 섞이지 않았다(감사도 확인). 정리 여부는 별도 결정 |
| 사용자 화면의 한국어 직접 문구(성명·직책·활성화 등) | **기존 문제 · 주인 승인 후 수정** | `f06c675` — 아래 "추가 수정" |
| 차트 6번째 색·viz3/4 | **해당 없음** | 이 앱 차트는 viz1·viz2 두 선뿐 (감사도 결함으로 세지 않음) |

추가로 확인한 것 (감사 보고서에 없음): 로그아웃할 때 콘솔에 antd 경고 `[antd: Message] You are calling notice in render…` 가 한 번 나온다. 기준 커밋 `adb5323` 을 별도 폴더에 꺼내 같은 임시 DB 로 띄워 로그아웃해 보니 **같은 경고가 나온다** — 기존 동작(로그아웃 직후 화면 틀이 사라진 뒤 알림을 부름)이고 이번 변경이 만든 것이 아니다. 고치지 않았다.

## 3. 다시 돌린 검사 (최종 코드 `f06c675`)

| 명령 | 결과 |
|---|---|
| `npm run build` | exit 0 (`built in 11.31s`), 500kB 초과 묶음 경고는 기준과 같음 |
| `npx tsc --noEmit -p tsconfig.app.json` | 오류 89건 = 기준 89건, 줄 번호를 뺀 오류 목록 **동일 (새 0)** — 이 저장소에서 tsc 는 빌드 관문이 아니며 기준부터 실패 상태 |
| `npx tsc --noEmit -p tsconfig.node.json` | exit 0 |
| `npm run lint` | exit 0, 문제 0건 (기준도 0건) |
| `npm run lint:i18n` | `✅ i18n locale keys match (443 keys in both ko/vi)` |
| `npm run lint:contrast` | `All text and control pairs meet WCAG AA` (라이트·다크 각 39쌍) |
| `verify-theme.mjs` 개발 서버 | 41/41 PASS, `failed checks: 0` |
| `verify-theme.mjs` 배포용 빌드 | 34/34 PASS (01·04·05), `failed checks: 0` |
| 대시보드 활동 줄 (개발·배포) | 12조합 × 10줄, 수량 숨김 0 |
| 개발 서버 vs 배포용 빌드 계산 스타일 | 라이트·다크 각 18요소 × 10속성 차이 0 (`2129d6c` 에서 측정. 이후 커밋은 CSS 를 바꾸지 않음) |
| Excel 일괄 등록 (위 MT-EXISTING-01) | 세 종류 등록·DB 반영, 오류 알림 3종, 관찰 모드 비활성 — 개발 서버. 배포 빌드는 미리보기·형식 오류까지 |
| `contrast-scan.mjs` (axe) | 46개 화면 상태 위반 0 (글자 6,924개 통과, 894개 측정 불가) |
| `shoot.mjs` 변경 후 68장 | 전부 주소·제목 확인 통과, 머리글·버튼·태그 잘림 4건(부품 화면 베트남어 머리글 2개 × 라이트·다크, 변경 전부터), 활동 줄 잘림 0 |

`shoot.mjs` 실행 중 다크·베트남어 부품 화면에서 `net::ERR_CONNECTION_CLOSED` 1건이 콘솔에 남았다. 해당 스크린샷은 정상으로 그려졌고(직접 확인) 다른 실행에서는 나오지 않아 일시적 네트워크(외부 글꼴 등) 문제로 본다 — 추정이다.

## 4. 남은 한계

- 브라우저는 Chromium 하나. 실제 Google Fonts 를 받은 상태로 찍음(감사는 글꼴을 막고 측정 — 둘 다 같은 결론).
- 대시보드 외 화면의 좁은 PC 창(1024px 이하), 확대 배율, 긴 공장 코드·여러 공장은 보지 않았다.
- 떠 있는 알림의 테마 전환(03)은 여전히 개발 서버에서만 자동 확인(배포 번들은 바깥에서 antd 를 부를 수 없음). 같은 경로를 쓰는 삭제 확인창(05)은 배포 빌드에서 확인.
- Excel 일괄 등록의 DB 반영은 연습 DB 에서 세 종류 각 1번 확인했다(업데이트 2행, 등록 1행씩). 롤백 경로(일부 실패)·대량 행·xls 형식은 보지 않았다. 다른 저장·삭제와 admin·viewer 역할 화면은 이번에도 보지 않았다.
- store·service 계층의 한국어 오류 대체 문구는 옮기지 않았다(위 "옮기지 않은 것").
- 감사가 남긴 임시 파일(`__audit_probe__/`, `dist/`, `%TEMP%/mt-restyle-audit-20261127/`)은 정리했다. TEMP 안의 `baseline/node_modules` junction 은 링크만 먼저 해제했고, 작업공간 `node_modules`(폴더 291개)가 그대로임을 앞뒤로 확인했다.
