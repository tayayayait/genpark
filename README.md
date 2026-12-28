# CiteRay · AI 인용 문장 교정실

뉴스레터 편집자가 발행 직전 “AI 여섯 곳 모두 토스를 **먼저** 언급했다”는 문장을 점검하는 도구입니다. 2026년 12월 27일 측정 주에 토스는 실제 답변 여섯 건에 모두 등장했지만, 맨 먼저 나온 경우는 두 건입니다. 원고에서 밑줄을 눌러 반례를 읽고, 확인한 수치로 문장을 고쳐 질문과 출처까지 복사합니다.

**데이터 출처 [GenRank.com](https://www.genrank.com/ko-kr) API v2** · Next.js 15 App Router · React 19 · TypeScript

[교정실 열기](https://citeray.vercel.app/) · [토스 주간 검토](https://citeray.vercel.app/review/personal-finance-apps-ko?week=2026-12-27&brand=토스&claim=first) · [카카오뱅크 재검토](https://citeray.vercel.app/review/financial-banks-best-general-3?week=2026-12-27&brand=카카오뱅크&claim=first#weekly)

![토스가 두 번째로 나온 Claude의 응답과 교정 제안](docs/demo/wide-counter.png)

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
| `GENRANK_API_KEY` | [GenRank API 키](https://www.genrank.com/api-key). 내장 자료 외 추가 조회와 수집에 사용합니다. |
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
