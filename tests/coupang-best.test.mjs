import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fetchPetBest } from '../scripts/sync-coupang-best.mjs';

test('반려동물 베스트 요청을 서명하고 쿠팡이 반환한 순서와 제휴 링크를 유지한다', async (t) => {
  const product = { productName: '이동장', productPrice: 25000, productImage: 'https://image.coupangcdn.com/bag.jpg', productUrl: 'https://link.coupang.com/a/pet' };
  t.mock.method(globalThis, 'fetch', (url, { headers }) => {
    assert.equal(url, 'https://api-gateway.coupang.com/v2/providers/affiliate_open_api/apis/openapi/v1/products/bestcategories/1029?limit=6&imageSize=256x256&subId=adoption');
    assert.equal(headers.Authorization, 'CEA algorithm=HmacSHA256, access-key=test-key, signed-date=261214T090102Z, signature=98d416ee8aacd43bc95ad2ae12b29468e19c29397906575dd8ced2f938a66208');
    return Response.json({ rCode: '0', data: [product, { ...product, productName: '식기', productUrl: 'https://link.coupang.com/a/bowl' }] });
  });
  const items = await fetchPetBest('test-key', 'test-secret', 'adoption', new Date('2026-12-14T09:01:02Z'));
  assert.deepEqual(items.map(item => item.name), ['이동장', '식기']);
  assert.deepEqual(items[0], { name: '이동장', url: product.productUrl, price: 25000, image: product.productImage });
});

test('쿠팡 인증 오류 또는 잘못된 상품 응답은 저장 단계로 넘기지 않는다', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', () => Response.json({ rCode: 'ERROR', data: [] }));
  await assert.rejects(fetchPetBest('test-key', 'test-secret'), /응답/);
  mock.mock.mockImplementation(() => Response.json({ rCode: '0', data: [{ productName: '목줄', productUrl: 'https://example.com/item' }] }));
  await assert.rejects(fetchPetBest('test-key', 'test-secret'), /상품 정보/);
});
