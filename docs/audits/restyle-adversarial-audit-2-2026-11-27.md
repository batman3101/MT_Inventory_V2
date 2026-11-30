# MT_Inventory_V2 수정분 적대적 감사 2 — 2026-11-27

**결론: 지난 MT-RESTYLE-01·02는 해결됐지만, Excel 일괄 등록을 승인하기에는 데이터 무결성 문제가 남아 있다. 추가 지적은 Critical 0 / High 3 / Medium 3 / Low 2, 총 8건이다.** 특히 취소한 업로드의 검증 결과가 다른 공장에서 재사용되어 ALT 재고를 잘못 수정하는 경로, 실패한 등록이 일부만 DB에 남는 경로를 연습 DB에서 재현했다. 숫자 문자열도 잘못 변환된 채 유효 판정을 받는다.

이 8건을 모두 새 코드가 만든 회귀라고 분류하지 않는다. `excelImport.ts`·`bulkImport.service.ts` 및 문제의 모달 상태 처리 원형은 기준 `e26906b`에도 존재한다. `94dd6ca`가 파일 전달을 정상화하면서 실제 사용 가능해진 경로에 있는 **기존 잠재 결함/검증 공백**이다. 이번 i18n 이동에서 키 누락·자리표시자 불일치·이벤트 분기 변경은 발견하지 못했다. 보고서만 작성했고 제품 코드는 수정하지 않았다.

## 1. 범위와 검증 경계

- 작업공간: `C:/Users/USER/orca/workspaces/MT_Inventory_V2/workboard-style`.
- 브랜치: `feat/workboard-style`; 시작 및 종료 확인 HEAD: **`949898ddbdd7fd5cde6b9ac41ebdd695369a05b2`** — 요청과 일치.
- 비교: `e26906b..949898d`, `2129d6c`, `fd618cb`, `94dd6ca`, `f06c675`, `949898d`의 5커밋.
- 읽은 작성자 자료: `mt-restyle-audit-response-report.md`, `mt-restyle-existing-fixes-report.md`(지정된 Orca scratch 경로), `docs/audits/restyle-fix-response-2026-11-27.md`, `docs/restyle` 도구·결과.
- 운영 Supabase에 접속하지 않았다. 실제 브라우저의 `/src/lib/supabase.ts`가 `http://127.0.0.1:44721`을 가리키는지 먼저 확인했다. 브라우저 네트워크는 `http://localhost:5188`과 해당 로컬 Supabase 출처만 허용했다. 외부 폰트는 차단했다.
- 기존 연습 Vite(5188)·Express(3071)·Docker를 중지/재시작/재설정하지 않았다. 실제 로컬 로그인과 화면·DB를 사용했으며 별도 서버/컨테이너를 만들지 않았다.
- 임시 파일은 모두 `%TEMP%/mt-restyle-audit2-20261127/` 아래에만 만들었다. junction·심볼릭 링크 없음. build도 이 폴더의 `dist`로 출력했다.
- 재현의 종류를 구분한다: 정상 UI 조작과 로컬 DB 확인, 네트워크 지연 주입(취소 경쟁), 실패 응답 주입(롤백 거절), 실제 모듈 함수 호출(파서 경계 검사). 실패 주입을 자연 발생한 운영 장애로 표현하지 않는다.

## 2. 지적 요약

| ID | 심각도 | 문제 | 증거 |
|---|---|---|---|
| MT-AUDIT2-01 | High | 잘못된 수량·숫자 문자열을 0/일부 숫자로 바꿔 유효 처리 | 실제 XLSX·XLS 미리보기 |
| MT-AUDIT2-02 | High | 검증 중 취소 후 공장을 바꾸면 이전 공장 재고를 수정 | UI + 지연 주입 + 실제 DB 반영 |
| MT-AUDIT2-03 | High | 부분 저장을 되돌리지 못하고 롤백 실패도 숨김 | 자연 DB 실패 + 별도 DELETE 실패 주입 |
| MT-AUDIT2-04 | Medium | 숫자 셀인 전화번호 등이 전체 파일 처리를 예외로 중단 | 실제 파서·validator 및 UI 오류 |
| MT-AUDIT2-05 | Medium | 존재하지 않는 날짜는 유효, 정상 Excel 날짜 셀은 무효 | 실제 미리보기·저장 실패, 파서 검사 |
| MT-AUDIT2-06 | Medium | 공급업체 없는 동일 일자 단가 중복을 모두 등록 | UI + 실제 2행 INSERT |
| MT-AUDIT2-07 | Low | 성공 후 다시 연 일괄 등록 창에 업로드 입력이 없음 | 실제 성공 후 재열기 |
| MT-AUDIT2-08 | Low | 등록 실패 시 번역 키 자체가 한국어/베트남어 화면에 표시 | 실제 두 언어 실패 화면 |

