import { expect, test } from '@playwright/test';

test('일반 검색 결과의 상태와 대체 사진을 보존하고 화면 너비에 맞게 카드를 배치한다', async ({ page }) => {
  const shelter = 'shelter-' + 'LongName'.repeat(14);
  const items = ['protect', 'adopted', ''].map((state, index) => ({
    id: String(index), desertionNo: String(index), kindNm: 'design', careNm: shelter,
    processState: state, popfile1: '/static/images/missing-fixture.jpg',
  }));
  await page.route('**/api/shelter-data?**', (route) => route.fulfill({
    json: { response: { body: { pageNo: 1, totalCount: 3, items: { item: items } } } },
  }));
  await page.route('**/missing-fixture.jpg', (route) => route.abort());
  await page.goto('/?lang=ko');
  const search = page.getByRole('textbox', { name: '공고 검색어' });
  await search.fill('design');
  await search.press('Enter');
  const grid = page.getByRole('list', { name: '입양 공고 목록' });
  await expect(grid.getByText('보호중', { exact: true })).toBeVisible();
  await expect(grid.getByText('입양 완료')).toBeVisible();
  await expect(grid.getByText('상태 미확인')).toBeVisible();
  await expect(page.getByText('검색 결과 3건')).toBeVisible();
  await expect(grid.getByRole('img', { name: 'design' }).first()).toHaveAttribute('src', /defaultDog.png$/);
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await expect(page.getByRole('list', { name: 'Adoption listings' }).getByText('Status unknown')).toBeVisible();

  for (const [width, columns] of [[390, 2], [768, 3], [1280, 4], [1440, 4], [1920, 4]]) {
    await page.setViewportSize({ width, height: 900 });
    const list = page.getByRole('list', { name: 'Adoption listings' });
    await expect(list.getByRole('article')).toHaveCount(3);
    expect(await list.evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(columns);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    const photo = await list.getByRole('img', { name: 'design' }).first().boundingBox();
    expect(photo!.width / photo!.height).toBeCloseTo(4 / 3, 2);
  }
  await page.getByRole('button', { name: 'Remove design filter' }).click();
  await expect(page.getByRole('textbox', { name: 'Search listings' })).toHaveValue('');
});

test('배너와 기본 버튼에 브랜드 색을 적용하고 호버에서도 글자 대비를 유지한다', async ({ page }) => {
  await page.goto('/?lang=ko');
  const banner = page.locator('section').filter({ has: page.getByRole('heading', { level: 1 }) }).first();
  const login = page.getByRole('button', { name: '로그인', exact: true });

  await expect(banner).toHaveCSS('background-color', 'rgb(255, 248, 229)');
  await expect(login).toHaveCSS('background-color', 'rgb(248, 214, 109)');
  await expect(login).toHaveCSS('color', 'rgb(61, 56, 48)');
  await login.hover();
  await expect(login).toHaveCSS('background-color', 'rgb(238, 196, 84)');
  await expect(login).toHaveCSS('color', 'rgb(61, 56, 48)');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#F8D66D');
});

test('홈 배너가 세 장을 펼쳐 보여주고 오른쪽 카드를 중앙으로 회전시킨다', async ({ page }) => {
  await page.clock.install();
  const requests: string[] = [];
  const nextCursor = '2026-01-01.1234';
  await page.route('**/api/featured-animals?**', route => {
    const cursor = new URL(route.request().url()).searchParams.get('after')!;
    requests.push(cursor);
    const last = cursor === nextCursor;
    const items = Array.from({ length: last ? 1 : 12 }, (_, i) => ({
      desertionNo: String(last ? 999 : 1000 + i), kindNm: '테스트 동물',
    }));
    return route.fulfill({ json: { items, nextCursor: last ? null : nextCursor } });
  });
  await page.goto('/?lang=ko', { waitUntil: 'domcontentloaded' });
  const banner = page.getByRole('region', { name: /년에 가족을 기다리는 아이들/ });
  const link = banner.getByRole('link', { name: '공고 보기' });
  const cards = banner.locator('[data-position]');
  const center = banner.locator('[data-position="center"]');
  const right = banner.locator('[data-position="right"]');
  const left = banner.locator('[data-position="left"]');
  await expect(cards).toHaveCount(3);
  const first = await link.getAttribute('href');
  await banner.getByRole('button', { name: '자동 전환 일시정지' }).click();
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    const [l, c, r] = await Promise.all([left.boundingBox(), center.boundingBox(), right.boundingBox()]);
    expect(l!.x).toBeGreaterThanOrEqual(0);
    expect(l!.x).toBeLessThan(c!.x);
    expect(c!.x).toBeLessThan(r!.x);
    expect(c!.width).toBeGreaterThan(Math.max(l!.width, r!.width));
    expect(r!.x + r!.width).toBeLessThanOrEqual(width);
  }
  await page.clock.fastForward(6000);
  await expect(link).toHaveAttribute('href', first!);
  await banner.getByRole('button', { name: '자동 전환 재생' }).click();
  await page.evaluate(() => window.scrollTo({ top: 1200, behavior: 'instant' }));
  await expect(banner).not.toBeInViewport();
  await page.clock.fastForward(7000);
  await expect(link).toHaveAttribute('href', first!);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect(banner).toBeInViewport();
  const seen = new Set([first]);
  for (let i = 1; i < 25; i++) {
    const before = await center.getByRole('link').getAttribute('href');
    const next = await right.getByRole('link').getAttribute('href');
    await page.clock.fastForward(7000);
    await expect(left.getByRole('link')).toHaveAttribute('href', before!);
    await expect(center.getByRole('link')).toHaveAttribute('href', next!);
    await expect(cards).toHaveCount(3);
    await expect.poll(async () => seen.has(await link.getAttribute('href'))).toBe(false);
    seen.add(await link.getAttribute('href'));
    if (i < 8) expect(requests).toHaveLength(0);
    if (i === 12) await expect(link).toHaveAttribute('href', '/1000');
    if (i === 24) await expect(link).toHaveAttribute('href', '/999');
  }
  expect(requests).toHaveLength(2);
  expect(requests[1]).toBe(nextCursor);
  await page.clock.fastForward(7000);
  await expect(link).toHaveAttribute('href', first!);
});

