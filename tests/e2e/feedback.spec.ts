import { expect, test } from '@playwright/test';

for (const { width, lang, feedback, adopt } of [
  { width: 390, lang: 'ko', feedback: '건의함', adopt: '입양하기' },
  { width: 1440, lang: 'en', feedback: 'Feedback', adopt: 'Adopt' },
]) {
  test(`푸터에서 건의함으로 이동한다 (${width}px, ${lang})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route('**/api/feedback', (route) => route.fulfill({ json: { items: [] } }));
    await page.goto(`/terms?lang=${lang}`);
    const header = page.locator('header');
    if (width === 390) await header.getByRole('button', { name: '메뉴 열기' }).click();
    await expect(header.getByRole('link', { name: adopt, exact: true })).toBeVisible();
    await expect(header.locator('a[href="/feedback"]')).toHaveCount(0);
    await expect(page.locator('a[href^="/community"]')).toHaveCount(0);
    if (width === 390) await page.keyboard.press('Escape');

    const link = page.locator('footer').getByRole('link', { name: feedback, exact: true });
    await expect(link).toHaveAttribute('href', '/feedback');
    await link.click();
    await expect(page).toHaveURL(/\/feedback$/);
    await expect(page.getByRole('heading', { level: 1, name: feedback, exact: true })).toBeVisible();
  });
}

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