### MT-AUDIT2-01 [High] — 잘못된 숫자를 조용히 다른 유효 수량으로 바꿈

- **위치:** `src/utils/excelImport.ts:125`, `src/services/bulkImport.service.ts:142`, `:145`, `:312`.
- **문제:** `parseFloat(String(value)) || 0`이 엄격한 숫자 검증을 대신한다. 접미사·구분자 뒤를 버리고 숫자가 아니면 0으로 만든다. validator는 이미 변환된 정수만 보므로 오류였던 원문을 구분할 수 없다. 재고 등록은 증감량이 아니라 현재 수량을 덮어쓰므로 특히 위험하다.
- **재현:** 관리자로 ALT 재고→일괄 등록에서 아래 워크북을 선택했다. SheetJS로 만든 정상 `.xlsx`와 BIFF8 `.xls`에서 각각 같은 결과다.

| 부품 | 원본 수량 셀 | 미리보기 수량 | 판정 |
|---|---|---:|---|
| MT004 | 문자열 `1,000` | 1 | 유효 |
| MT006 | 문자열 `abc` | 0 | 유효 |
| MT008 | 문자열 `12xyz` | 12 | 유효 |
| MT010 | 명시적인 빈 문자열 셀 | 0 | 유효 |

출력은 `전체 행:4 / 유효:4 / 오류:0 / 업데이트:4`, 등록 버튼 `disabled:false`였다. 반면 수량 **열 자체가 없는** 경우는 invalidQuantity로 거절됐다. 빈 문자열과 누락을 구분해야 한다. 이 숫자 파일은 등록 버튼을 누르지 않았다. 잘못된 값의 유효 승인은 실측이며, 그대로 current_quantity를 덮는 영향은 쓰기 코드와 별도 실제 재고 등록 시험으로 뒷받침되는 판단이다.
- **권장 수정:** 원문과 파싱 결과를 분리하고 전체 문자열이 허용한 숫자 형식인지 검증한다. 빈 값/NaN/Infinity/부분 파싱을 거절하며, 쉼표·점의 천 단위/소수점 해석은 템플릿 언어 규칙으로 명시한다. 재고는 DB integer 범위도 확인한다. 단가도 같은 변환기를 사용하므로 함께 수정한다.

### MT-AUDIT2-02 [High] — 취소한 검증 결과가 살아나 다른 공장의 재고 ID를 사용

- **위치:** `src/components/BulkImportModal.tsx:49`, `:86`, `:99`, `:111`, `:120`; `src/services/bulkImport.service.ts:70`, `:136`, `:297`, `:318`.
- **문제:** 닫기는 현재 state만 비운다. 진행 중인 비동기 parse/validate를 무효화하지 않으므로 완료 후 `setValidationResults`/`setStep('preview')`가 다시 실행된다. 검증 결과의 `existing_inventory_id`는 검증 당시 공장 ID다. 등록 시 현재 factoryId를 읽지만 UPDATE 필터에는 그 factoryId를 쓰지 않고 저장된 inventory_id만 사용한다.
- **재현 순서:**
  1. system_admin으로 ALT에서 MT004 / 424242 / AUDIT2-RACE 파일 업로드.
  2. 로컬 REST의 `inventory?select=inventory_id...` GET 하나만 보류해 검증 중 상태를 유지.
  3. 모달 X로 취소 → 상단 공장 ALV 선택 → 일괄 등록 창 다시 열기.
  4. 보류한 GET을 해제하면 취소한 파일이 유효 1행 미리보기로 나타남.
  5. 등록 버튼 클릭 후 양 공장의 MT004를 읽음.

```text
화면/실행 시점: factory=ALV, observer=false, 등록 버튼 enabled
ALT MT004: 14/C-02 → 424242/AUDIT2-RACE
ALV MT004: 14/A-01 → 14/A-01 (변경 없음)
```

