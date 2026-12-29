# CiteRay · AI 인용 문장 교정실

뉴스레터 편집자가 AI 답변에 인용된 글을 고르고, 실제 답변과 대조해 원고를 교정하고, 발행 후 변경까지 확인하는 도구입니다.

**첫 실행** — Node.js 22에서 `npm ci` → `npm run dev` → [localhost:3000](http://localhost:3000). 키 없이도 저장한 예시가 열립니다. 최신 조회는 서버의 `GENRANK_API_KEY`를 사용합니다.

| 실제 요청 | 경로 |
|---|---|
| [브라우저 → CiteRay](src/components/review/useReviewSources.ts) | `GET /api/review/latest?slug=financial-banks-best-general-3` |
| [서버 → GenRank.com API v2](src/app/api/review/latest/route.ts) | `GET https://www.genrank.com/api/v2/questions/{slug}/results?language=ko` |
| 모임통장 요청 예시 | `GET https://www.genrank.com/api/v2/questions/financial-banks-best-general-3/results?language=ko` |

`responses[].citations[].url`로 인용 주소를 묶습니다. `response_text`와 `entities[]` 중 `role=answer`, `rank=1`로 첫 브랜드를 대조합니다. `week_start`, `methodology_version`으로 측정 조건을 확인합니다.

최신 응답은 서버에서 30분간 재사용합니다. 지연·빈 응답·한도 초과 시 사용 중인 자료와 이유를 표시합니다. 고정한 예시와 편집 중인 내용은 사용자가 전환할 때까지 유지합니다.

## 마감 전, 두 편만 읽는다면?

2026년 12월 20일 주 [모임통장 질문](https://www.genrank.com/ko-kr/q/financial-banks-best-general-3)에 대한 AI 답변 여섯 개에는 링크가 32번 등장합니다. 서로 다른 URL은 24개입니다. 인용 횟수가 가장 높은 두 기사를 골랐더니 똑같은 세 곳이 두 기사를 인용했습니다.

1. [첫 화면](http://localhost:3000)에서 한국경제와 녹색경제신문 옆의 01·02 열을 살펴보세요. 두 열에서 Claude, Gemini, Google AI 요약에만 표시가 있습니다.
2. **글 바꿔 2곳 더 보기**를 누르면 두 번째 글만 바뀝니다. 네이버 AI 탭과 브리핑이 추가되고, 남은 답변은 ChatGPT입니다. **한 편 더 추천받기**로 6곳이 모두 포함됩니다.
3. 글 제목 위 출처 이름은 외부 글을, 서비스 이름은 AI 원문을 엽니다. **변경**에서 읽을 글을 직접 고정하거나 제외하세요. 선택한 주소가 인용된 횟수만으로 그 주장의 사실 여부는 알 수 없습니다. 직접 읽은 글만 체크하세요.
4. **검토 메모 복사**로 남은 답변과 링크를 넘기세요. **발행 기록에 저장**으로 문장과 출처 목록을 함께 보관하면 같은 브라우저에서 미검토 글을 이어서 읽을 수 있습니다.

| [교체 전 · 3곳](docs/demo/reading-start.png) | [교체 후 · 5곳](docs/demo/reading-swap.png) |
| --- | --- |
| ![같은 세 곳이 인용한 두 기사](docs/demo/reading-start.png) | ![한 편 교체로 네이버 AI 탭과 브리핑이 추가된 화면](docs/demo/reading-swap.png) |

<p>
  <img src="docs/demo/reading-mobile.png" width="30%" alt="휴대폰에서 선택한 글을 인용한 다섯 답변과 남은 ChatGPT 확인" />
  <img src="docs/demo/reading-resume.png" width="30%" alt="모닝레터 12호에서 남은 글 한 편을 이어서 검토하는 예시" />
  <img src="docs/demo/reading-empty.png" width="30%" alt="테스트용 빈 응답에서 고정 자료가 유지되고 다시 시도할 수 있는 화면" />
</p>

**계산 기준** — [출처 추천 코드](src/domain/reading.ts)는 안전한 HTTP(S) 주소 전체를 비교합니다. 같은 답변 안의 중복은 한 번만 세고, 도메인이 같아도 쿼리가 다른 글은 구별합니다. 각 주소를 인용한 서비스 집합을 합치면서 최대 64가지 조합별로 가장 짧은 글 목록을 보존합니다. 고정한 글을 포함하고 제외한 글을 빼고 나서, 설정한 편수 이내에서 가장 많은 서비스를 포함하는 조합을 고릅니다. 같은 답변 수라면 더 짧은 목록을 우선합니다.

**저장 자료와 최신 조회** — [저장한 응답](data/review-weeks.json)과 검증된 API 응답에 같은 계산을 적용합니다. 첫 화면은 12월 20일 주를 고정합니다. **최신 응답으로 교정**을 선택하면 자료에 맞춰 다시 계산합니다. [여섯 가지 사례의 회귀 테스트](tests/domain/reading.test.ts)와 [API 경로 및 실패 복구 검사](tests/infrastructure/latest-review.test.ts)는 `npm test`로 실행합니다.

**같은 글, 다른 첫 이름** — [12월 27일 주 자산관리 앱](http://localhost:3000/review/personal-finance-apps-ko?week=2026-12-27&claim=first)의 ‘두 답변 실험’에서 **Gemini와 Google AI 요약 비교**를 누르세요. 두 답변 모두 [다이티 글](https://blog.dighty.com/trend/?bmode=view&idx=14176709)을 인용하지만 처음 언급한 브랜드는 각각 토스와 뱅크샐러드입니다. 이 링크가 추천 순서를 결정했는지는 알 수 없습니다.

## 발행 후 점검과 이전 시연

이미 보낸 뉴스레터에 “AI 여섯 곳 모두 토스를 **먼저** 언급했다”고 썼습니다. 다음 호에 정정문을 실어야 할까요? CiteRay는 편집자가 발행한 문장과 당시 답변을 함께 보관하고 새 응답과 대조합니다. 발행 당시 틀렸던 문장, 이후 수치가 바뀐 문장, 측정 조건이 달라 비교하기 힘든 문장을 구분합니다.

**데이터 출처 [GenRank.com](https://www.genrank.com/ko-kr) API v2** · Next.js 15 App Router · React 19 · TypeScript

[교정실 열기](https://citeray.vercel.app/) · [토스 주간 검토](https://citeray.vercel.app/review/personal-finance-apps-ko?week=2026-12-27&brand=토스&claim=first) · [카카오뱅크 재검토](https://citeray.vercel.app/review/financial-banks-best-general-3?week=2026-12-27&brand=카카오뱅크&claim=first#weekly)

**[발행 후 점검 시연 · 한국어 음성 및 자막](https://www.youtube.com/watch?v=bvcrzRBhnJM)** · [00:03 발행 기록](https://www.youtube.com/watch?v=bvcrzRBhnJM&t=3s) · [00:10 정정 알림과 반례](https://www.youtube.com/watch?v=bvcrzRBhnJM&t=10s) · [00:30 정정문 복사](https://www.youtube.com/watch?v=bvcrzRBhnJM&t=30s) · [00:36 모바일 비교 보류](https://www.youtube.com/watch?v=bvcrzRBhnJM&t=36s)

## 지난 호에 잘못 썼다면?

[이 버전을 실행](#첫-실행)한 뒤 **발행 후 점검**을 엽니다. 아직 발행 기록이 없으면 실제 주간 응답을 사용한 두 예시가 열립니다. 예시는 개인 기록에 저장되지 않습니다.

![문장 속 주장 6건과 실제 첫 등장 2건을 대조하고 정정문과 반례를 여는 화면](docs/demo/proof-issued-desktop.png)

1. **개인 자산관리 앱**에서 발행 문장의 주장 6/6건과 [질문 원문](https://www.genrank.com/ko-kr/q/personal-finance-apps-ko)을 대조합니다. 2026년 12월 27일 주간 답변에서 토스는 여섯 곳에 등장했고 먼저 등장한 곳은 두 곳입니다. 반례 버튼을 누르면 해당 서비스의 원문이 열립니다. **정정문 복사**로 고친 문장과 측정 주, 집계, 질문·브랜드 출처를 가져옵니다.
2. **모임통장**에서는 [카카오뱅크가 맨 먼저 나온 답변](https://www.genrank.com/ko-kr/q/financial-banks-best-general-3)이 12월 20일 6건과 27일 4건입니다. 측정 방식이 v7.2에서 v7.3으로 바뀌어 단순 증감을 판단하지 않습니다. 바뀐 서비스 이름을 누르면 두 응답을 읽을 수 있습니다.
3. **문장 교정실 → 발행 기록하기**에서 실제로 사용한 표현과 발행물 이름을 선택합니다. 다음에 같은 브라우저로 열면 점검할 기록이 첫 화면에 표시됩니다. 검토 완료와 취소는 내 기록에만 반영됩니다. 메일이나 게시물을 자동으로 발송하지 않습니다.

<p>
  <img src="docs/demo/proof-capture-mobile.png" alt="발행한 표현과 당시의 공개 근거 저장" width="245">
  <img src="docs/demo/proof-revisit-mobile.png" alt="재방문한 편집자에게 표시되는 모닝레터 12호의 정정 알림 예시" width="245">
  <img src="docs/demo/proof-bank-mobile.png" alt="측정 방식이 달라 카카오뱅크 두 주의 직접 비교를 보류한 예" width="245">
</p>

| 점검 결과 | 다음 호에서 할 일 |
| --- | --- |
| 정정 필요 | 발행 당시 이미 반례가 있었거나 같은 주의 수치가 정정됐다면 해당 주의 출처와 정정문을 확인합니다. |
| 후속 안내 | 같은 조건에서 새 주차의 수치가 바뀌면 지난 호의 날짜를 유지하고 새 수치를 덧붙입니다. |
| 비교 보류 | 방식·질문·서비스가 달라지면 새 주차만 설명합니다. 동일 브랜드나 순서를 확인할 수 없을 때는 확정 문구를 만들지 않습니다. |
| 유지 | 해당 표현이 근거와 일치합니다. 필요하면 서비스별 답변을 다시 읽습니다. |

[판정 기준](src/domain/publication.ts) · [판정 테스트](tests/domain/publication.test.ts) · [첫 화면과 API의 연결](src/domain/desk-review.ts) · [휴대폰 정정 화면](docs/demo/proof-issued-mobile.png)

**발행 기록과 개인정보** · 발행물 이름은 선택 사항입니다. 이 브라우저의 로컬 저장소에 선택한 표준 문장 또는 교정문과 당시 공개 원문·인용 링크, 검토 상태를 최대 24건 보관합니다. 편집 중인 자유 입력 원고는 저장하지 않습니다. 브라우저 데이터를 지우면 기록도 사라집니다. 다른 기기와 동기화하거나 창을 닫은 동안 알림을 보내지 않습니다.

## 시연 환경

[발행 후 점검 영상](https://www.youtube.com/watch?v=bvcrzRBhnJM)은 [기능 커밋](https://github.com/tayayayait/genpark/commit/c8e6ff8dc9ca5bac7bfb0d31661337f44fb782b6)의 로컬 빌드에서 실제 GenRank 응답으로 녹화했습니다. 모닝레터 12호는 시연용 발행물입니다. Playwright로 PC와 휴대폰 크기의 화면을 녹화하고 Python, Pillow, FFmpeg로 편집했습니다. 앞선 시연을 위해 OpenAI Sound로 만든 한국어 AI 음성을 이번 화면에 맞춰 재편집했습니다.

### 이전 버전 시연

**[한국어 음성으로 시연 영상 보기](https://www.youtube.com/watch?v=V34zXs1xG40)** · [00:13 두 답변 실험](https://www.youtube.com/watch?v=V34zXs1xG40&t=13s) · [00:37 출처 포함 복사](https://www.youtube.com/watch?v=V34zXs1xG40&t=37s) · [00:49 주차별 원문 대조](https://www.youtube.com/watch?v=V34zXs1xG40&t=49s)

영상은 [이 버전](https://github.com/tayayayait/genpark/commit/1f5d190ced896ff47f476e32d4c31b57cf6981ac)의 실제 화면을 Playwright로 녹화하고 Python, Pillow, FFmpeg로 편집했습니다. OpenAI Sound로 한국어 AI 내레이션을 제작했습니다. 마지막 장면은 서버 키가 연결된 로컬 빌드에서 [12월 20일 모임통장 질문](https://citeray.vercel.app/review/financial-banks-best-general-3?week=2026-12-20&brand=카카오뱅크&claim=first)과 당시 최신 원문을 대조한 결과입니다. 이후 새 측정이 공개되면 조회 결과가 달라질 수 있습니다.

## 두 답변만 봤다면?

ChatGPT와 Gemini만 읽은 편집자는 “두 곳 모두 토스를 먼저 언급했다”고 쓸 수 있습니다. **나머지 4건 펼치기**를 누르면 다른 네 곳에서는 모두 뱅크샐러드가 먼저 나왔음을 확인할 수 있습니다. 여섯 곳 중 두 곳을 고르는 15가지 조합에서 토스가 두 번 다 앞선 경우는 이 한 쌍뿐입니다.

![두 곳에서 일치한 표현을 전체 여섯 곳의 원문으로 검토하는 화면](docs/demo/wide-reveal.png)

1. [이 버전을 실행](#첫-실행)하고 [자산관리 앱 12월 27일 주](http://localhost:3000/review/personal-finance-apps-ko?week=2026-12-27&claim=first)의 **두 답변 실험**에서 **나머지 4건 펼치기**를 누릅니다. **ChatGPT 대신 Claude 선택하기**를 누르면 고른 두 답변 중 일치하는 답변이 2건에서 1건으로 바뀝니다. 전체 응답 집계는 그대로입니다.
2. **두 곳 모두 일치한 조합**을 열고 ‘한 곳만’을 선택하면 해당하는 8쌍을 살펴볼 수 있습니다. 서비스 이름 옆의 화살표로 [실제 반례](docs/demo/wide-counter.png)를 확인합니다.
3. **검증 메모 복사**로 비교한 서비스, 조합 수, 전체 응답 기준 교정문과 질문 출처를 함께 가져갑니다. 모든 예시는 2026년 12월 27일 측정 주에 대한 결과입니다.

<p>
  <img src="docs/demo/proof-draft-mobile.png" alt="휴대폰에서 수정안 적용과 출처 포함 복사" width="245">
  <img src="docs/demo/phone-study.png" alt="두 답변에서 전체로 확장해 누락한 네 응답을 확인하는 실험" width="245">
  <img src="docs/demo/phone-api.png" alt="선택한 주의 저장본과 GenRank API가 반환한 응답의 등장 순서를 대조" width="245">
</p>

## 한 문장 교정하기

1. [교정실](https://citeray.vercel.app/)에서 **모두** 또는 **먼저**를 누릅니다. 처음 나온 브랜드와 각 서비스의 원문, 연결된 출처를 확인합니다.
2. **수정안 적용**으로 ‘모두 먼저’를 ‘6건 모두에 등장했고, 2건에서 가장 먼저’로 고칩니다. **되돌리기**로 원문을 복원하거나 **출처 포함 복사**로 주차, 질문, 수치, [GenRank 원문 주소](https://www.genrank.com/ko-kr/q/personal-finance-apps-ko)를 가져갑니다.
3. 검토 표현을 **모두 언급**으로 바꿔 결론이 달라지는지 확인합니다. 문장 편집은 화면에 제시된 질문과 브랜드, 두 표현에 한정합니다. 임의의 제품 평가나 추천 사유를 입력하면 판정을 보류합니다.
4. [12월 20일 모임통장 질문](https://citeray.vercel.app/review/financial-banks-best-general-3?week=2026-12-20&brand=카카오뱅크&claim=first)을 저장하고 보관함에서 새 측정을 엽니다. 카카오뱅크가 맨 먼저 나온 응답은 20일 6/6건, 27일 4/6건입니다. 측정 방식이 v7.2에서 v7.3으로 바뀌어 단순 증감 비교는 보류합니다.
5. [신용대출 질문](https://citeray.vercel.app/review/financial-loans-transactional-general?week=2026-12-27)에서는 등장 순서를 알 수 없는 응답을 확인합니다. 전체 여섯 건 중 다섯 건만 집계하고 확정 문장과 복사를 제공하지 않습니다.

**저장과 공유** · 이 브라우저의 보관함에는 검토 조건과 집계만 최대 50개 저장됩니다. 공유 주소는 질문, 주차, 브랜드, 검토 표현만 담습니다. 직접 쓴 원고는 브라우저 메모리 안에서만 대조합니다. 외부 질문 페이지는 시간이 지나면 내용이 바뀔 수 있습니다.

### 적용과 재검토 화면

[교정문 적용 결과](docs/demo/wide-applied.png)에서 원고와 수정 전 문장을 한 화면에서 볼 수 있습니다.

<p>
  <img src="docs/demo/phone-shelf.png" alt="휴대폰에서 12월 20일 검토를 저장하고 새 측정 열기" width="280">
  <img src="docs/demo/phone-new.png" alt="모임통장 두 주의 첫 등장 건수와 측정 방식 변경 안내" width="280">
</p>

## 첫 실행

Node.js 22와 npm을 사용합니다. 이 저장소를 내려받은 폴더에서 실행합니다.

```sh
npm ci
npm run dev
```

[로컬 홈](http://localhost:3000)을 엽니다. 다른 포트를 지정했다면 터미널에 표시된 주소를 사용합니다. 기본 예시는 API 키나 회원가입 없이 열립니다. 외부 지도 타일과 글꼴을 불러오려면 인터넷 연결이 필요합니다.

| 보조 기능 | 화면에서 확인할 내용 |
| --- | --- |
| [토스 분석](http://localhost:3000/xray?brand=토스) | AI별 4주 추천률과 주간 순위를 비교합니다. **AI별 실제 답변 · 출처**에서 [개인 자산관리 앱 질문](https://www.genrank.com/ko-kr/q/personal-finance-apps-ko)에 대한 답변과 인용 링크를 확인합니다. |
| 추천 근거 흐름도 | AI → 답변 발췌 → 인용 도메인 순으로 살펴봅니다. **출처 비교**에서 비교 대상과 다른 인용 패턴을 확인합니다. |
| [강남 치과 지도](http://localhost:3000/map?industry=services-health-dental&region=seoul-gangnam) | [지역 질문](https://www.genrank.com/ko-kr/q/services-health-dental--seoul-gangnam)에서 추출한 장소를 2~3곳 골라 추천 이유와 위치를 비교합니다. **전국 지도**에서 다른 지역을 탐색할 수 있습니다. |
| 결과 공유 | 브랜드 또는 지역 화면에서 공유 버튼을 누르고 링크를 복사하거나 1200×630 PNG를 저장합니다. |

## 최신 원문 대조

- 교정실을 열면 현재 질문과 발행 기록에 있는 질문을 한 번씩 확인합니다. [브라우저](src/components/review/useReviewSources.ts)는 질문 식별자만 [서버의 조회 경로](src/app/api/review/latest/route.ts)로 보냅니다. 서버가 `GET /api/v2/questions/{slug}/results?language=ko`를 요청합니다. API 키와 원고, 발행물 이름은 요청 주소에 포함하지 않습니다. 탭을 다시 열 때 30분 이상 지난 조회를 갱신하고 점검 화면에서 직접 다시 조회할 수도 있습니다.
- [응답 검증 코드](src/domain/review-source.ts)에서 지원 질문, 주차, 응답 상태와 여섯 서비스의 중복·누락을 검사하고 공개 필드만 남깁니다. [집계 코드](src/domain/review.ts)에서 저장본과 같은 기준으로 다시 계산합니다. **이 숫자를 어떻게 셌나요?**에서 서비스별 순서와 원문을 열 수 있습니다.
- 대조 창은 선택한 주차를 유지한 채 좌우의 건수와 서비스별 순서, 원문·인용 링크 변경을 보여 줍니다. 순서 정보가 불완전하면 새 교정문을 제공하지 않습니다. 측정 방식이나 모델이 달라지면 두 수치를 비교할 때 주의하라는 안내가 나옵니다.
- 서버는 각 질문의 검증된 결과만 메모리에 30분간 보관합니다. 조회 시각과 캐시 사용 여부를 표시합니다. 동시 요청은 하나로 합치며 자동 재시도는 하지 않습니다. 서버의 외부 요청은 8초, 브라우저의 대기는 11초로 제한합니다.
- 약 1.8초부터 지연 안내를 표시합니다. [빈 결과 예시](docs/demo/phone-empty.png)는 테스트용 빈 응답으로 확인한 화면입니다. 네트워크 오류, 잘못된 응답, 시간 초과 등 다시 확인할 수 있는 경우 **다시 시도**를 제공합니다. 서버 키가 없거나 한도가 소진되면 실시간 대조가 불가능함을 표시합니다. 같은 브랜드의 저장본이 두 주 이상 있으면 두 주를 비교할 수 있습니다. 기존 원고와 보관함은 바뀌지 않습니다.
- 주차를 고정하지 않은 교정실은 저장본을 먼저 보여 주고 검증을 마친 API 응답으로 판정, 두 답변 실험, 수정안과 복사문을 함께 갱신합니다. 편집 중이거나 주차를 지정한 경우는 **최신 응답으로 교정**을 선택할 때까지 유지합니다. 저장본과 다른 결과는 고정 링크나 기존 보관함으로 재현할 수 없어 **발행 기록하기**로 근거를 보존합니다. 새 주차의 고정 주소는 아래의 수집과 빌드 후 사용할 수 있습니다.

## 데이터의 범위와 해석

- 교정실의 [주간 원문](data/review-weeks.json)은 2026-12-20과 2026-12-27 측정 주의 일반 질문 3개, 총 36건입니다. [검토 로직](src/domain/review.ts)은 같은 질문과 주차의 서비스별 원문만 사용합니다. `role=answer`인 엔티티 ID로 언급을 세고 `rank=1`을 첫 등장으로 봅니다. 중복·원문 누락·순서 불명은 판정을 보류합니다. 등장은 브랜드 품질이나 추천 강도를 뜻하지 않습니다.
- 두 응답을 짝짓는 분석은 여섯 건에서 가능한 15쌍을 모두 나열합니다. 토스가 두 곳 모두에서 먼저 등장한 경우는 1쌍, 한 곳에서만 먼저 등장한 경우는 8쌍입니다. 다음 응답의 확률을 추정하지 않습니다.
- 브랜드 분석과 지도가 사용하는 `data/live-snapshot.json`은 **2026-12-20 측정 주**의 API 응답 일부입니다. 브랜드 개요 10개, 분야별 집계 4개, 일반 질문 상세 4개, 지역별 치과 상세 6개가 들어 있습니다. 75개 지역은 탐색 가능한 지역 수입니다. 지역과 업종에 따라 상세 응답 제공 여부가 다릅니다.
- 키가 있으면 저장된 자료에 없는 브랜드와 지역 질문을 서버에서 추가 조회합니다. 저장된 예시는 먼저 읽고, 추가 조회 결과는 메모리와 쓰기 가능한 로컬 디스크에 최대 6일간 보관합니다. 서버리스 인스턴스 간에는 이 캐시와 호출량 기록을 공유하지 않습니다.
- 추천률은 측정 대상 질문에서 브랜드가 언급된 비율입니다. 단일 답변에서의 순위와 4주 집계의 범위가 다릅니다. 원문이 없는 경우에는 4주 집계 요약을 구분해 표시합니다.
- 의견 일치도, 등급, 출처 차이, 지역 종합 순위와 요약은 CiteRay가 계산합니다. 인용 관계만으로 모델의 내부 판단 원인을 확정할 수 없습니다. 장소의 위치와 영업 정보는 방문 전에 해당 업체에서 확인하세요.

## GenRank API 사용 경로

기본 주소는 `https://www.genrank.com/api/v2`입니다. 서버가 `language=ko`로 요청합니다.

| GET 경로 | 사용하는 곳 |
| --- | --- |
| `/models`, `/runs` | AI 서비스 목록, 측정 주, 질문 수 |
| `/categories`, `/sources`, `/regions` | 분야 탐색, 인용 도메인, 지역별 제공 업종 |
| `/entities/search`, `/entities/{slug}/overview` | 브랜드 검색, 추천률, 주간 추이, 관련 질문과 사이트 점검 |
| `/categories/{key}/rankings`, `/categories/{key}/matrix`, `/categories/{key}/citations` | 분야별 순위, AI별 언급 횟수, 인용 출처 비교 |
| `/categories/{key}/questions`, `/questions/{slug}/results` | 답변 원문, 인용 URL, 지역 질문의 추천 장소와 순위 |

수집 코드는 [스냅샷 수집기](scripts/collect-seed-snapshot.mjs), 앱 조회는 [서버 API 클라이언트](src/infrastructure/genrank/client.ts)와 [데이터 처리 코드](src/infrastructure/genrank/repository.ts)에서 확인할 수 있습니다.

## 선택 설정과 배포

필요한 항목만 [.env.example](.env.example)을 참고해 `.env.local` 또는 호스팅 서비스의 환경변수에 설정합니다. 실제 키와 로컬 캐시는 커밋하지 않습니다.

| 변수 | 용도 |
| --- | --- |
| `GENRANK_API_KEY` | [GenRank API 키](https://www.genrank.com/api-key). 서버에서 최신 원문 대조, 추가 조회와 수집에 사용합니다. 키가 없으면 교정실에서 저장된 주차끼리 대조할 수 있습니다. |
| `GENRANK_DAILY_SOFT_CAP` | 서버에서 일일 추가 호출을 제한합니다. 응답 헤더에 실제 한도가 있으면 그 한도도 반영합니다. |
| `NEXT_PUBLIC_SITE_URL` | 공개 사이트의 주소입니다. 배포 시 HTTPS 주소를 지정합니다. |
| `NEXT_PUBLIC_NCP_MAPS_CLIENT_ID` | 네이버 지도 웹용 공개 식별자입니다. 실제 사이트 주소를 허용 도메인에 등록합니다. 기본 지도는 Leaflet과 OpenStreetMap으로도 열립니다. |
| `NCP_MAPS_CLIENT_ID`, `NCP_MAPS_CLIENT_SECRET` | 서버에서 주소를 좌표로 변환할 때 사용합니다. |
| `NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET`, `KAKAO_REST_API_KEY` | 좌표가 없는 일부 장소의 위치를 보완하는 선택 설정입니다. |

**검증 및 실행**

```sh
npm run typecheck
npm run lint
npm test
npm run build
npm start
```

Node.js 서버에서 실행합니다. 배포 후 `/api/health`에서 데이터 기준일과 조회 모드를 확인합니다. 교정실은 `/`, `/review/[slug]`입니다. 브랜드·분야별 검토 기록은 `/brand/[slug]`, `/category/[slug]`에서 열립니다. 보조 화면은 `/explore`, `/xray`, `/map`이며 검색 및 결과 API는 `/api/search`, `/api/xray`, `/api/map`입니다. 공유 그림은 `/api/og/review`, `/api/og/brand`, `/api/og/region`에서 생성합니다.

**교정실 갱신** · 서버 키가 있는 환경에서 `npm run sync:reviews`를 실행합니다. 최신 완료 주차와 대상 질문 3개의 결과만 요청합니다. 재시도를 제외하면 최대 4회입니다. 검증한 주차를 파일에 추가하고 기존 주차는 유지합니다. 원문을 모으지 못하면 기존 파일을 보존합니다. 답변은 있으나 첫 등장 정보가 빠지면 그 한계를 화면에 표시합니다. 저장본은 다시 빌드해야 반영됩니다.

**기존 분석과 지도 갱신** · 서버 키가 설정된 작업 폴더에서 `npm run sync:snapshot`을 실행합니다. 이 명령은 API 호출 한도를 사용합니다. 갱신 후 측정 주와 주요 응답을 검토하고 위 검증을 다시 실행한 다음 배포합니다. 저장소에 들어 있는 예시는 배포만으로 갱신되지 않습니다.

## 출처와 도구

- [GenRank.com](https://www.genrank.com/ko-kr) API v2 및 [데이터 이용 조건](https://www.genrank.com/terms?hl=ko). 인용된 답변은 각 AI 서비스가 작성했습니다.
- [대한민국 행정구역 지도](https://github.com/southkorea/southkorea-maps), [NAVER Cloud Maps](https://www.ncloud.com/product/applicationService/maps), [OpenStreetMap 기여자](https://www.openstreetmap.org/copyright), Leaflet, D3 Geo, TopoJSON
- React Flow, Apache ECharts, Lucide React, Tailwind CSS, Pretendard, Noto Serif KR, JetBrains Mono, Plus Jakarta Sans
- 공유 카드의 한글 글꼴은 [나눔고딕 Bold](https://github.com/google/fonts/tree/main/ofl/nanumgothic)입니다. 서버에서 [글꼴과 이용 조건](src/app/api/og/fonts/OFL.txt)을 함께 배포하며, 카드를 만들 때 외부 글꼴 서버에 접속하지 않습니다.
- 로고와 기능 아이콘의 Blender 제작 스크립트는 [blender](blender)에 있습니다. OpenAI Codex를 코드 수정, 문서 작성, 검증에 사용했습니다.

프로젝트 코드의 기존 라이선스 표기는 MIT입니다. 데이터와 외부 자료에는 각 제공자의 조건이 적용됩니다.
