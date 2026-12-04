import { expect, test } from '@playwright/test';
import type { CommunityFeedPost } from '../../lib/server/community-posts';

function post(id: string): CommunityFeedPost {
  return {
    id, slug: id, title: id, topic: null, excerpt: '', imageUrl: null,
    authorName: null, authorImageUrl: null, likesCount: 0, commentCount: 0,
    shareCount: 0, createdAt: '2026-01-01T00:00:00Z',
  };
}

test('커뮤니티 검색을 바꾸면 이전 요청을 취소하고 최신 결과만 표시한다', async ({ page }) => {
  let release!: () => void;
  const slow = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/api/community/posts?**', async (route) => {
    const query = new URL(route.request().url()).searchParams.get('search');
    if (query === '이전') await slow;
    await route.fulfill({ json: { posts: [post(query || '초기')], nextCursor: null } });
  });

  try {
    await page.goto('/community?lang=ko');
    const search = page.getByPlaceholder('이름 검색');
    const isOldQuery = (request: { url(): string }) => new URL(request.url()).searchParams.get('search') === '이전';
    const firstRequest = page.waitForRequest(isOldQuery);
    await search.fill('이전');
    await firstRequest;
    const cancelled = page.waitForEvent('requestfailed', isOldQuery);
    await search.fill('최신');
    await expect(page.getByRole('heading', { name: '최신', exact: true })).toBeVisible();
    release();
    await cancelled;
    await expect(page.getByRole('heading', { name: '이전', exact: true })).toHaveCount(0);
  } finally {
    release();
  }
});

test('검색과 다음 페이지가 각각 실패하면 같은 커서로 재시도하고 중복 글을 한 번만 표시한다', async ({ page }) => {
  const cursors: (string | null)[] = [];
  await page.route('**/api/community/posts?**', async (route) => {
    const params = new URL(route.request().url()).searchParams;
    if (params.get('search') !== '재시도') return route.continue();
    const cursor = params.get('cursor');
    cursors.push(cursor);
    if (cursors.filter((value) => value === cursor).length === 1) return route.fulfill({ status: 503, json: {} });
    return route.fulfill({ json: cursor
      ? { posts: [post('첫 글'), post('다음 글')], nextCursor: null }
      : { posts: [post('첫 글')], nextCursor: 'next-page' } });
  });
  await page.goto('/community?lang=ko');
  await page.getByPlaceholder('이름 검색').fill('재시도');
  const retry = page.getByRole('button', { name: '다시 불러오기' });
  await retry.click();
  await expect(page.getByRole('heading', { name: '첫 글' })).toBeVisible();
  await retry.scrollIntoViewIfNeeded();
  await retry.click();
  await expect(page.getByRole('heading', { name: '다음 글' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '첫 글' })).toHaveCount(1);
  expect(cursors).toEqual([null, null, 'next-page', 'next-page']);

  const sort = page.getByRole('combobox', { name: '게시글 정렬' });
  const sortedRequest = page.waitForRequest((request) => {
    const url = new URL(request.url());
    return url.pathname === '/api/community/posts' && url.searchParams.get('sort') === 'likes';
  });
  await sort.selectOption('likes');
  const sorted = new URL((await sortedRequest).url()).searchParams;
  expect(sorted.get('search')).toBe('재시도');
  expect(sorted.has('cursor')).toBe(false);
});

test('문의 목록 새로고침은 이전 응답을 무시하고 작성창은 Escape로 닫은 뒤 포커스를 돌려준다', async ({ page }) => {
  let release!: () => void;
  const slow = new Promise<void>((resolve) => { release = resolve; });
  let count = 0;
  await page.route('**/api/feedback', async (route) => {
    const first = ++count === 1;
    if (first) await slow;
    const content = first ? '이전 문의' : '최신 문의';
    await route.fulfill({ json: { items: [{
      id: content, content, category: 'other', status: 'received',
      is_public: true, is_owner: false, created_at: '2026-01-01T00:00:00Z',
    }] } });
  });
  try {
    await page.goto('/feedback?lang=ko');
    await expect.poll(() => count).toBe(1);
    const cancelled = page.waitForEvent('requestfailed', (request) => new URL(request.url()).pathname === '/api/feedback');
    await page.evaluate(() => window.dispatchEvent(new Event('feedback-submitted')));
    await expect(page.getByText('최신 문의', { exact: true })).toBeVisible();
    release();
    await cancelled;
    await expect(page.getByText('이전 문의', { exact: true })).toHaveCount(0);

    const opener = page.getByRole('button', { name: '문의하기' });
    await opener.click();
    const dialog = page.getByRole('dialog', { name: '문의 작성' });
    await expect(dialog).toBeVisible();
    expect(await dialog.evaluate((element) => element.matches(':modal'))).toBe(true);
    await page.keyboard.press('Tab');
    expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
    await opener.click();
    await page.mouse.click(1, 1);
    await expect(dialog).toHaveCount(0);
  } finally {
    release();
  }
});