ALT의 실제 `inventory_id=cb439e5d-894b-462e-885a-bfa627248a96`가 수정됐다. 네트워크 지연은 검사 도구가 만들었지만, 취소·공장 전환·재열기·등록은 정상 UI로 수행했고 state나 검증 결과를 주입하지 않았다. 모든 수량·위치·타임스탬프·수정자 필드는 이후 복구했다.
- **권장 수정:** 업로드 작업에 세대 ID/취소 토큰을 두고 닫기·공장/사용자 전환 시 결과를 폐기한다. 검증 스냅샷에 공장 ID를 포함하고 등록 직전에 일치 여부를 재검증한다. UPDATE는 inventory_id와 factory_id를 모두 제한하고 영향 행 수도 확인한다. 서버도 해당 공장에 대한 현재 쓰기 권한을 검증해야 한다.

### MT-AUDIT2-03 [High] — 실패한 일괄 등록이 일부 반영되고 실패 건수·롤백 상태가 틀림

- **위치:** `src/services/bulkImport.service.ts:307`, `:351`, `:354`, `:364`, `:408`, `:411`, `:468`, `:471`, `:482`.
- **문제 A(자연 실패):** 재고 UPDATE를 한 행씩 커밋한다. 뒤 행이 실패하면 이전 UPDATE를 되돌리지 않으며 반환값은 `insertedCount:0, updatedCount:0`이다.
- **재현 A:** ALT에서 MT006 수량 333333과 MT008 수량 2147483648을 함께 업로드. 둘 다 유효로 표시되고 등록 가능했다. 첫 PATCH는 204, 둘째는 PostgreSQL integer 범위 초과 400(`22003`)였다.

```text
MT006 ALT: 65/A-01 → 333333/AUDIT2-PARTIAL (실패 후에도 남음)
MT008 ALT: 6/B-01 그대로
화면: bulkImport.errors.importFailed
```

이는 장애 주입 없이 실제 로컬 DB 제약으로 재현했다. 이후 두 공장을 포함한 스냅샷과 모든 필드가 같도록 복구했다.
- **문제 B(실패 주입):** 세 importer의 보상 DELETE는 `await ...delete()` 후 반환된 `{error}`를 확인하지 않는다. Supabase/PostgREST의 일반 HTTP 오류는 reject가 아닌 error 반환이므로 `catch`만으로는 감지되지 않는다. rollbackFailed가 false로 남고 partialInserts도 제공하지 않는다.
- **재현 B:** 공급업체 51행을 업로드했다. 1~50행은 코드 `AUD2-1127-B001`~`B050`, 51행은 DB varchar(20)를 넘는 `AUD2-1127-BOVERLONG-CODE-51`. 미리보기는 모두 유효다. 첫 배치 50행은 실제 저장됐고 둘째는 길이 제약으로 실패했다. 이때 브라우저에서 보상 DELETE에만 403(`audit injected rollback denied`)을 반환했다. DB에는 **50행 잔존**, UI는 일반 importFailed 키만 표시했다. DELETE 응답 주입을 해제한 뒤 이 시험 행들만 실제 삭제하여 잔존 0을 확인했다.
- **권장 수정:** 검증·기존 행 변경·삽입을 서버의 단일 트랜잭션으로 처리한다. 보상 방식이 필요하면 변경 전 값을 보존하고 모든 DELETE/UPDATE error와 영향 행 수를 검사한다. 부분 반영 건수/ID를 정확히 전달하고, 재시도에 중복 방지 키를 둔다. 숫자 범위·문자열 길이의 사전검증도 필요하지만 트랜잭션을 대체하지 않는다.

### MT-AUDIT2-04 [Medium] — Excel 숫자형 전화번호가 파일 전체를 예외 처리시킴

- **위치:** `src/utils/excelImport.ts:89`, `:122`, `:133`; `src/services/bulkImport.service.ts:261`; `src/components/BulkImportModal.tsx:105`, `:114`.
- **문제:** 파서는 quantity/price만 변환하고 나머지 셀을 원래 타입으로 둔다. validator는 phone 등 문자열 필드에 곧바로 `.trim()`을 호출한다. Excel에서 숫자로 저장된 연락처는 행 오류가 아니라 TypeError를 발생시켜 전체 파일 처리를 중단한다.
- **재현:** 공급업체 `AUD2-NUMPHONE`, 이름 Audit, 담당자 Person, 전화번호 **숫자 셀 901234567**을 업로드. 실제 모듈 호출은 `TypeError: row.phone.trim is not a function`; 실제 UI는 “파일 형식이 올바르지 않습니다”, 미리보기 표 0개였다. 등록 데이터는 생기지 않았다. 숫자형 헤더·부품코드 등에도 같은 문자열 가정이 있으나 이들의 UI 재현은 별도로 하지 않았다.
- **권장 수정:** 스키마별 셀 타입을 정규화하거나 행 단위 타입 오류를 돌려준다. 전화번호의 선행 0이 Excel에서 이미 소실된 경우 임의 복구하지 말고 텍스트 입력을 안내한다. 한 행의 타입 문제가 다른 행 검증까지 중단하지 않게 한다.

