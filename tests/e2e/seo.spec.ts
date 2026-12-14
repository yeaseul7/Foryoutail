import { expect, test } from '@playwright/test';

test('사이트맵과 공개 공고의 대표 주소, 제목, 원문이 일치한다', async ({ request, page }) => {
  const origin = 'https://matchichi.com';
  const response = await request.get('/sitemap.xml');
  expect(response.ok()).toBeTruthy();
  const urls = [...(await response.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1]));
  expect(urls.every((url) => url.origin === origin)).toBe(true);
  expect(new Set(urls.map((url) => url.href)).size).toBe(urls.length);
  const listings = urls.filter((url) => /^\/\d+$/.test(url.pathname));
  const listResponse = await request.get('/api/shelter-data?pageNo=1&numOfRows=1');
  expect(listResponse.ok()).toBeTruthy();
  const { totalCount, items } = (await listResponse.json()).response.body;
  // Prove the sitemap spans DB pages without depending on identical cache timestamps.
  expect(listings.length).toBeGreaterThan(Math.min(1000, totalCount - 1));
  const animal = Array.isArray(items.item) ? items.item[0] : items.item;
  const path = '/' + animal.desertionNo;
  await page.goto(path + '?lang=ko');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', origin + path);
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toContainText(animal.noticeNo || animal.desertionNo);
  await expect(page).toHaveTitle((await heading.innerText()) + ' | matchichi');
  const article = await page.locator('script[type="application/ld+json"]').evaluateAll((nodes) =>
    nodes.map((node) => JSON.parse(node.textContent || '{}')).find((entry) => entry['@type'] === 'Article'));
  expect(article.headline).toBe(await heading.innerText());
  expect(article.url).toBe(origin + path);
  await expect(page.getByRole('link', { name: '국가동물보호정보시스템 원문 보기' })).toHaveAttribute('href', article.citation);
  expect(new URL(article.citation).searchParams.get('desertionNo')).toBe(animal.desertionNo);
  expect(await (await request.get('/robots.txt')).text()).toContain('Sitemap: ' + origin + '/sitemap.xml');
});
