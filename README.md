# 꼬순내

전국 유기동물 입양 공고를 탐색하고 사진 기반 AI 검색을 이용할 수 있는 입양 정보 서비스입니다.

서비스 URL: [https://matchichi.com](https://matchichi.com)

## 주요 기능

- 유기동물 공고 조회, 지역·축종·상태별 필터링, 상세 정보 확인
- 사진 기반 유사 동물 AI 검색
- 동물 찜과 인기 동물 집계
- 이메일 매직 링크와 Google·GitHub·Kakao OAuth 로그인
- 동적 메타데이터, sitemap, robots.txt 제공

## 기술 스택

| 영역 | 기술 |
| --- | --- |
| 프런트엔드 | Next.js 16 App Router, React 19, TypeScript |
| 스타일 | Tailwind CSS 4, Sass |
| 인증·데이터베이스 | Supabase Auth, Supabase PostgreSQL |
| 지역 데이터 | 국가동물보호정보 시도 코드 |
| 이미지·AI | Supabase Storage, Cloud Run 백엔드, 이미지 유사도 검색 API |
| 배포 | Cloudflare Workers, OpenNext, Wrangler |
| 품질·SEO | ESLint, next-sitemap, Next.js Metadata API |

## 화면 구성

| 경로 | 설명 |
| --- | --- |
| `/` | 사진 기반 유사 동물 AI 검색 |
| `/shelter` | 유기동물 입양 공고 목록 |
| `/shelter/[id]` | 유기동물 상세 정보 |
| `/register` | 로그인 후 프로필 및 가입 정보 설정 |
| `/about`, `/terms`, `/privacy` | 서비스 소개, 이용약관, 개인정보처리방침 |

## 프로젝트 구조

```text
app/                         Next.js App Router 페이지와 Route Handler
├── api/                     유기동물, 보호소 기본 정보, 위치 API
└── shelter/                 유기동물 공고 목록·상세
hooks/                       인증 사용자 기반 클라이언트 훅
lib/
├── client/                  브라우저 데이터 접근 및 이미지 업로드
├── domain/                  유기동물 도메인 로직
├── server/                  Supabase service role 서버 클라이언트
└── supabase/                Supabase 인증 및 브라우저 클라이언트
packages/
├── components/              화면 단위 React 컴포넌트
├── type/                    공용 타입
└── utils/                   메타데이터, 지도, 날짜 등 공용 유틸리티
public/                      이미지, 폰트, sitemap, robots.txt
static/                      지역 코드 등 정적 데이터
```

## 로컬 개발

### 요구 사항

- Node.js 22 권장
- npm
- Supabase 프로젝트
- AI 검색과 이미지 업로드를 사용할 경우 별도 백엔드 서버

### 설치 및 실행

```bash
npm install
npm run dev
```

개발 서버는 [http://localhost:3001](http://localhost:3001)에서 실행됩니다.

AI 검색과 이미지 업로드는 개발 환경에서 아래 백엔드를 호출합니다.

```text
http://localhost:8080/api/search/animals
http://localhost:8080/api/images/upload
```

백엔드를 실행하지 않아도 일반 페이지 개발은 가능하지만 AI 검색은 동작하지 않습니다.

## 환경 변수

루트의 `.env.local`에 값을 설정합니다. 검색용 대표 주소와 사이트맵은 모든 환경에서 `https://matchichi.com`을 사용합니다.

```dotenv

NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

NEXT_PUBLIC_ANIMALS_OPENAPI=

# 선택: 번들 분석
ANALYZE=false
```

| 변수 | 용도 | 비고 |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase 프로젝트 URL | 필수 |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | 브라우저용 Supabase publishable key | 필수, secret key 사용 금지 |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | publishable key가 없을 때 사용하는 기존 anon key | 선택 |
| `SUPABASE_SERVICE_ROLE_KEY` | 서버 Route Handler의 관리자 DB 접근 | 필수, 브라우저 노출 금지 |
| `NEXT_PUBLIC_ANIMALS_OPENAPI` | 국가동물보호정보 API의 시도 코드 조회 | 필수 |
| `ANALYZE` | `true`일 때 Next.js 번들 분석 활성화 | 선택 |

Supabase Auth를 사용하려면 프로젝트 대시보드에서 이메일 OTP와 필요한 OAuth 공급자(Google, GitHub, Kakao)를 별도로 활성화하고 redirect URL을 등록해야 합니다.

## Supabase 데이터

애플리케이션은 다음 테이블을 사용합니다.

| 테이블 | 용도 |
| --- | --- |
| `users` | 사용자 프로필 |
| `animals` | 유기동물 공고 |
| `shelters` | 동물보호소 정보 |
| `animal_likes` | 사용자별 동물 찜 |
| `ai_search_usage` | 사용자별 AI 검색 잔여 횟수 |

브라우저에서 직접 접근하는 테이블은 Supabase RLS 정책이 필요합니다. `SUPABASE_SERVICE_ROLE_KEY`는 `lib/server`와 서버 Route Handler에서만 사용해야 합니다.

## 주요 API

| 메서드·경로 | 설명 |
| --- | --- |
| `GET /api/shelter-data` | 유기동물 공고 조회·필터링 |
| `GET /api/shelter-info` | 입양 공고 상세용 보호소 기본 정보 |
| `GET`, `POST /api/supabase/users/sync` | Supabase Auth 사용자와 공개 프로필 동기화 |

## npm 스크립트

| 명령어 | 설명 |
| --- | --- |
| `npm run dev` | 포트 3001에서 개발 서버 실행 |
| `npm run build` | Next.js 프로덕션 빌드 후 sitemap 생성 |
| `npm run start` | 프로덕션 Next.js 서버 실행 |
| `npm run lint` | ESLint 검사 |
| `npm run preview` | OpenNext 빌드 후 로컬 Worker 미리보기 |
| `npm run deploy` | OpenNext 빌드 후 Cloudflare Workers 배포 |
| `npm run upload` | 배포하지 않고 Worker 버전 업로드 |
| `npm run cf-typegen` | Cloudflare 환경 타입 생성 |

## 디자인 시스템

색상·반경·그림자·타이포그래피의 원본은 [app/globals.css](app/globals.css)의 Tailwind v4 테마입니다. 컴포넌트는 역할 이름을 사용하고 새 팔레트 값은 이 파일에 추가합니다.

| 역할 | 토큰과 값 |
| --- | --- |
| 브랜드 | `primary1` #F8D66D · `primary2` #EEC454 · `primary-soft` #FFF5D6 |
| 배너·표면 | `banner` #FFF8E5 · `background`·`surface` #FFFFFF · `surface-muted` #FAF9F5 |
| 글자 | `text1` #3D3830 · `text2` #79746B |
| 경계·상태 | `border` #EAE6DC · `success` #64856B · `alert` #C94D4D |
| 작은 글자 | `primary-ink`는 웜 브라운, `success-ink`와 `alert-ink`는 상태색을 어둡게 한 글자색 |
| 반경 | sm 6px · md 10px · lg 16px · xl 24px · full 9999px |

`PageTemplate`은 기본적으로 `site-container`를 적용합니다. 전체 폭 배너가 필요한 페이지는 `fullWidth`를 지정하고 섹션 내부에 컨테이너를 둡니다. 최대 너비는 패딩을 포함해 1440px입니다.

데스크톱과 모바일 헤더의 주 메뉴는 입양하기입니다. 건의함(`/feedback`)은 공통 푸터의 서비스 영역에서 엽니다.

| 규격 | 모바일 | 태블릿 ≥768px | 데스크톱 ≥1024px |
| --- | ---: | ---: | ---: |
| 좌우 패딩 / 헤더 높이 | 16 / 56px | 24 / 64px | 32 / 72px |
| 공고 열 수 / 간격 | 2 / 12px | 3 / 20px | 4 / 24px |
| 섹션 간격 | 24px | 32px | 40px |

- Pretendard Variable의 `type-display`, `type-h1`~`type-h3`, `type-card-title`을 사용합니다. 본문은 14~15px, 보조 정보는 13~14px, 캡션은 12px입니다.
- `RoundButton`은 primary·secondary·outline·ghost·icon과 sm·md·lg(32·40·48px)를 지원합니다. 아이콘만 있는 버튼에는 `aria-label`을 지정합니다. 개나리색 버튼과 골드 옐로우 호버에서 글자와 아이콘은 모두 웜 브라운을 사용합니다. 명암비는 각각 8.21:1, 7.01:1입니다.
- `ui-tab`, `ui-pill`, `ui-segmented`, `filter-chip`은 페이지 전환, 카테고리, 검색 모드, 적용 조건에 사용합니다. `ui-input`과 `search-field`는 입력 필드·검색 폼의 공통 스타일입니다.
- 홈 배너는 한국 시간 기준 현재 연도를 표시하고 최신 입양 공고를 3개씩 조회해 미리보기 카드 3장을 함께 보여줍니다. 7초마다 오른쪽 카드가 중앙으로 이동해 커지며, 모바일에서는 좌우로 밀어 한 장씩 넘길 수 있습니다.
- `AbandonedCard`와 스켈레톤은 `animal-grid`에서 같은 4:3 영역을 사용합니다. 사진 오류에는 축종별 대체 이미지, 상태 누락에는 ‘상태 미확인’을 표시합니다.
- `ModalDialog`는 네이티브 dialog를 열어 포커스를 가두고 닫힐 때 복원합니다. 패널은 모바일 하단, 큰 화면 중앙에 배치합니다. 그림자는 드롭다운·모달에 사용하며 모션 줄이기 설정을 따릅니다.

## 검증

```bash
npm run lint
npm run build
```

Cloudflare 배포 산출물까지 확인하려면 다음 명령을 실행합니다.

```bash
npx opennextjs-cloudflare build
npx wrangler deploy --dry-run
```

## 배포

이 프로젝트는 `@opennextjs/cloudflare`를 통해 Cloudflare Workers에 배포됩니다.

```bash
npm run deploy
```

`main` 브랜치에 push하면 `.github/workflows/deploy-cloudflare.yml`이 다음 순서로 자동 배포합니다.

1. Node.js 22 설정 및 `npm ci`
2. GitHub Secrets를 Cloudflare Worker secrets로 동기화
3. ESLint 실행
4. OpenNext 빌드 및 Cloudflare Workers 배포

배포에 필요한 GitHub Secrets와 Cloudflare 설정은 [DEPLOY.md](./DEPLOY.md)를 참고합니다.