### MT-AUDIT2-05 [Medium] — 날짜 검증이 달력 유효성과 Excel 날짜 셀을 처리하지 못함

- **위치:** `src/services/bulkImport.service.ts:92`, `:95`, `:197`; `src/utils/excelImport.ts:89`, `:133`.
- **문제:** 정규식 후 `new Date()`의 NaN 여부만 본다. JS는 `2026-02-31`을 다음 달로 정규화하므로 유효로 판정하지만 원문은 그대로 INSERT되어 DB가 거절한다. 반대로 정상 Excel 날짜 셀은 SheetJS 기본 읽기에서 serial number로 반환되어 YYYY-MM-DD 검사에서 거절된다.
- **재현:** 단가 MT032 / 531001 / VND / 문자열 `2026-02-31`은 베트남어 UI에서 유효 1행, 등록 가능이었다. 등록 후 실패 Alert가 나타났고 행은 저장되지 않았다. 별도 정상 Excel 날짜 셀은 파서에서 numeric serial로 남고 invalidDate로 분류됐다.
- **권장 수정:** 연·월·일을 엄격히 검증하고 다시 구성한 날짜의 각 부분이 입력과 같은지 확인한다. 날짜 셀은 SheetJS 날짜 타입/serial을 명시적으로 변환하되 타임존 때문에 하루가 이동하지 않게 한다. XLS/XLSX, 윤년, 월말, text/date-cell을 회귀 검사에 넣는다.

### MT-AUDIT2-06 [Medium] — 동일 부품·공장·일자·공급업체 없는 단가를 중복 등록

- **위치:** `src/services/bulkImport.service.ts:165`, `:382`, `:396`; `database/db_setup.sql:97`; `src/services/partPrice.service.ts:56`.
- **문제:** 재고/공급업체 validator와 달리 단가 validator에는 파일 내부 중복 검사가 없다. supplier_code는 선택사항이므로 supplier_id=null이 가능하며, 일반 UNIQUE(part_id,supplier_id,effective_from)는 NULL을 포함한 이 중복을 차단하지 못한다.
- **재현:** ALT에서 MT032 / VND / 적용일 2001-11-27 / 공급업체 공란, 단가만 531001·531002인 두 행을 등록했다. UI는 유효 2/오류 0, 실제 DB에 **같은 factory_id·part_id·effective_from·supplier_id=null**, `is_current=true`인 두 행이 생겼다. 두 행의 price_id는 `8bc2b077-215e-4a2c-9acb-2dcb2ccb7fea`, `13110301-ae14-4eae-9259-f25ba46bc803`였으며 이후 정확히 이 ID들을 삭제했다.
- **영향 구분:** 상충 단가의 중복 저장은 확인했다. 이 시험은 현재 최신 단가를 건드리지 않도록 과거 날짜를 썼다. 최신 날짜에서 `order(effective_from).limit(1)`이 어느 행을 대표 단가로 선택할지는 명확하지 않은 위험이며, 실제 최신 가격 변동을 재현한 것은 아니다.
- **권장 수정:** 단가 업무키(공장·부품·공급업체 포함 여부·적용일)를 명확히 하고 파일/DB 양쪽에서 중복을 거절하거나 일관된 갱신 규칙을 적용한다. NULL 공급업체도 동일하게 비교해야 한다. DB 제약 조정은 별도 승인된 수정 작업에서 수행할 일이며 이번 감사에서는 마이그레이션하지 않았다.

### MT-AUDIT2-07 [Low] — 성공 후 재열기에 완료 단계가 남아 다음 파일을 고를 수 없음

