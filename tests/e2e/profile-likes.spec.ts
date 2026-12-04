import { expect, test, type Page } from '@playwright/test';

const uid = '00000000-0000-4000-8000-000000000001';
const user = {
  id: uid, aud: 'authenticated', role: 'authenticated', email: 'fixture@example.invalid',
  app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: { displayName: '테스트 계정' },
  created_at: '2026-01-01T00:00:00Z',
};

async function signInFixture(page: Page) {
  const response = await page.request.get('/api/public-config');
  const { supabaseUrl } = await response.json() as { supabaseUrl: string };
  const origin = new URL(supabaseUrl).origin;
  const storageKey = `sb-${new URL(origin).hostname.split('.')[0]}-auth-token`;
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const session = {
    access_token: [encode({ alg: 'HS256', typ: 'JWT' }), encode({ sub: uid, exp, role: 'authenticated' }), 'fixture'].join('.'),
    refresh_token: 'fixture', token_type: 'bearer', expires_in: 3600, expires_at: exp, user,
  };
  await page.addInitScript(({ storageKey, session }) => {
    localStorage.setItem(storageKey, JSON.stringify(session));
  }, { storageKey, session });
  let sessionUser = user;
  let nickname = '공개 프로필';
  await page.route(`${origin}/auth/v1/**`, (route) => {
    if (route.request().method() === 'PUT') {
      sessionUser = { ...user, user_metadata: route.request().postDataJSON().data };
    }
    return route.fulfill({ json: sessionUser });
  });
  await page.route(`${origin}/rest/v1/**`, (route) => route.fulfill({ json: [] }));
  const requests = { reads: 0, writes: 0 };
  await page.route('**/api/supabase/users/sync*', async (route) => {
    if (route.request().method() === 'GET') requests.reads++;
    else {
      requests.writes++;
      if (requests.writes > 1) nickname = route.request().postDataJSON().nickname;
    }
    await route.fulfill({ json: { ok: true, hasCompletedProfile: true, user: {
      id: uid, nickname, profile_img: '/static/images/matchichi-logo.png',
    } } });
  });
  return requests;
}

test('마이페이지에서 헤더와 본문이 프로필을 한 번만 조회하고 초기 동기화도 한 번만 실행한다', async ({ page }) => {
  const requests = await signInFixture(page);
  await page.goto('/mypage?lang=ko');
  await expect(page.getByRole('heading', { name: '공개 프로필' })).toBeVisible();
  await expect(page.getByRole('link', { name: '프로필', exact: true }).getByRole('img', { name: '공개 프로필' })).toBeVisible();
  await expect(page.getByText('작성한 게시글이 없습니다.')).toBeVisible();
  expect(requests).toEqual({ reads: 1, writes: 1 });

  await page.getByRole('button', { name: '닉네임 수정' }).click();
  await page.getByRole('textbox', { name: '닉네임' }).fill('수정한 프로필');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('heading', { name: '수정한 프로필' })).toBeVisible();
  await expect(page.getByRole('link', { name: '프로필', exact: true }).getByRole('img', { name: '수정한 프로필' })).toBeVisible();
  expect(requests).toEqual({ reads: 2, writes: 2 });
});

test('좋아요 5개를 한 번에 조회하고 읽기 재시도·쓰기 실패 후에도 개수를 보존한다', async ({ page }) => {
  await signInFixture(page);
  const ids = Array.from({ length: 5 }, (_, i) => `00000000-0000-4000-8000-00000000000${i + 2}`);
  const reads: URL[] = [];
  const writes: string[] = [];
  await page.route('**/api/community/posts?**', async (route) => {
    await route.fulfill({ json: { nextCursor: null, posts: ids.map((id) => ({
      id, slug: id, title: id, topic: null, excerpt: '', imageUrl: null, authorName: '테스트',
      likesCount: 2, shareCount: 0, commentCount: 0, createdAt: '2026-01-01T00:00:00Z',
    })) } });
  });
  await page.route(/\/rest\/v1\/post_likes(?:\?|$)/, async (route) => {
    const method = route.request().method();
    if (method === 'GET') {
      const url = new URL(route.request().url());
      if (!url.searchParams.get('post_id')?.includes(ids[0])) return route.fulfill({ json: [] });
      reads.push(url);
      return route.fulfill(reads.length === 1 ? { status: 403, json: {} } : { json: [{ post_id: ids[0] }] });
    }
    writes.push(method);
    return route.fulfill(writes.length === 1 ? { status: 403, json: {} } : { status: 204 });
  });

  await page.goto('/community?lang=ko');
  await expect(page.getByRole('button', { name: /테스트 계정님/ })).toBeVisible();
  await page.getByPlaceholder('이름 검색').fill('일괄 조회');
  const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: ids[0] }) });
  const retry = page.getByRole('button', { name: '좋아요 다시 불러오기' });
  await expect(retry).toHaveCount(5);
  expect(reads).toHaveLength(1);
  expect(reads[0].searchParams.get('user_id')).toBe(`eq.${uid}`);
  expect(reads[0].searchParams.get('post_id')).toBe(`in.(${ids.join(',')})`);
  await card.getByRole('button', { name: '좋아요 다시 불러오기' }).click();
  const like = card.getByRole('button', { name: /좋아요 \d+개/ });
  await expect(like).toHaveAttribute('aria-pressed', 'true');
  expect(reads).toHaveLength(2);
  expect(writes).toEqual([]);
  await like.click();
  await expect(card.getByRole('status')).toContainText('좋아요를 저장하지 못했어요.');
  await expect(like).toHaveAccessibleName('좋아요 2개');
  await expect(like).toHaveAttribute('aria-pressed', 'true');
  await like.click();
  await expect(like).toHaveAccessibleName('좋아요 1개');
  await expect(like).toHaveAttribute('aria-pressed', 'false');
  await like.click();
  await expect(like).toHaveAccessibleName('좋아요 2개');
  await expect(like).toHaveAttribute('aria-pressed', 'true');
  await expect(like).toBeEnabled();
  expect(writes).toEqual(['DELETE', 'DELETE', 'POST']);
});

