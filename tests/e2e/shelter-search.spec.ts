import { expect, test } from '@playwright/test';
import { parseShelterUrlFilters } from '../../lib/shelter/urlFilters';

test('복원된 공고 목록에서 다음 페이지로 이동하면 새로고침 후에도 해당 페이지를 표시한다', async ({ page }) => {
  const { filters } = parseShelterUrlFilters({});
  await page.addInitScript((filters) => {
    const key = 'kkosunnae_shelter_list_cache';
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, JSON.stringify({
      version: 8, savedAt: Date.now(), query: '', filters, listQuickFilter: null,
      items: [{ id: 'cached', desertionNo: 'cached', processState: 'protect' }],
      pageNo: 2, totalCount: 125, hasMore: true, scrollY: 0, imageSearchActive: false,
    }));
  }, filters);
  await page.route('**/api/shelter-data?**', async (route) => {
    const pageNo = Number(new URL(route.request().url()).searchParams.get('pageNo'));
    await route.fulfill({ json: { response: { body: {
      pageNo, totalCount: 125, items: { item: [{ id: 'last', desertionNo: 'last', processState: 'protect' }] },
    } } } });
  });

  await page.goto('/');
  const current = page.getByRole('navigation', { name: '공고 페이지' }).locator('[aria-current="page"]');
  await expect(current).toHaveText('2');
  await expect(page.locator('a[href="/cached"]')).toBeVisible();
  await page.getByRole('button', { name: '다음 페이지' }).click();
  await expect(current).toHaveText('3');
  await expect(page.locator('a[href="/last"]')).toBeVisible();
  await page.reload();
  await expect(current).toHaveText('3');
  await expect(page.locator('a[href="/last"]')).toBeVisible();
  await expect(page.getByRole('button', { name: '다음 페이지' })).toBeDisabled();
});

test('시도를 연속으로 바꾸면 마지막 지역의 보호소와 시군구만 표시한다', async ({ page }) => {
  const pendingSeoul = new Set<string>();
  let releaseSeoul!: () => void;
  const slowResponse = new Promise<void>((resolve) => { releaseSeoul = resolve; });

  await page.route('**/api/shelter-info?**', async (route) => {
    const params = new URL(route.request().url()).searchParams;
    const code = params.get('upr_cd');
    const districts = params.has('districts');
    const region = code === '6110000' ? '서울' : code === '6260000' ? '부산' : '전국';
    if (region === '서울') {
      pendingSeoul.add(districts ? 'districts' : 'shelters');
      await slowResponse;
    }
    const json = districts ? { districts: [`${region} 테스트구`] } : {
      response: { body: { items: { item: [{ id: region, careNm: `${region} 테스트 보호소` }] }, totalCount: 1 } },
    };
    await route.fulfill({ json });
  });

  try {
    await page.goto('/?lang=ko');
    await page.getByRole('tab', { name: '보호소 조회' }).click();
    await page.getByRole('button', { name: '서울', exact: true }).click();
    await expect.poll(() => pendingSeoul.size).toBe(2);
    const cancelled = new Set<string>();
    page.on('requestfailed', (request) => {
      const url = new URL(request.url());
      if (url.pathname === '/api/shelter-info' && url.searchParams.get('upr_cd') === '6110000') {
        cancelled.add(url.searchParams.has('districts') ? 'districts' : 'shelters');
      }
    });
    await page.getByRole('button', { name: '부산', exact: true }).click();
    await expect(page.getByRole('heading', { name: '부산 테스트 보호소' })).toBeVisible();
    releaseSeoul();
    await expect.poll(() => cancelled.size).toBe(2);
    await expect(page.getByRole('button', { name: '부산 테스트구' })).toBeVisible();
    await expect(page.getByText('서울 테스트구')).toHaveCount(0);
    await expect(page.getByText('서울 테스트 보호소')).toHaveCount(0);
  } finally {
    releaseSeoul();
  }
});