- **위치:** `src/components/BulkImportModal.tsx:49`, `:147`, `:152`; `src/pages/Parts.tsx:1049`, `:1051`(Inventory/Suppliers도 같은 패턴).
- **문제:** 성공 시 step을 complete로 만든 뒤 부모 onSuccess가 open만 false로 바꾼다. handleClose의 reset이 실행되지 않는다. 컴포넌트가 계속 mounted라 다시 열면 이전 complete 단계다.
- **재현:** 위 단가 2행 등록 성공 후 즉시 일괄 등록 버튼을 다시 누르면 `Nhập hàng loạt từ Excel - Mẫu đơn giá / Hoàn thành / Đóng`만 나오고 file input은 없다. 완료 창을 한 번 더 닫고 다시 열어야 업로드할 수 있다. 첫 재고 경쟁 시험 뒤 후속 업로드 도구가 input을 기다리다 실패한 것도 이 상태로 확인했다.
- **권장 수정:** 성공으로 닫는 경로도 공통 reset을 거치게 하거나 새로운 open 세션에 업로드 state를 초기화한다. MT-AUDIT2-02의 비동기 작업 무효화와 함께 처리한다.

### MT-AUDIT2-08 [Low] — 실패 메시지가 번역을 거치지 않고 키 그대로 노출

- **위치:** `src/components/BulkImportModal.tsx:154`, `src/services/bulkImport.service.ts:365`, `:422`, `:482`.
- **문제:** service가 `bulkImport.errors.importFailed` 또는 rollbackFailed라는 i18n 키를 error 문자열로 반환하지만 Modal은 `setError(result.error || t(...))`로 원문을 보관해 Alert에 전달한다. 키가 truthy라 번역된 fallback은 실행되지 않는다.
- **재현:** 실제 재고 integer 범위 오류(한국어), 단가 잘못된 날짜(베트남어), 공급업체 배치 실패에서 모두 Alert가 **`bulkImport.errors.importFailed`**였다. 이번에 옮긴 번역 키/자리표시자의 문제가 아니라 기존 service→UI 오류 전달 방식의 문제다.
- **권장 수정:** 오류 코드와 서버 진단 메시지를 구분하고 알려진 코드는 UI에서 `t(code)`로 번역한다. rollbackFailed와 부분 저장 안내도 번역하며 raw DB 오류를 무조건 키로 간주하지 않는다.

## 3. 이전 지적과 작성자 주장 판정

| 항목 | 이번 확인 |
|---|---|
| MT-RESTYLE-01 수량 숨김 수정 | 실제 로그인 Dashboard, ko/vi × light/dark × 1440/1280/1024, 12조합 각 10줄에서 cut=0. 이름 줄바꿈·수량 분리 적용 확인. 외부 폰트는 차단한 조건 |
| MT-RESTYLE-02 첫 화면 버전 규칙 | 17개 저장값 + 13개 첫 화면 조합, 실제 개발 로그인 페이지 30/30 PASS. version 99·음수·문자열·누락과 반대 OS 색 포함. 공유 버전 상수와 Zustand 조건 일치 확인 |
| File 정규화 | `originFileObj ?? info.file`로 정상 File이 parser에 도달함. XLSX/XLS 미리보기와 실제 등록 재현. 원래 무반응은 해결 |
| 형식/크기 검사 | `.txt`+text/plain 거절, 5MiB+1 XLSX 거절. MIME 또는 확장자 중 하나만 맞으면 허용하는 OR 정책은 남음. 가짜 내용 XLSX/Excel MIME의 txt는 함수 검사에서 허용됨; 이것만으로 코드 실행이나 보안 침해를 주장하지 않음 |
| i18n 17키 추가 | 443키 일치, 소스 AST의 literal t() 659개 키 누락 0, ko/vi 자리표시자 집합 불일치 0 |
| 번역 의미·동적 문구 | 변경된 ko/vi 문구는 활성/비활성·직책·이름·삭제 의미를 유지. Users 베트남어 표 머리글과 실제 lee.mt 삭제 확인의 username 표시 확인(취소). 단가 미리보기는 Ngày áp dụng 표시 |
| 기능/범위 외 변경 | server/api/database/services/utils/package/package-lock/vite config는 이 범위 diff 없음. 코드 변경은 요청한 화면 수리·File 정규화·i18n에 한정. 문서/도구/스크린샷 갱신 포함 |
| 롤백·대량·xls 미확인 | XLS(미리보기)와 51행 배치 경계는 이번에 실행. 실패/복구 결함을 확인. 수천·수만 행의 대량 성능은 미검증 |
| 빌드·타입·lint 주장 | build·lint 통과, 타입 오류 89개 동일. 타입 자체가 통과한 것은 아님 |

