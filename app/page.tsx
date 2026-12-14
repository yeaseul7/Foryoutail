import type { Metadata } from 'next';
import { Suspense } from 'react';
import PageTemplate from '@/packages/components/base/PageTemplate';
import PageFooter from '@/packages/components/base/PageFooter';
import AdoptionSearchView from '@/packages/components/shelter/AdoptionSearchView';
import { getFeaturedAnimals } from '@/lib/server/featured-animals';
import HeroBanner from '@/packages/components/common/HeroBanner';
import AbandonedCardSkeleton from '@/packages/components/skeleton/AbandonedCardSkeleton';
import { generateDefaultMetadata, getBaseUrl } from '@/packages/utils/metadata';
import { applyShelterClientFilters, SHELTER_API_PAGE_SIZE } from '@/lib/client/shelter';
import { getCachedShelterAnimals } from '@/lib/server/cached-shelter';
import { applyListQuickFilter } from '@/lib/shelter/listQuickFilter';
import { parseShelterUrlFilters, type ShelterSearchParams } from '@/lib/shelter/urlFilters';

export const revalidate = 600;

export const metadata: Metadata = generateDefaultMetadata(
  'matchichi | 유기동물 입양·유기견보호소·유기묘보호소',
  '잃어버린 나의 반려동물 및 입양하고 싶은 유기동물을 AI로 빠르게 찾아보세요.',
  getBaseUrl().replace(/\/$/, ''),
  {
    defaultImagePath: '/static/images/matchichi-social.png?v=3',
    imageWidth: 1731,
    imageHeight: 909,
    includeCanonical: true,
  },
);

function ShelterPostsFallback() {
  return (
    <div
      className="site-container animal-grid py-6"
      aria-hidden
    >
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="min-w-0">
          <AbandonedCardSkeleton />
        </div>
      ))}
    </div>
  );
}

export default async function Shelter({
  searchParams,
}: {
  searchParams: Promise<ShelterSearchParams>;
}) {
  const resolvedSearchParams = await searchParams;
  const { filters, listQuickFilter } = parseShelterUrlFilters(resolvedSearchParams);
  const [result, featured] = await Promise.all([
    getCachedShelterAnimals({
      pageNo: '1',
      numOfRows: String(SHELTER_API_PAGE_SIZE),
      sex_cd: filters.sexCd ?? undefined,
      state: filters.state ?? undefined,
      upkind: filters.upKindCd ?? undefined,
      neuter_yn: filters.neuterYn ?? undefined,
      bgnde: filters.bgnde ?? undefined,
      endde: filters.endde ?? undefined,
      upr_cd: filters.upr_cd ?? undefined,
      orgNm: filters.orgNm ?? undefined,
      searchQuery: filters.searchQuery || undefined,
      sort: filters.sortOrder,
      listQuick: listQuickFilter === 'noticeEnding' ? listQuickFilter : undefined,
    }),
    getFeaturedAnimals(null),
  ]);
  const items = applyListQuickFilter(applyShelterClientFilters(result.items, filters), listQuickFilter);

  return (
    <main className="page-container-full">
      <PageTemplate fullWidth>
        <HeroBanner initialPage={featured} year={new Intl.DateTimeFormat('en', { year: 'numeric', timeZone: 'Asia/Seoul' }).format(new Date())} />
        <Suspense fallback={<ShelterPostsFallback />}>
          <AdoptionSearchView
            initialData={{ items, hasMore: result.hasMore, totalCount: result.totalCount }}
            initialFilters={filters}
            initialListQuickFilter={listQuickFilter}
          />
        </Suspense>
      </PageTemplate>
      <PageFooter />
    </main>
  );
}