test('이미지 검색창을 닫으면 미리보기 URL을 해제하고 다시 열면 선택한 사진을 복원한다', async ({ page }) => {
  await page.goto('/?lang=ko');
  const open = page.getByRole('button', { name: '이미지로 검색', exact: true });
  await open.click();
  const file = { name: 'preview.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j5WQAAAAASUVORK5CYII=', 'base64') };
  await page.getByLabel('반려동물 사진 선택').setInputFiles(file);
  const preview = page.getByRole('img', { name: '선택한 이미지' });
  await expect(preview).toBeVisible();
  const original = (await preview.getAttribute('src'))!;
  await page.getByRole('button', { name: '닫기', exact: true }).click();
  await expect.poll(() => page.evaluate((url) => fetch(url).then(() => true, () => false), original)).toBe(false);
  await open.click();
  await expect(preview).toBeVisible();
  await expect(preview).not.toHaveAttribute('src', original);
  await page.getByRole('button', { name: 'AI로 검색' }).focus();
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();
  await expect(preview).toHaveCount(0);
});

test('자연어 검색에서 손상된 응답과 실제 결과 0건을 구별한다', async ({ page }) => {
  let malformed = true;
  await page.route('**/api/search/text', (route) => route.fulfill(malformed
    ? { status: 200, contentType: 'text/html', body: 'unavailable' }
    : { json: { results: [] } }));
  await page.goto('/?lang=ko');
  await page.getByRole('button', { name: 'AI', exact: true }).click();
  const query = page.getByPlaceholder('AI로 검색해보세요');
  await query.fill('흰 강아지');
  await query.press('Enter');
  const error = page.getByText('검색 결과를 읽지 못했습니다. 다시 시도해주세요.');
  await expect(error).toBeVisible();
  malformed = false;
  const result = page.waitForResponse((response) => response.url().endsWith('/api/search/text'));
  await query.press('Enter');
  await result;
  await expect(error).toHaveCount(0);
});

test('모바일에서 검색 중 고양이를 선택하면 50건 단위를 유지하고 이전 요청을 취소한다', async ({ page }) => {
  let release!: () => void;
  const slow = new Promise<void>((resolve) => { release = resolve; });
  const mobileDog = (request: { url(): string }) => {
    const url = new URL(request.url());
    return url.pathname === '/api/shelter-data' && url.searchParams.get('upkind') === '417000' && url.searchParams.get('numOfRows') === '50';
  };
  await page.route('**/api/shelter-data?**', async (route) => {
    expect(new URL(route.request().url()).searchParams.get('numOfRows')).toBe('50');
    const isDog = mobileDog(route.request());
    if (isDog) await slow;
    const id = isDog ? 'old-dog' : 'new-cat';
    await route.fulfill({ json: { response: { body: { pageNo: 1, totalCount: 1, items: { item: [
      { id, desertionNo: id, processState: 'protect' },
    ] } } } } });
  });
  try {
    await page.goto('/?lang=ko');
    await expect(page.getByRole('radio', { name: '강아지' })).toBeChecked();
    await page.setViewportSize({ width: 390, height: 844 });
    const search = page.getByRole('textbox', { name: '공고 검색어' });
    await search.fill('구조');
    const pendingDog = page.waitForRequest(mobileDog);
    await search.press('Enter');
    await pendingDog;
    const cancelled = new Set<string>();
    page.on('requestfailed', (request) => { if (mobileDog(request)) cancelled.add(request.url()); });
    await page.getByRole('radio', { name: '고양이' }).click();
    await expect(page.locator('a[href="/new-cat"]')).toBeVisible();
    release();
    await expect.poll(() => cancelled.size, { timeout: 3000 }).toBe(1);
    await expect(page.locator('a[href="/old-dog"]')).toHaveCount(0);
    await expect(page.getByRole('radio', { name: '고양이' })).toBeChecked();
    await expect(page).toHaveURL(/upkind=422400/);
  } finally {
    release();
  }
});