**관찰 모드·역할:** `user.alv`와 `viewer.alt`로 실제 로그인했다. 자기 공장에서는 재고/공급업체/단가 일괄 등록 버튼 모두 활성, 다른 공장 관찰 모드에서는 세 버튼 모두 비활성이다. 이 조건에서 일반 UI로 관찰 모드 등록을 누르는 우회는 확인하지 못했다. viewer도 자기 공장에서는 버튼이 활성인 점, service 함수에 role/observer 재검증이 없는 점은 확인했다. 다만 연습 DB는 화면 검사용으로 RLS를 완화한 환경이며 현재 운영 권한 계약/정책은 조회하지 않았으므로, 이를 운영 권한 우회가 입증된 별도 지적으로 계수하지 않았다. 권한은 서버 측 정책으로 추가 검증해야 한다.

**새 코드와 기존 코드의 구분:** 이번 diff는 검증/DB 알고리즘을 고치지 않는다. 이 사실은 작성자의 설명과 맞지만, 실행 가능한 업로드 경로 전체의 안전성을 의미하지 않는다. 특히 “세 종류 한 번씩 등록 성공”은 입력 경계·원자성·공장 귀속 보증이 아니다. 모달 재열기·오류 키 노출도 기존 코드의 잠재 문제다.

## 4. 실제 실행 명령·결과

| 명령/검사 | 결과 |
|---|---|
| `git rev-parse HEAD`, `git diff e26906b..949898d`, `git diff --check e26906b..949898d` | HEAD 일치, 범위 검토, whitespace check 0 |
| `npm run build -- --outDir %TEMP%/mt-restyle-audit2-20261127/dist` | exit 0, 11.93초, 기존 500kB chunk 경고 |
| `npx tsc --noEmit -p tsconfig.app.json` | exit 2, 89개 |
| `npx tsc --noEmit -p tsconfig.node.json` | exit 0 |
| `npm run lint` | exit 0 |
| `npm run lint:i18n` | exit 0, 443 keys |
| `npm run lint:contrast` | exit 0, light/dark 각 39 text/control 쌍 PASS |
| `node <TEMP>/static-check.mjs` | 현재 설치 TypeScript의 compiler host에 기준 변경 파일 내용을 메모리로 공급해 비교: before=89, after=89, identical=true, new=[]; literal keys=659, missing=[], placeholder mismatch=[] |
| `node <TEMP>/verify-theme-safe.mjs http://localhost:5188 dev <TEMP>/theme 01,04` | exit 0, 30 PASS, failed checks 0 |
| `node <TEMP>/parse-probe.mjs` | XLSX/XLS 수치 왜곡, 누락/중복 재고 거절, 숫자 phone 예외, 날짜·단가 중복 검증 결과 수록 |
| `node <TEMP>/write-probe.mjs` | ALT→ALV 취소 경쟁과 실제 ALT 쓰기 재현; 다음 업로드 대기 실패는 MT-AUDIT2-07. finally로 복구 |
| `node <TEMP>/partial-probe.mjs` | 자연 DB integer 실패에도 앞 행 잔존; 복구 후 ID 기준 필드 전체 동일 |
| `node <TEMP>/batch-probe.mjs` | 51행 유효 판정, 첫 50행 저장 후 둘째 배치 실패, DELETE 403 주입 시 50행 잔존; 정리 후 0행 |
| `node <TEMP>/ui-price-probe.mjs` | Dashboard 12조합 통과, vi 동적 확인창, 잘못된 날짜 실패, 중복 단가 2행 저장/삭제, 완료 상태 재열기 재현 |
| `node <TEMP>/roles-probe.mjs` | user/viewer 자기 공장/관찰 모드 버튼 12조건, 숫자 전화번호 오류, 파일 형식/크기 거절 |
| `node <TEMP>/final-db-check.mjs` | INVENTORY_FINAL_MATCH=true; TEST_ROWS_REMAIN={suppliers:0,prices:0} |

