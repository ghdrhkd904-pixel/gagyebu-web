# 우리집 가계부 (웹)

월급에서 고정비·용돈·가계 지출을 빼고 **이번 달 남은 돈**을 보여 주는 가계부입니다.
설치 없이 PC·휴대폰 브라우저에서 열리고, 자료는 GitHub 비공개 저장소에 자동 저장돼서 **어디서나 같은 자료**를 씁니다.
아내(가족)에게는 **암호화된 보기 전용 링크**를 보내면 항상 최신 가계부를 볼 수 있어요.

👉 **https://ghdrhkd904-pixel.github.io/gagyebu-web/**

(구조는 [310 계모임](https://github.com/ghdrhkd904-pixel/gyemoim-310)과 같아요.)

---

## 쓰는 법

### 처음 한 번 — GitHub 자동 저장 연결
1. 저장소 두 개를 준비해요 (GitHub → New repository)
   - `gagyebu-web` — **공개**. 이 화면(웹앱)과 가족용 암호화 자료가 올라가요.
   - `gagyebu-data` — **비공개**. 가계부 원본(`gagyebu_data.json`)이 저장돼요.
2. 웹앱을 열고 **GitHub 에서 불러오기** (이미 자료가 있으면 **설정 → GitHub 자동 저장 연결**)
3. **열쇠(토큰) 만들기 화면 열기** → GitHub 에서
   - Token name: `우리집가계부` · Expiration: 길게(예: 1년)
   - Repository access: **Only select repositories** → `gagyebu-web`, `gagyebu-data`
   - Permissions → **Contents: Read and write** → **Generate token** → `github_pat_…` 복사
4. 앱에 붙여넣고 **연결하기**. 휴대폰에서도 같은 방법으로 한 번 연결하면 끝.

> 열쇠는 그 기기 브라우저에만 저장되고 자료 파일·가족 화면에는 들어가지 않아요.

### 예전 엑셀 가계부 옮기기
**설정 → 예전 엑셀 가계부 가져오기** (처음 화면의 **예전 엑셀 가계부로 시작**도 같음).
'4월', '10월'처럼 달마다 시트가 있는 엑셀에서 월급·고정비(금액 바뀐 기록 포함)·용돈·카드/현금 내역을 가져오고,
달마다 **엑셀 맨 아래 남은 돈과 같은지(✓)** 보여 줘요.

### 매달
1. **매달** 탭: 월급(실수령액) 넣기 — 지난달과 같으면 버튼 한 번
2. **쓴 돈** 탭
   - **카드 명세서**: 카드사 홈페이지에서 받은 엑셀(.xlsx·.xls·.csv)을 넣으면 한 번에 들어가요.
     하나카드처럼 **보안메일**로 오는 명세서는 보안메일을 열어(생년월일) **전체 선택·복사 → 붙여넣기 칸에 붙여넣기**.
     이미 있는 거래는 빠지고, 고른 가계/용돈 분류는 가맹점별로 기억해서 다음부터 자동이에요.
   - **쓴 돈 넣기**: 현금·이체로 쓴 것
3. **결산** 탭: 남은 돈 확인 → **결산 확정** → 이미지(카톡)·엑셀·PDF

### 가족 링크 (아내에게 보내기)
**설정 → 가족 링크 만들기 → 링크 복사** → 카톡으로 한 번 보내기. 이후 고친 내용은 몇 초~1분 안에 자동 반영돼요(보기 전용).
- 자료는 AES-256 으로 **암호화**돼서 올라가고, 비밀키는 링크의 `#` 뒤에만 있어요. 링크를 모르는 사람은 볼 수 없어요.
- 링크가 밖으로 샜으면 **링크 바꾸기** → 예전 링크는 바로 안 열려요.
- 휴대폰에서 **홈 화면에 추가**해 두면 앱처럼 열려요.

### 계산 규칙 (예전 엑셀과 같음)
- **남은 돈 = 월급·기타 수입 − 고정비 − 이번 달 용돈 − 가계 지출**
- 용돈으로 분류한 거래는 용돈 금액 안에서 쓴 것이라 남은 돈에서 또 빼지 않아요(용돈 남은 금액만 줄어요).
- 분류 안 한 거래는 가계 지출로 계산해요.
- 카드 명세서는 기본으로 '명세서 하나 = 한 달'. 직접 넣는 카드 거래는 카드의 **명세서 마감일**(설정 → 카드)이 지나면 다음 달로.

---

## 개발·배포

```bash
npm ci
npm run xlsx           # SheetJS(엑셀) — 공식 배포처 cdn.sheetjs.com 에서
npm run dev            # http://localhost:5173
npm test               # 계산·예전 엑셀·카드 명세서·내보내기·암호화 (가상 파일)
npm run build:pages    # dist/ (웹) + dist/offline.html (파일 1개짜리)
```

`main` 에 올리면 GitHub Actions(`.github/workflows/deploy.yml`)가 테스트 → 빌드 → GitHub Pages 배포.
(처음 한 번: 저장소 Settings → Pages → Source = **GitHub Actions**)

| 무엇 | 어디 |
|---|---|
| 가계부 원본 | 비공개 `gagyebu-data` / `gagyebu_data.json` (저장할 때마다 GitHub 기록에 이전 버전이 남음) |
| 가족용 자료 (AES-256-GCM) | 공개 `gagyebu-web` 의 `family-data` 브랜치 / `family.enc.json` |
| 이 기기 사본 | 브라우저 localStorage (인터넷이 끊겼을 때·저장 전) |

```
src/domain/   계산(calc), 항목 짐작, 엑셀 내보내기, 가족용 자료
src/import/   파일 읽기(sheet: xlsx·xls·HTML 표·CSV), 예전 엑셀(legacy), 카드 명세서(card)
src/features/ 화면 (홈·쓴 돈·결산·매달·설정)
src/sync/     GitHub 저장·암호화 (310 계모임과 같은 코드)
src/store/    자료 상태·자동 저장
```

### 개인정보
- 실제 카드 내역·엑셀·백업은 `.gitignore` — 커밋하지 않아요. 테스트는 가상의 숫자만 써요.
- 공개 저장소에는 화면 코드와 **암호화된** 가족용 자료만 올라가요.

글꼴: [Pretendard](https://github.com/orioncactus/pretendard) (SIL Open Font License 1.1)
