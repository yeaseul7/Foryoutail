import { createHmac } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const categoryId = 1029;
const path = `/v2/providers/affiliate_open_api/apis/openapi/v1/products/bestcategories/${categoryId}`;

export async function fetchPetBest(accessKey, secretKey, subId, now = new Date()) {
  const query = new URLSearchParams({ limit: '6', imageSize: '256x256' });
  if (subId) query.set('subId', subId);
  const date = now.toISOString().slice(2, 19).replace(/[-:]/g, '') + 'Z';
  const signature = createHmac('sha256', secretKey).update(date + 'GET' + path + query).digest('hex');
  const response = await fetch(`https://api-gateway.coupang.com${path}?${query}`, {
    headers: { Authorization: `CEA algorithm=HmacSHA256, access-key=${accessKey}, signed-date=${date}, signature=${signature}` },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`쿠팡 응답 오류 (HTTP ${response.status})`);
  const body = await response.json();
  if (body.rCode !== '0' || !Array.isArray(body.data)) throw new Error('쿠팡 베스트 응답을 확인해주세요.');
  return body.data.map(({ productName, productUrl, productImage, productPrice }) => {
    const url = new URL(productUrl);
    if (!productName?.trim() || url.protocol !== 'https:' || !/(^|\.)coupang\.com$/.test(url.hostname) || url.username || url.password) {
      throw new Error('쿠팡 상품 정보가 올바르지 않습니다.');
    }
    return {
      name: productName.trim(),
      url: url.href,
      image: typeof productImage === 'string' && productImage.startsWith('https://') ? productImage : null,
      price: Number.isFinite(productPrice) && productPrice > 0 ? productPrice : null,
    };
  });
}

async function sync() {
  const { COUPANG_ACCESS_KEY, COUPANG_SECRET_KEY, COUPANG_SUB_ID, NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
  if (!COUPANG_ACCESS_KEY && !COUPANG_SECRET_KEY) {
    console.info('쿠팡 파트너스 키 등록 대기 중입니다. 이번 동기화를 건너뜁니다.');
    return;
  }
  if (!COUPANG_ACCESS_KEY || !COUPANG_SECRET_KEY || !NEXT_PUBLIC_SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error('쿠팡 및 Supabase 동기화 환경변수를 확인해주세요.');
  }
  const products = await fetchPetBest(COUPANG_ACCESS_KEY, COUPANG_SECRET_KEY, COUPANG_SUB_ID);
  const db = createClient(NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const { error } = await db.from('coupang_pet_best').upsert({
    category_id: categoryId, products, synced_at: new Date().toISOString(),
  });
  if (error) throw new Error(`쿠팡 목록 저장 실패 (${error.code})`);
  console.info(`반려동물용품 베스트 ${products.length}개 저장`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await sync();
}
