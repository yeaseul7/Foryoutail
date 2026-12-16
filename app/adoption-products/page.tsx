import PageTemplate from '@/packages/components/base/PageTemplate';
import PageFooter from '@/packages/components/base/PageFooter';
import { generateDefaultMetadata, getBaseUrl } from '@/packages/utils/metadata';
import AdoptionProducts from './AdoptionProducts';

export const metadata = generateDefaultMetadata(
  '입양 준비 추천템',
  '입양을 준비하는 보호자를 위한 토스쇼핑 추천 상품과 쿠팡 반려동물용품 베스트를 확인하세요.',
  `${getBaseUrl()}/adoption-products`,
  { includeCanonical: true },
);

export default async function AdoptionProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string | string[] }>;
}) {
  const { kind } = await searchParams;
  const initialKind = typeof kind === 'string' && ['417000', '422400', '429900'].includes(kind) ? kind : 'all';
  return (
    <main className="page-container-full">
      <PageTemplate><AdoptionProducts key={initialKind} initialKind={initialKind} /></PageTemplate>
      <PageFooter />
    </main>
  );
}