test('정렬을 바꾼 뒤 실패한 페이지 번호를 키보드로 재시도하면 필터와 결과가 복원된다', async ({ page }) => {
  const calls: string[] = [];
  const serverNavigations: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname === '/' && url.searchParams.get('sort') === 'rescue' && url.searchParams.has('_rsc')) {
      serverNavigations.push(request.url());
    }
  });
  await page.route('**/api/shelter-data?**', (route) => {
    const params = new URL(route.request().url()).searchParams;
    const pageNo = Number(params.get('pageNo'));
    expect(params.get('listQuick')).toBe('neutered');
    const retry = calls.includes(params.toString());
    calls.push(params.toString());
    if (pageNo === 3 && !retry) return route.fulfill({ status: 503, json: {} });
    return route.fulfill({ json: { response: { body: { pageNo, totalCount: 200, items: { item: [
      { id: 'yes-' + pageNo, desertionNo: 'yes-' + pageNo, processState: 'protect', neuterYn: 'Y' },
    ] } } } } });
  });
  await page.goto('/?lang=ko&listQuick=neutered');
  await page.getByRole('combobox', { name: '공고 정렬' }).selectOption('rescue');
  await expect(page.locator('a[href="/yes-1"]')).toBeVisible();
  await expect(page.locator('a[href="/no-1"]')).toHaveCount(0);
  const third = page.getByRole('button', { name: '3페이지', exact: true });
  await third.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert').filter({ hasText: '입양 공고를 불러오지 못했습니다.' })).toBeVisible();
  await page.getByRole('button', { name: '다시 불러오기' }).click();
  await expect(third).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('a[href="/yes-3"]')).toBeVisible();
  expect(calls.map((value) => new URLSearchParams(value).get('pageNo'))).toEqual(['1', '3', '3']);
  expect(calls[1]).toBe(calls[2]);
  expect(serverNavigations).toEqual([]);
  expect(new URL(page.url()).searchParams.get('lang')).toBe('ko');
  expect(new URL(page.url()).searchParams.get('listQuick')).toBe('neutered');
  await page.reload();
  await expect(third).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('a[href="/yes-3"]')).toBeVisible();
});

test('자연어 검색 중 축종을 바꾸면 검색 요청을 취소하고 새 공고를 유지한다', async ({ page }) => {
  let release!: () => void;
  const delayed = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/api/search/text', async (route) => {
    await delayed;
    await route.fulfill({ json: { results: [] } });
  });
  await page.route('**/api/shelter-data?**', (route) => route.fulfill({ json: { response: { body: {
    pageNo: 1, totalCount: 1, items: { item: [{ id: 'cat', desertionNo: 'cat', processState: 'protect' }] },
  } } } }));
  try {
    await page.goto('/?lang=ko');
    await page.getByRole('button', { name: 'AI', exact: true }).click();
    const query = page.getByPlaceholder('AI로 검색해보세요');
    await query.fill('흰 강아지');
    const sent = page.waitForRequest('**/api/search/text');
    await query.press('Enter');
    await sent;
    const cancelled = page.waitForEvent('requestfailed', (request) => request.url().endsWith('/api/search/text'));
    await page.getByRole('radio', { name: '고양이' }).click();
    await expect(page.locator('a[href="/cat"]')).toBeVisible();
    release();
    await cancelled;
    await expect(page.getByRole('button', { name: '결과 초기화' })).toHaveCount(0);
    await expect(page.locator('a[href="/cat"]')).toBeVisible();
  } finally {
    release();
  }
});

