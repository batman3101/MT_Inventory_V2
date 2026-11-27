# 3차 감사 지적 처리 결과 — 2026-11-27

**결론: 지적 2건(Medium 2)을 모두 직접 재현했고 둘 다 고쳤다 (`2622025`). DB 변경 없음.** 2차 지적 01~08 의 재현 도구를 다시 돌려 결과가 이전 승인본과 글자 그대로 같음을 확인했다(모두 통과, 시험 데이터 모두 복구).
빌드 통과, 타입 검사 84건(기준 89건, 새 오류 0), lint 0, 번역 키 448개 일치, 대비 통과, 테마 검증 개발 41/41·배포용 빌드 34/34.

- 감사 보고서: `docs/audits/restyle-adversarial-audit-3-2026-11-27.md` (대상 `5adf223`, Codex)
- 수정 커밋: `2622025` (브랜치 `feat/workboard-style`). 이 문서와 확인 자료는 그 뒤 docs 커밋.
- 재현 도구: `docs/restyle/tools/probe-bulk-audit3.mjs` — 수정 전 코드(`5adf223` 파일로 잠시 되돌림)와 수정 후 코드에 같은 시험. 원문 `docs/restyle/bulk-import-audit3-result.txt`.
- 모두 PC 안의 연습용 로컬 Supabase 에서만 했다. 운영 DB 접속 없음.

## 1. 지적별 처리

| ID | 판정 | 수정 전 재현 (`5adf223`) | 수정 후 (`2622025`) |
|---|---|---|---|
| MT-AUDIT3-01 1904 날짜 체계 | **수정** | 1904 체계 파일의 날짜 셀(일련번호 36496, 실제 2003-12-03) → `"1999-12-02"`, **유효** | `"2003-12-03"` 유효. 같은 날짜를 1900 체계(37958)로 저장한 파일과 같은 결과 |
| MT-AUDIT3-02 응답 유실 후 재시도 중복 | **수정** | 단가(MT027·공급업체 없음·2003-12-03): 첫 요청은 DB 에 저장(201)됐는데 응답이 끊김 → 화면 "등록에 실패했습니다 (TypeError: Failed to fetch)", 등록 버튼 **활성** → 다시 누르면 **같은 단가 2행**. 재고도 같은 화면(재전송 가능) | 화면: 창이 닫히고 경고 "연결이 끊겨 저장되었는지 확인하지 못했습니다. 목록을 확인한 뒤, 필요하면 파일을 다시 선택해 주세요", 같은 미리보기로 다시 등록할 수 없음. 같은 파일을 다시 고르면 검증이 다시 돌아 "같은 부품·공급업체·적용일의 단가가 이미 있습니다"로 거절, 버튼 비활성. **DB 1행**. 재고도 같은 경고, 재전송 없음 |

시험으로 생긴 행은 지웠고(단가 0행, 시험 전과 같음) 재고는 두 공장 행의 모든 열을 시험 전과 같게 되돌렸다.
응답 유실은 도구가 만들었다: 첫 쓰기 요청을 실제로 DB 까지 보낸 뒤(`route.fetch`, 201/200 받음) 그 응답만 브라우저에 전달하지 않았다(`route.abort`). 재시도·재선택은 실제 화면 조작이다.

## 2. 어떻게 고쳤나

**01 (`src/utils/excelImport.ts`).** 통합 문서의 `Workbook.WBProps.date1904` 를 읽어 날짜 셀 변환(`XLSX.SSF.parse_date_code(value, { date1904 })`)에 넘긴다. SheetJS 가 1904 체계에서 1,462일을 더해 같은 달력 날짜를 돌려준다. 그 밖의 날짜 처리(서식 없는 숫자는 날짜로 보지 않음, 달력 검사)는 그대로.