test.describe('모바일 배너', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test('좌우 스와이프는 한 장씩 넘기고 세로 스크롤과 카드 탭은 그대로 동작한다', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Chromium 터치 입력으로 검증');
    await page.goto('/?lang=ko', { waitUntil: 'domcontentloaded' });
    const banner = page.getByRole('region', { name: /년에 가족을 기다리는 아이들/ });
    await banner.getByRole('button', { name: '자동 전환 일시정지' }).tap();
    const center = banner.locator('[data-position="center"] a');
    const first = await center.getAttribute('href');
    const next = await banner.locator('[data-position="right"] a').getAttribute('href');
    const prev = await banner.locator('[data-position="left"] a').getAttribute('href');
    const client = await page.context().newCDPSession(page);
    async function swipe(dx: number, dy = 0, checkTracking = false) {
      const box = (await center.boundingBox())!;
      const stageBox = (await center.locator('../..').boundingBox())!;
      const x = stageBox.x + stageBox.width / 2;
      const y = stageBox.y + stageBox.height / 2;
      const heldCard = banner.locator(`a[href="${await center.getAttribute('href')}"]`).filter({ has: page.locator('figure') });
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      for (let step = 1; step <= 5; step++) {
        await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx * step / 5, y: y + dy * step / 5 }] });
        const distance = dx * step / 5;
        if (checkTracking && Math.abs(distance) >= 18) {
          await expect.poll(async () => Math.abs((await heldCard.boundingBox())!.x - box.x - distance),
            { timeout: 500, intervals: [16] }).toBeLessThan(2);
        }
      }
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
    const origin = (await center.boundingBox())!.x;
    await swipe(30, 0, true);
    await expect(center).toHaveAttribute('href', first!);
    await expect.poll(async () => Math.abs((await center.boundingBox())!.x - origin)).toBeLessThan(0.5);
    await swipe(90, 0, true);
    await expect(center).toHaveAttribute('href', prev!);
    await swipe(-90);
    await expect(center).toHaveAttribute('href', first!);
    await swipe(-90);
    await expect(center).toHaveAttribute('href', next!);
    await swipe(90);
    await expect(center).toHaveAttribute('href', first!);
    await expect(page).toHaveURL(/\/\?lang=ko$/);
    const scrollBefore = await page.evaluate(() => window.scrollY);
    await swipe(0, -95);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(scrollBefore);
    await expect(center).toHaveAttribute('href', first!);
    await center.tap();
    await expect(page).toHaveURL(new RegExp(first! + '$'));
  });
});