test('프로필을 읽는 중 로그아웃하면 이전 계정의 요청을 취소한다', async ({ page }) => {
  await signInFixture(page);
  let release!: () => void;
  const delayed = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/api/supabase/users/sync?**', async (route) => {
    await delayed;
    await route.fulfill({ json: { hasCompletedProfile: true, user: { id: uid, nickname: '이전 계정' } } });
  });

  try {
    const lookup = page.waitForRequest((request) => request.url().includes('/api/supabase/users/sync?id='));
    await page.goto('/mypage?lang=ko');
    await lookup;
    const cancelled = page.waitForEvent('requestfailed', (request) => request.url().includes('/api/supabase/users/sync?id='));
    await page.getByRole('button', { name: '계정 설정' }).click();
    await page.getByRole('button', { name: '로그아웃' }).click();
    await expect(page.getByRole('button', { name: '로그인', exact: true })).toBeVisible();
    release();
    await cancelled;
    await expect(page.getByRole('link', { name: '프로필', exact: true })).toHaveCount(0);
    await expect(page.getByText('이전 계정')).toHaveCount(0);
  } finally {
    release();
  }
});

test('찜한 동물 썸네일 조회 실패 후 다시 열면 필요한 필드만 받고 찜한 순서로 표시한다', async ({ page }) => {
  await signInFixture(page);
  await page.route('**/rest/v1/animal_likes?**', (route) => route.fulfill({ json: [{ animal_id: 'b' }, { animal_id: 'a' }] }));
  const fields: string[] = [];
  await page.route('**/rest/v1/animals?**', (route) => {
    fields.push(new URL(route.request().url()).searchParams.get('select') ?? '');
    if (fields.length === 1) return route.fulfill({ status: 400, json: { message: 'fixture failure' } });
    return route.fulfill({ json: ['a', 'b'].map((id) => ({ id, desertion_no: id, care_nm: id, popfiles: [] })) });
  });
  await page.goto('/mypage?lang=ko');
  await page.getByRole('button', { name: '찜한 동물' }).click();
  await expect(page.getByRole('alert').filter({ hasText: '찜한 동물을 불러오지 못했습니다.' })).toBeVisible();
  await page.getByRole('button', { name: '다시 불러오기' }).click();
  const links = page.getByRole('list', { name: '찜한 구조 동물 목록' }).getByRole('link');
  await expect(links).toHaveCount(2);
  await expect(links.nth(0)).toHaveAttribute('href', '/b');
  await expect(links.nth(1)).toHaveAttribute('href', '/a');
  expect(fields).toEqual(Array(2).fill('id,desertion_no,care_nm,org_nm,popfiles'));
});

test('이미지 검색 한 번에 남은 횟수를 한 번 확인하고 한 번 차감한다', async ({ page }) => {
  await signInFixture(page);
  let lookups = 0;
  const remaining: number[] = [];
  await page.route('**/rest/v1/ai_search_usage?**', (route) => {
    if (route.request().method() === 'POST') {
      remaining.push(route.request().postDataJSON().today_ai);
      return route.fulfill({ status: 201, body: '' });
    }
    lookups++;
    return route.fulfill({ json: [{ last_ai: new Date().toISOString(), today_ai: 7 }] });
  });
  let imageRequests = 0;
  await page.route('**/api/search/animals', (route) => {
    imageRequests++;
    return route.fulfill({ json: { matches: [] } });
  });
  await page.goto('/?lang=ko');
  await expect(page.getByRole('link', { name: '프로필', exact: true })).toBeVisible();
  await expect.poll(() => lookups).toBeGreaterThan(0);
  await page.getByRole('button', { name: '이미지로 검색', exact: true }).click();
  await page.getByLabel('반려동물 사진 선택').setInputFiles({
    name: 'pet.png', mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j5WQAAAAASUVORK5CYII=', 'base64'),
  });
  const before = lookups;
  await page.getByRole('button', { name: 'AI로 검색' }).click();
  await expect(page.getByRole('button', { name: '결과 초기화' })).toBeVisible();
  expect(lookups - before).toBe(1);
  expect(remaining).toEqual([6]);
  expect(imageRequests).toBe(1);
});
