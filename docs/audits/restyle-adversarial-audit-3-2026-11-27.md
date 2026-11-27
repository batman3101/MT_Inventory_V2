# MT_Inventory_V2 Excel 일괄 등록 3차 감사 — 2026-11-27

**결론: 원래 2차 재현 8건은 통과했다. 다만 날짜 셀 변환과 응답 유실 후 재시도에 Medium 2건이 남아 있어, “8건 모두 해결”을 입력·통신 경계까지 확장해 받아들일 수 없다.** Critical 0 / High 0 / Medium 2 / Low 0. 제품 코드 수정·커밋·운영 접속은 하지 않았다.

## 범위

- 시작·종료 HEAD: `5adf2239a51fbae9406d64cb203dcf5bd269e73f` — 요청과 일치.
- `949898d..5adf223`, 핵심 `0c73071`의 파서·검증·쓰기·모달·타입·번역을 읽고 `5adf223`의 문서/도구를 대조했다. 범위 밖 제품 변경은 발견하지 못했다.
- 작성자 처리 문서 `docs/audits/restyle-fix-response-2-2026-11-27.md`와 지정 scratch의 `mt-restyle-audit2-response-report.md`를 검토했다.
- 실제 연습 서버 `http://localhost:5188`와 로컬 Supabase `http://127.0.0.1:44721`만 사용했다. 실행 전 서버가 제공하는 supabase 모듈의 로컬 URL을 확인하고 브라우저 출처를 두 로컬 주소로 제한했다. 기존 서버/컨테이너는 중지·재시작하지 않았다.
- 기존 재현 도구를 TEMP에 복사해 import 경로·로컬 출처 제한·시험 접두어/날짜를 바꾸고 finally 복구를 보강했다. 기존 재고 행을 삭제하는 03c는 제외했으며, 별도 검사로 upsert 후 전 열을 비교했다. 제품 파일은 변경하지 않았다.

## 지적

### MT-AUDIT3-01 — Medium — 1904 날짜 체계의 적용일을 1,462일 앞당겨 유효 처리

- **위치:** `src/utils/excelImport.ts:109`, `:111`, `:132`, `:174`.
- **확인된 문제:** 새 `cellDate`는 `XLSX.SSF.parse_date_code(value)`에 workbook의 `WBProps.date1904`를 넘기지 않는다. 1904 날짜 체계로 저장된 정상 Excel 날짜를 기본 1900 체계로 해석한다. 이전에는 날짜 셀이 거절됐으나 이제 잘못된 달력 날짜가 유효 승인되는 새 경계 결함이다.
- **재현:** `Workbook.WBProps.date1904=true`, 날짜 셀 `{t:'n', v:36496, z:'yyyy-mm-dd'}`, 실제 의미 `2003-12-03`인 XLSX를 생성하여 로그인 페이지 안에서 실제 `parseExcelFile`과 `validatePartPriceRows`를 호출했다.

```text
DATE1904_WORKBOOK true EXPECTED 2003-12-03 SERIAL 36496
rows[0].effective_from = "1999-12-02"
validation[0] = { valid: true, errors: [] }
```

- 현재 설치한 SheetJS 구현 `node_modules/xlsx/xlsx.mjs:433`에도 `if(opts && opts.date1904) date += 1462` 처리가 있다. 파서가 이 옵션을 전달하지 않는 것이 원인이다.
- **검증 경계:** 실제 XLSX 파싱·행 검증까지 확인했다. 이 잘못된 날짜 파일의 등록 버튼은 누르지 않았고 DB에 잘못된 적용일을 넣지는 않았다. 저장 payload가 파싱된 effective_from을 그대로 쓰는 영향은 코드 근거다.
- **권장 수정:** workbook 날짜 체계를 읽어 날짜 변환까지 전달하거나 지원하지 않는 체계를 명시적으로 거절한다. 같은 달력 날짜를 1900/1904 체계 각각으로 저장한 파일이 같은 YYYY-MM-DD가 되는지 검사한다.

### MT-AUDIT3-02 — Medium — 저장 후 응답 유실을 미저장으로 판단해 재시도 시 중복 단가 생성

