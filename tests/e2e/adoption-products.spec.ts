import { expect, test } from '@playwright/test';

test('공개 추천템 페이지는 모든 축종을 보여주고 토스 상품을 대상 동물별로 거른다', async ({ page }) => {
  await page.route('**/rest/v1/coupang_pet_best?**', route => route.fulfill({ json: [] }));
  await page.route('**/rest/v1/toss_adoption_products?**', route => route.fulfill({ json: [
    { name: '공통 이동장', url: 'https://toss.im/_m/carrier', animal_kind: 'all' },
    { name: '고양이 모래', url: 'https://toss.im/_m/litter', animal_kind: '422400' },
    { name: '강아지 목줄', url: 'https://toss.im/_m/leash', animal_kind: '417000' },
  ] }));
  await page.goto('/adoption-products?kind=422400&lang=ko');
  await expect(page.getByRole('heading', { name: '입양 준비 추천템', level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: '고양이 모래' })).toBeVisible();
  await expect(page.getByRole('link', { name: '공통 이동장' })).toBeVisible();
  await expect(page.getByRole('link', { name: '강아지 목줄' })).toHaveCount(0);
  await page.getByLabel('대상 동물').selectOption('all');
  await expect(page.getByRole('link', { name: '강아지 목줄' })).toBeVisible();
});

test('모바일 공고 상세와 주 메뉴에서 추천템 페이지로 이동할 수 있다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/rest/v1/coupang_pet_best?**', route => route.fulfill({ json: [] }));
  await page.route('**/rest/v1/toss_adoption_products?**', route => route.fulfill({ json: [] }));
  await page.goto('/413587202600220?lang=ko');
  await expect(page.getByRole('heading', { name: '입양 준비 추천템' })).toHaveCount(0);
  await page.getByRole('link', { name: '입양 준비 추천템 보기' }).click();
  await expect(page).toHaveURL(/\/adoption-products/);
  await expect(page.getByText('아직 등록된 추천템이 없습니다.')).toBeVisible();
  await page.getByRole('button', { name: '메뉴 열기' }).click();
  await expect(page.getByRole('link', { name: '추천템', exact: true })).toHaveAttribute('aria-current', 'page');
});