**02 (`src/services/bulkImport.service.ts`, `BulkImportModal.tsx`).** 감사 지적대로 "한 문장이라 원자적"과 "브라우저가 저장 여부를 안다"는 다르다.
- 실패를 둘로 나눴다. DB 가 자기 오류로 답한 경우(오류에 SQLSTATE/PostgREST 코드가 있고 HTTP 4xx·500 응답) → 문장이 취소됐으므로 "저장 안 됨" — 지금처럼 오류 문구를 보이고 같은 미리보기로 다시 등록할 수 있다.
- 그 밖(연결 끊김·응답 유실 = 상태 0, 502/503/504 게이트웨이 오류, 응답 전에 던져진 예외) → "저장 여부 불명"(`bulkImport.errors.resultUncertain`). 창은 같은 미리보기를 다시 보내지 않고, 경고를 10초 보여 준 뒤 목록을 다시 읽는다(페이지가 창을 닫음).
- 사용자가 파일을 다시 고르면 검증이 처음부터 돈다: 단가는 2차 06 의 DB 중복 검사, 공급업체는 코드 중복 검사가 이미 저장된 행을 거절한다. 재고는 같은 파일이면 같은 값을 다시 쓰고, 그 사이 다른 변경이 있었다면 사용자가 목록을 보고 판단한다(같은 미리보기의 자동 재전송은 없음).
- 이 판단은 앱(브라우저)에서만 한다. 서버 쪽 멱등 키(idempotency key)나 NULL 을 포함한 DB 중복 제약은 DB 변경이 필요해 하지 않았다(아래 4).

새 번역 키 1개: `bulkImport.errors.resultUncertain` (ko/vi).

## 3. 운영 RLS 아래에서 재고 upsert 가 막힐 가능성 — 저장소로 판단한 범위

결론: **위험이 실제로 있다. 저장소의 기본 정책 파일을 그대로 적용한 DB 라면 재고 일괄 등록이 (기존 행만 고치는 파일까지) 통째로 실패한다.** 운영이 그 정책인지는 접속하지 않아 모른다. 실패하더라도 부분 저장은 없다(한 문장).

1. **upsert 에 필요한 것.** `INSERT ... ON CONFLICT DO UPDATE ... RETURNING` 은 anon 역할에 inventory 의 INSERT(새 행 검사)·UPDATE(충돌 행)·SELECT(충돌 행 읽기·반환)를 모두 요구한다. **이전 일괄 등록은 이미 있는 행이면 UPDATE 만 썼다.** 그래서 "UPDATE 는 허용, INSERT 는 거부"인 DB 에서는 이전에 되던 "기존 재고 수량 일괄 수정"이 이제 실패한다.
2. **저장소의 정책 파일이 바로 그 조합이다.**
   - `database/db_setup.sql` 177행: `"쓰기 권한" ON inventory FOR INSERT WITH CHECK (auth.role() = 'authenticated')`, 186행: UPDATE 도 `authenticated`.
   - `database/db_migration.sql` 90~91행: inventory UPDATE 정책만 `USING (true)` 로 바꿈 — INSERT 는 그대로 `authenticated`.
   - 이 앱은 Supabase Auth 를 쓰지 않고 anon 키로 요청하므로(`auth.role()` = `anon`), 두 파일 그대로라면 **inventory INSERT 는 막히고 UPDATE 는 허용**된다. 이 DB 에서 새 코드의 재고 일괄 등록은 RLS 위반(42501)으로 실패한다.
   - 다른 정의 `database/multi_factory_rls.sql`(앱이 설정하지 않는 `app.current_user_id` 기반 — `src`·`server`·`api` 검색 0건), `database/rls_policies_improved.sql`(`auth.email()` 기반)은 적용됐다면 INSERT·UPDATE 를 모두 막아 재고 편집까지 안 됐을 것이므로 운영 정책일 가능성은 낮다고 본다(추정).
3. **반대 근거 (운영에서 INSERT 가 허용돼 있을 가능성).** 브라우저가 anon 키로 inventory 에 직접 INSERT 하는 기존 기능이 있다 — 부품 추가 시 재고 행 자동 생성(`src/services/parts.service.ts` 151행), 재고 추가(`inventory.service.ts` 145행). 운영에서 **부품 추가가 정상 동작한다면** INSERT 가 허용된 것이고 upsert 도 통과할 것이다(UPDATE·SELECT 는 재고 편집 화면이 이미 씀). 반대로 운영에서 부품 추가가 "재고 레코드 생성 실패"(`INVENTORY_CREATE_FAILED`)로 끝난다면 같은 원인으로 재고 일괄 등록도 실패한다.
4. **연습 DB 에서 그 정책 조합을 잠시 재현해 확인했다.** 연습 DB 는 화면 확인용으로 RLS 를 끈 상태라 평소 성공은 운영 RLS 통과의 증거가 아니다(감사 지적 그대로). 그래서 **로컬 연습 DB 에서만** inventory 에 RLS 를 켜고 위 두 파일과 같은 정책(SELECT true / INSERT `auth.role()='authenticated'` / UPDATE true)을 임시로 만든 뒤 anon 키로 시험했다:
   - UPDATE(이전 일괄 등록·재고 편집 방식): **성공**
   - 같은 기존 행의 upsert(새 일괄 등록 방식): **`42501 new row violates row-level security policy for table "inventory"`**
   - 끝난 뒤 임시 정책 삭제·RLS 다시 끔(정책 3개·RLS 꺼짐, 시험 전과 같음), 시험한 행(MT027 ALT)은 모든 열이 시험 전과 같음을 확인. 마이그레이션 파일은 만들지 않았다. 원문 `docs/restyle/bulk-import-audit3-result.txt` 끝.
