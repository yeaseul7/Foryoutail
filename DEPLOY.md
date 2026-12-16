# Cloudflare 배포

## 입양 공고 추천템

- Supabase에 `supabase/migrations/20261214020000_adoption_products.sql`을 적용합니다.
- 쿠팡 승인 전에는 키 두 개를 모두 비워 두고 토스 추천템부터 운영할 수 있습니다. 이때 쿠팡 동기화는 정상 종료합니다.
- 승인 후 쿠팡 파트너스의 `COUPANG_ACCESS_KEY`, `COUPANG_SECRET_KEY`를 GitHub Actions Secrets에 등록합니다. 동기화는 기존 `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`를 사용합니다. 채널 추적 ID가 있으면 Actions Variables에 `COUPANG_SUB_ID`를 등록합니다.
- 기본 브랜치에서 `Sync Coupang pet best` 워크플로가 6시간마다 실행됩니다. 첫 목록은 Actions에서 해당 워크플로를 수동 실행해 채울 수 있습니다. 동기화 실패 시 직전 목록을 보존하며, 추천템 페이지는 조회 시점 기준 24시간 이내에 갱신된 목록을 표시합니다.
- 토스 상품은 기존 관리자 계정(`public.users.fulladmin`)으로 마이페이지 → 계정 설정 → 추천템 관리에서 등록·삭제합니다. 상품명, 토스쇼핑 상품 URL 또는 쉐어링크, 대상 동물을 입력합니다. 공개 페이지 `/adoption-products`에서 상품을 확인합니다. 입양 공고의 추천템 링크로 이동하면 해당 축종과 공통 토스 상품을 표시합니다.

## 배포 방식

이 프로젝트는 Cloudflare Pages의 `next-on-pages`가 아니라 `@opennextjs/cloudflare` 기반 Cloudflare Workers 배포를 사용합니다.

로컬 배포:

```bash
npm install
npm run deploy
```

## 필수 파일

- `wrangler.jsonc`
- `open-next.config.ts`
- `public/_headers`

## GitHub Actions 자동 배포

워크플로 파일:

- `.github/workflows/deploy-cloudflare.yml`

트리거:

- `main` 브랜치 push
- GitHub Actions 수동 실행 (`workflow_dispatch`)

실행 순서:

```bash
npm ci
npx wrangler secret bulk .cloudflare-secrets.json
npm run lint
npm run deploy
```

## GitHub Secrets

GitHub 저장소 `Settings -> Secrets and variables -> Actions`에 아래 시크릿을 추가해야 합니다.

### Cloudflare 인증

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`

### 앱 빌드/런타임 환경변수

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `NEXT_PUBLIC_ANIMALS_OPENAPI`

설명:

- GitHub Actions의 `env`는 빌드 프로세스에서는 읽히지만 Worker 런타임 변수로 자동 저장되지 않습니다.
- 따라서 워크플로에서 `wrangler secret bulk`로 Cloudflare Worker secrets에 먼저 동기화한 뒤 배포합니다.
- 배포 명령에는 `--keep-vars`를 붙여 Cloudflare 대시보드에 이미 저장된 변수들이 삭제되지 않게 했습니다.

## Cloudflare 쪽 설정

Cloudflare Pages의 기존 `Build command`에 아래가 남아 있으면 제거해야 합니다.

```bash
npx @cloudflare/next-on-pages@1
```

이 프로젝트는 Pages 빌드가 아니라 Workers 배포 흐름을 사용합니다.

## 배포 전 확인

로컬에서 아래가 통과해야 합니다.

```bash
npm run build
npx opennextjs-cloudflare build
npx wrangler deploy --dry-run
```

현재 기준 dry-run 결과:

```txt
Total Upload: 6712.74 KiB / gzip: 1439.97 KiB
```

Cloudflare Free 플랜의 Worker 크기 제한은 gzip 기준 `3 MiB`입니다.

공식 문서:

- [OpenNext Cloudflare Get Started](https://opennext.js.org/cloudflare/get-started)
- [OpenNext Troubleshooting](https://opennext.js.org/cloudflare/troubleshooting)
- [Cloudflare Workers GitHub Actions](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/)
- [Cloudflare Workers Limits](https://developers.cloudflare.com/workers/platform/limits/)