- **위치:** `src/services/bulkImport.service.ts:399`, `:477`, `:481`; `src/components/BulkImportModal.tsx:193`, `:199`, `:202`; 중복 조회 `src/services/bulkImport.service.ts:103`.
- **확인된 문제:** SQL 한 문장의 원자성과 클라이언트가 커밋 여부를 아는 것은 별개다. 모든 transport error도 `importFailed`로 반환하고 모달은 “nothing was saved”라는 전제로 같은 미리보기 재시도를 허용한다. NULL 공급업체 단가는 DB UNIQUE가 중복을 막지 못하고, 재시도 시 validator도 다시 실행하지 않는다. `resultUnknown`은 성공 응답의 행 수 불일치만 처리하므로 이 경로에 들어가지 않는다.
- **실제 UI 재현:** ALT의 MT027 / 공급업체 공란 / VND 12345 / 적용일 2003-12-03 한 행을 미리보기로 올렸다. 첫 POST만 Playwright `route.fetch()`로 실제 DB까지 보내 201을 받은 뒤 `route.abort('failed')`로 브라우저에 전달될 응답을 끊었다. 이후 화면의 등록 버튼을 다시 눌렀다.

```text
첫 요청: DB 응답 201, DB 행 1개
화면: 등록에 실패했습니다 (TypeError: Failed to fetch)
같은 미리보기 등록 버튼: enabled
재시도 후: 같은 공장·부품·NULL 공급업체·적용일·단가의 행 2개
price_id: 146a6699-5599-48c2-9fc7-0106fb3ee5e1
          fbdaa00c-947d-44fe-bc7c-943a4a01a53e
```

- **확인/주입 구분:** 응답 유실은 도구로 주입했다. DB 저장 2회와 사용자 재시도는 실제 로컬 서비스·정상 UI를 거쳤다. 두 행은 시험 후 삭제했다. 동시에 다른 사용자가 등록하는 별도 경쟁 시나리오는 이번에 실행하지 않았다.
- **권장 수정:** 네트워크/응답 파싱 실패는 결과 불명으로 분리하고 동일 미리보기에서 무조건 재시도하지 못하게 한다. 서버의 idempotency key 또는 NULL을 포함한 업무키 중복 제약/원자적 확인으로 재시도를 안전하게 만든다. 재조회·재검증만으로는 동시 실행 경쟁까지 보장할 수 없다. 재고도 저장 여부 불명 상태에서 오래된 수량을 재전송하면 그 사이 변경을 덮을 수 있으므로 같은 결과 분류가 필요하다(후자는 코드상 위험, 별도 실측 아님).
- **작성자 주장 판정:** “한 요청이므로 부분 저장 없음”은 자연 DB 오류 시험에서 맞았다. “실패하면 아무것도 저장되지 않으므로 같은 미리보기로 재시도 가능”은 위 응답 유실 조건에서는 틀리다. 기존 재시도 취약점이 새 원자성 처리에서도 남은 것이며, 2차 03·06의 확장 경계다.

## 2차 지적 해결 판정표

아래 “원래 재현 통과”는 2차에 사용한 입력·순서를 다시 실행한 결과다. 모든 경계가 해결됐다는 의미는 아니다.