5. **병합 전·후에 주인이 확인할 것.** 운영에서 ① 부품 추가가 되는지(최근에 된 적이 있는지) ② 병합 후 재고 일괄 등록을 **이미 있는 부품 1행짜리 파일**로 먼저 시험. ②가 "등록에 실패했습니다 (new row violates row-level security policy …)" 로 끝나면 운영 inventory INSERT 정책이 `authenticated` 전용인 것이고, 해결은 DB 정책 변경(주인 승인 사항) 또는 이 경로를 UPDATE 전용으로 되돌리는 코드 변경(그 경우 여러 행 원자성이 다시 깨짐) 중 선택이다. 이번 작업에서는 정책을 바꾸지 않았다.

## 4. 고치지 않은 것

- 서버 쪽 멱등 키, NULL 공급업체를 포함한 단가 중복 DB 제약(`UNIQUE NULLS NOT DISTINCT` 또는 부분 인덱스), 검증~저장을 한 트랜잭션으로 하는 DB 함수: 모두 DB 변경(마이그레이션)이 필요하고 이번 범위에서 금지. 이번 수정으로 "응답 유실 후 같은 미리보기 재시도"는 막혔지만, **두 사람이 같은 순간에 같은 단가를 등록하는 경쟁**은 여전히 앱 검사만으로는 막을 수 없다.
- "저장 여부 불명"에서 결과를 자동으로 다시 조회해 저장됐는지 판정하는 기능: 단가는 같은 값의 기존 행과 구별할 방법이 없고(멱등 키 없음), 사용자가 목록을 확인 후 파일을 다시 고르면 검증이 같은 역할을 한다.

## 5. 다시 돌린 검사 (`2622025`)

| 명령 | 결과 |
|---|---|
| `probe-bulk-audit3.mjs before` / `after` | 위 1장 (수정 전 재현 2건 → 수정 후 해소, 복구 확인) |
| `probe-bulk-audit2.mjs after` (2차 01~08) | 출력이 0c73071 승인본과 ID 를 가린 뒤 **글자 그대로 같음** — 8건 통과, 복구·정리 9/9 |
| `npm run build` | exit 0 (9.26s), 기존 500kB 경고 |
| `npx tsc --noEmit -p tsconfig.app.json` | 84건 (기준 89, 직전 0c73071 84). 오류 첫 줄 기준 새 메시지 0. 감사가 지적한 대로 기존 Supabase `never` 타입 오류(TS2769)의 여러 줄 설명에 `onConflict` 가 들어간 형태 변화는 0c73071 부터 있다 — 같은 오류의 문구 변화 |
| `npx tsc --noEmit -p tsconfig.node.json` | exit 0 |
| `npm run lint` / `lint:i18n` / `lint:contrast` | 0건 / 448키 일치 / 통과 |
| `verify-theme.mjs` | 개발 서버 41/41, 배포용 빌드 34/34 |
| 배포용 빌드 Excel 창 | 템플릿 → 미리보기·등록 버튼, `.txt` → 형식 오류 (등록 안 누름) |

## 6. 정리

- 감사 임시 폴더 `C:/Users/USER/AppData/Local/Temp/mt-restyle-audit3-20261127/`: 항목 22개, 링크(reparse point) 0개, 폴더 자체도 링크 아님을 확인한 뒤 삭제. 작업공간 `node_modules`(폴더 291개) 그대로.
- 연습 서버(http://localhost:5188)는 최신 코드로 켜 둠.