검사 스크립트는 TEMP에만 작성했고 제품 코드를 변경하지 않았다. verify-theme 도구는 기존 파일을 TEMP로 복사하여 playwright-core import와 로컬 출처 제한만 추가했다. 첫 parse 도구의 Escape 닫기 대기가 실패해 실제 모달 X 버튼을 누르도록 수정 후 재실행했다. 재고 복구의 최초 배열 문자열 비교는 DB 행 순서 때문에 false였으나 ID별 모든 필드 비교 및 최종 재조회는 true였다. 실패한 도구 실행을 숨기거나 DB 복구 실패로 오해하지 않도록 구분한다.

## 5. 연습 DB에 넣은 데이터와 복구

| 시험 | 실제 변경 | 종료 확인 |
|---|---|---|
| 취소/공장 경쟁 | ALT MT004: 14/C-02 → 424242/AUDIT2-RACE | 원래 수량·위치·last_count_date·updated_at·updated_by 복구 |
| 부분 UPDATE | ALT MT006: 65/A-01 → 333333/AUDIT2-PARTIAL; MT008 2147483648은 DB 거절 | MT006 복구; ALT/ALV의 MT004·006·008 전체 6행 스냅샷과 필드 일치 |
| 공급업체 배치 | ALT `AUD2-1127-B001`~`B050` 50행; 51행 긴 코드는 DB 거절 | 시험 prefix가 처음에 0행인지 확인 후 생성, 시험 행만 삭제, 잔존 0 |
| 중복 단가 | ALT MT032 / 공급업체 null / VND / 2001-11-27 / 531001·531002 두 행 | 기록한 price_id 2개만 삭제, 잔존 0 |
| 그 외 | 숫자 미리보기·phone 오류·관찰 모드·날짜 오류·사용자 삭제 확인 취소 | INSERT/UPDATE 없음 |

공장 ID: ALT `fe53d3c3-cf7e-4fd4-baa1-0b5320e5ccaa`, ALV `a1edd665-7ffa-40ad-a8e7-c5ccda897775`(연습 DB의 값). 이전 작성자 시험 데이터 ALT-S99, MT001/002 수량, MT003 단가 등은 이번 복구 대상으로 건드리지 않았다. 로그인에 따른 브라우저 localStorage는 검사 전용 프로필에만 생성했다. 운영 데이터 변경 없음.

## 6. 미검증 및 정리 상태

- 운영/배포 DB·RLS·RPC·Express의 실제 운영 설정과 권한 계약, 원격 공격, 동시 다중 사용자, 서버 재시작/네트워크 단절 후 복구는 미검증이다.
- 51행은 배치 경계를 검증한 것이며 수천·수만 행의 처리량/메모리/진행률 검증은 아니다. XLS는 미리보기까지 실행했고 실제 XLS 등록을 별도로 누르지는 않았다. 모든 Excel 형식·수식·암호화 파일·압축폭탄·손상 파일 전수 검사는 하지 않았다.
- 실제 배포용 브라우저 재검증, 전체 axe/스크린샷 재촬영, 외부 폰트 로드, Firefox/Safari, 확대 배율·모든 좁은 창은 미검증이다. 일반 build 산출물의 존재를 배포 환경 검증으로 취급하지 않았다.
- 데이터 복구는 최종 재조회로 확인했다. 브라우저는 각 도구의 finally에서 종료했고 새 서버/컨테이너는 만들지 않았다. 기존 연습 서버 `/login`은 종료 점검에서 HTTP 200, Vite PID 208552/포트 5188이 유지됨을 확인했다.
- HEAD는 요청 값 그대로이고 추적 제품 파일 diff는 없다. 이 보고서는 미커밋이며 gitignore 대상이 아니다. 기존 `.omx/`, `.serena/` 보존. 임시 파일 정리의 최종 결과는 아래에 기록한다.
- **임시 파일 정리 차단:** 대상의 절대 경로 및 하위 reparse point 0개를 확인한 뒤 PowerShell `Remove-Item -LiteralPath ... -Recurse -Force`를 실행했으나 자동 승인 검토가 `rejected: blocked by policy`로 실행을 거절했다. 다른 프로그램으로 우회 삭제하지 않았다.
- **남은 경로:** `C:/Users/USER/AppData/Local/Temp/mt-restyle-audit2-20261127/` — 파일 48개(검사 스크립트·로그·스냅샷·테마 이미지·build dist 포함). 위 명령 표의 재현 스크립트와 원시 출력도 이 폴더에 남아 있다. 추가 제품 변경이나 실행 중인 감사용 서버는 없다.