| 2차 ID | 판정 | 이번 실행 근거 |
|---|---|---|
| 01 숫자 왜곡 | 해결 확인 | XLSX/XLS의 `1,000`, `abc`, `12xyz`, 빈칸, 소수 수량, int overflow 거절; `25`, `40`, 단가 `99.5`, `1.50` 유효 |
| 02 취소·공장 혼입 | 해결 확인 | 검증 GET 1개 보류→닫기→ALV→재열기→해제: stale preview 0, 업로드 입력 1, MT004 양 공장 불변 |
| 03 부분 저장/롤백 | 원래 재현 통과; 결과 불명 처리 미해결 | 재고 두 행 중 integer 오류 시 전 행 불변; 공급업체 50행+길이 초과 1행 시 저장 0; 응답 유실은 MT-AUDIT3-02 |
| 04 숫자형 전화번호 | 해결 확인 | 숫자 전화번호 문자열 변환·유효, 실제 UI 공급업체 저장; 더블클릭 POST 1회 |
| 05 날짜 | 원래 재현 통과; 날짜 체계 경계 미해결 | 2026-02-31·2023-02-29 거절, 윤년·일반 날짜 셀 통과/실제 저장; 1904 체계는 MT-AUDIT3-01 |
| 06 NULL 공급업체 중복 | 원래 재현 통과; 재시도 경계 미해결 | 파일 두 번째 중복행 거절, 이미 DB에 있는 행 duplicatePrice; 응답 유실 후 같은 미리보기 재시도는 MT-AUDIT3-02 |
| 07 성공 후 재열기 | 해결 확인 | 재고 실제 성공 후 다시 열면 파일 입력 1개, 완료 화면에 갇히지 않음 |
| 08 오류 키 노출 | 해결 확인 | 쓰기 500 주입 시 `등록에 실패했습니다 (audit injected write failure)`; 네트워크 실패도 번역된 문구 표시 |

## 새 쓰기 경로 및 DB 조건

- **재고 필드 보존:** ALT MT027의 전체 행을 비교했다. 수량 15→7, 위치→AUD3-PRESERVE, last_count_date/updated_at/updated_by만 의도대로 변경됐다. inventory_id·part_id·factory_id는 그대로다. 연습 DB inventory의 열은 이 8개이며 누락 필드가 NULL로 지워지는 현상은 없었다. 모든 공장 재고 전체 스냅샷도 복구 후 일치했다. 운영에만 있는 추가 열/트리거는 미조회다.
- **수량 의미:** 더하기가 아닌 현재 수량 덮어쓰기로 유지된다. 기존 UPDATE와 같고 템플릿 `src/utils/excelTemplates.ts:12`의 “현재 재고 수량”, 베트남어 “Số lượng tồn kho hiện tại” 안내와 일치한다.
- **제약 일치:** 로컬 컨테이너 `supabase_db_mt_restyle_practice`에서 `pg_constraint`를 읽었다. `inventory UNIQUE(part_id,factory_id)`, `part_prices UNIQUE(part_id,supplier_id,effective_from)`, `suppliers UNIQUE(supplier_code)` 모두 조정자가 전달한 운영 조건과 같다. 운영은 직접 접속하지 않았다.
- **RLS는 미검증:** 로컬 `inventory/part_prices/suppliers` 모두 `relrowsecurity=false`다. 따라서 로컬 성공은 운영 RLS 아래 INSERT+UPDATE+SELECT 권한 통과 증거가 아니다. 기존 UPDATE만 가능한 사용자는 upsert의 INSERT 검사에서 막힐 수 있다. 운영 정책 정보가 없고 정책 변경은 범위 밖이므로 확정 결함으로 계수하지 않는다.
- **대량 경계:** 실제 importer에 공급업체 1,001행을 한 번에 전달해 한 INSERT 성공/반환 1,001행, DB count 1,001을 확인했다(로컬 서비스 측 44ms). 시험 prefix 전체 삭제 후 0행. 이 검사는 per-row 미리보기 검증을 의도적으로 건너뛴 쓰기 경로 검사이며, 5MB 파일/수만 행/운영 요청 제한·전체 UI 성능 검증은 아니다.
- 원자성은 실제 SQL 오류 조건에서 확인했다. response loss와 5xx/timeout의 커밋 여부까지 “무조건 미저장”이라고 결론 낼 수 없다.

## 실행 검증과 작성자 자료 대조