test('AI 결과에서 축종을 좁힌 뒤 새로고침해도 다른 축종을 추가 검색 없이 볼 수 있다', async ({ page }) => {
  let searches = 0;
  await page.route('**/api/search/text', (route) => {
    searches++;
    return route.fulfill({ json: { results: [
      { desertion_no: 'ai-dog', up_kind_cd: '417000' },
      { desertion_no: 'ai-cat', up_kind_cd: '422400' },
    ] } });
  });
  await page.goto('/?lang=ko&quickFilter=gentle');
  await page.getByRole('button', { name: 'AI', exact: true }).click();
  const query = page.getByPlaceholder('AI로 검색해보세요');
  await query.fill('온순한 동물');
  await query.press('Enter');
  await expect(page.locator('a[href="/ai-dog"]')).toBeVisible();
  await expect(page.locator('a[href="/ai-cat"]')).toBeVisible();
  await page.getByRole('button', { name: '필터', exact: true }).click();
  const panel = page.locator('#shelter-list-filters');
  await panel.getByRole('button', { name: '강아지' }).click();
  await panel.getByRole('option', { name: '고양이' }).click();
  await expect(page.locator('a[href="/ai-dog"]')).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('button', { name: '결과 초기화' })).toBeVisible();
  await expect(page.locator('a[href="/ai-cat"]')).toBeVisible();
  await page.getByRole('button', { name: '필터', exact: true }).click();
  await panel.getByRole('button', { name: '고양이' }).click();
  await panel.getByRole('option', { name: '강아지' }).click();
  await expect(page.locator('a[href="/ai-dog"]')).toBeVisible();
  await expect(page.locator('a[href="/ai-cat"]')).toHaveCount(0);
  expect(searches).toBe(1);
});

test('DB 검색과 필터를 함께 적용한 목록이 50건씩 겹침 없이 이어진다', async ({ request }) => {
  const params = { searchQuery: '믹스', quickFilter: 'gentle', upkind: '417000', sex_cd: 'F', numOfRows: '1000' };
  const read = async (pageNo: number) => {
    const response = await request.get('/api/shelter-data', { params: { ...params, pageNo } });
    expect(response.ok()).toBe(true);
    return (await response.json()).response.body;
  };
  const [first, second] = await Promise.all([read(1), read(2)]);
  expect(first.numOfRows).toBe(50);
  expect(first.totalCount).toBeGreaterThan(100);
  expect(second.totalCount).toBe(first.totalCount);
  expect(first.items.item).toHaveLength(50);
  expect(second.items.item).toHaveLength(50);
  const ids = new Set<string>();
  for (const item of [...first.items.item, ...second.items.item]) {
    expect(item.sexCd).toBe('F');
    expect(item.upKindCd).toBe('417000');
    expect(item.specialMark.replace(/\s/g, '')).toMatch(/순한|온순|착함|착한|순둥|온화|차분|얌전|조용|성격이?좋|무난|공격성없|사납지않|겁이없/);
    expect(item).not.toHaveProperty('careTel');
    ids.add(item.desertionNo);
  }
  expect(ids.size).toBe(100);
  const last = await read(Math.ceil(first.totalCount / 50));
  expect([last.items.item].flat()).toHaveLength((first.totalCount - 1) % 50 + 1);

  // 검색 대상인 보호소 주소는 목록 카드 응답에 포함되지 않는다.
  const desertionNo = first.items.item[0].desertionNo;
  const detail = await request.get('/api/shelter-data', { params: { desertion_no: desertionNo } });
  const { careAddr } = (await detail.json()).response.body.items.item;
  expect(careAddr).toBeTruthy();
  for (const [searchQuery, count] of [[careAddr, 1], ['없는공고%_*,()"', 0]] as const) {
    const lookup = await request.get('/api/shelter-data', { params: { desertion_nos: desertionNo, searchQuery } });
    expect(lookup.ok()).toBe(true);
    const body = (await lookup.json()).response.body;
    expect(body.totalCount).toBe(count);
    expect(body.items.item?.desertionNo ?? null).toBe(count ? desertionNo : null);
  }
});