| 명령/검사 | 결과 |
|---|---|
| `git rev-parse HEAD`, `git diff 949898d..5adf223`, `git diff --check 949898d..5adf223` | 요청 HEAD 일치, 범위 검토, diff check exit 0 |
| `npm run build -- --outDir <TEMP>/dist` | exit 0, 11.46초; 기존 500kB chunk 경고 |
| `npx tsc --noEmit -p tsconfig.app.json` | exit 2, 84개 오류 |
| `npx tsc --noEmit -p tsconfig.node.json` | exit 0 |
| `npm run lint`, `npm run lint:i18n`, `npm run lint:contrast` | 모두 exit 0; ko/vi 447키 일치 |
| `node <TEMP>/type-compare.mjs` | 설치 TypeScript compiler host에 기준 파일을 메모리로 공급: before 89 / after 84 |
| `node <TEMP>/recheck.mjs after` | 원래 8건 재현, 최종 재고 전체 일치 true / 시험 공급업체·단가 잔존 0 |
| `node <TEMP>/extra.mjs after` | 1904 날짜 왜곡, 실제 응답 유실/재시도 중복, upsert 필드 비교, 1,001행 INSERT; 최종 재고 일치 true / 잔존 0 |
| `docker exec ... psql ... SELECT` | 로컬 제약·RLS 상태 읽기 및 시험 행 0 재확인; DDL·마이그레이션 없음 |

타입 오류 감소 89→84는 맞다. 다만 “줄 번호를 뺀 새 메시지 0”은 엄밀하지 않다: INSERT→UPSERT로 바뀌며 TS2769 진단의 overload 문구에 `onConflict` 등이 추가된 새 문자열 1개가 있다. 이는 기존 Supabase `never` 타입 오류의 형태 변경이며 새로운 런타임 회귀로 계수하지 않았다. 타입 검사가 통과한 것은 아니다. 이번 변경의 i18n 새 키 4개와 `{{max}}` 전달도 대조했고 누락/의미 역전은 찾지 못했다.

## 연습 DB 변경·복구, 미검증

- 재현 도구: ALT MT010 수량 31/위치 AUDIT2-OK로 실제 저장 후 모든 필드 복구. MT006/008 실패 시험은 변화 없음. MT004 공장 전환 시험 변화 없음. 공급업체 `AUD3R-OK-01` 1행, MT029/2002-12-01 단가 1행, MT028/2002-12-02 단가 1행 생성 후 삭제. `AUD3RR-001`~050 및 긴 코드 배치는 SQL 실패로 0행.
- 추가 도구: ALT MT027 15→7 및 위치·실사일·수정 메타데이터 변경 후 전 필드 복구. 공급업체 `AUD3L-0000`~`AUD3L-1000` 1,001행 생성/삭제. MT027/2003-12-03 NULL 공급업체 단가 2행 생성/삭제. 날짜 왜곡 파일은 저장하지 않음.
- 시작 시 시험 prefix/날짜가 비어 있음을 확인했다. 각 도구 finally 및 마지막 읽기 검사로 **재고 전체 스냅샷 일치, 시험 공급업체·단가 0행**을 확인했다. 기존 작성자 시험 데이터와 다른 공장 재고는 보존했다.
- 미검증: 운영 RLS/스키마 추가 열·트리거, 운영 요청 제한, 대규모 미리보기 성능, 동시 사용자 경쟁, 실제 XLS 등록, 배포용 브라우저·전체 화면/테마 재감사. 이번에는 요구대로 쓰기 경로에 범위를 한정했다.
- 임시 파일은 `C:/Users/USER/AppData/Local/Temp/mt-restyle-audit3-20261127/` 한 곳에만 작성했고 junction/링크를 만들지 않았다. 정리 결과는 아래에 기록한다. 이 보고서는 미커밋이며 제품 추적 파일 변경은 없다.
- **정리 최종 결과:** 절대 경로와 reparse point 0개를 확인한 후 지정 폴더만 `Remove-Item -LiteralPath ... -Recurse -Force`로 삭제하려 했으나 자동 승인 검토가 `rejected: blocked by policy`로 실행을 거절했다. 우회하지 않았으며 `C:/Users/USER/AppData/Local/Temp/mt-restyle-audit3-20261127/`에 검사 스크립트·로그·스냅샷·build dist 등 **파일 20개**가 남았다. 재현 스크립트/원시 결과도 그 폴더에 있다.
- 종료 점검: HEAD 일치, `git diff --exit-code` 0, 미추적은 기존 `.omx/`, `.serena/`와 이 보고서뿐. 보고서는 gitignore 대상 아님. 연습 서버 `http://localhost:5188/login` HTTP 200, 감사용 새 서버/컨테이너 없음.
