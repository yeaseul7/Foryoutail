'use client';
import { useState } from 'react';
import { useShelterListings, type ShelterPostsClientProps } from '@/hooks/useShelterListings';
import { getShortSidoName } from '@/packages/utils/locationUtils';
import AbandonedCard from '../base/AbandonedCard';
import ShelterPagination from './ShelterPagination';
import AbandonedCardSkeleton from '../skeleton/AbandonedCardSkeleton';
import AnimalFilterHeader, { AnimalFilterState } from './AnimalFilterHeader';
import { QUICK_FILTER_ICONS, QUICK_FILTER_LABEL } from '@/lib/shelter/quickFilterLabels';
import { sidoLocation } from '@/static/data/sidoLocation';
import { useLanguage } from '@/lib/i18n/language';
import {
  MdArrowDropDown,
  MdClose,
  MdRefresh,
  MdTune,
} from 'react-icons/md';

export type { ShelterPostsClientProps } from '@/hooks/useShelterListings';

const listingToolbarButtonClass = 'ui-button ui-button-outline h-10 px-3';

type FilterSummaryRow =
  | {
    key: string;
    variant: 'quick';
    quick: NonNullable<AnimalFilterState['quickFilter']>;
    removeKey: FilterSummaryRemoveKey;
  }
  | { key: string; variant: 'text'; text: string; removeKey: FilterSummaryRemoveKey };

type FilterSummaryRemoveKey =
  | 'searchQuery'
  | 'quickFilter'
  | 'upKindCd'
  | 'sexCd'
  | 'state'
  | 'neuterYn'
  | 'region'
  | 'receiptDate';

const UP_KIND_LABEL: Record<string, string> = {
  '417000': '개',
  '422400': '고양이',
  '429900': '기타',
};

const SEX_LABEL: Record<string, string> = {
  F: '여자',
  M: '남자',
  Q: '미상',
};

const STATE_LABEL: Record<string, string> = {
  notice: '공고중',
  protect: '보호중',
};

const NEUTER_LABEL: Record<string, string> = {
  Y: '중성화 완료',
  N: '중성화 전',
  U: '중성화 미상',
};

const ENGLISH_FILTER_LABEL: Record<string, string> = {
  개: 'Dogs', 고양이: 'Cats', 기타: 'Other', 여자: 'Female', 남자: 'Male', 미상: 'Unknown',
  공고중: 'Notice open', 보호중: 'In protection', '중성화 완료': 'Neutered', '중성화 전': 'Not neutered', '중성화 미상': 'Neuter status unknown',
  '마감 임박': 'Ending soon', '어린 동물': 'Young animals',
};

function dashYmdFromCompact(ymd: string): string {
  if (ymd.length !== 8) return ymd;
  return `${ymd.slice(0, 4)}.${ymd.slice(4, 6)}.${ymd.slice(6, 8)}`;
}

function receiptRangeLabel(bgnde: string | null, endde: string | null): string | null {
  if (!bgnde && !endde) return null;
  const a = bgnde ? dashYmdFromCompact(bgnde) : '…';
  const b = endde ? dashYmdFromCompact(endde) : '…';
  return `${a} ~ ${b}`;
}

function regionShortFromCode(upr_cd: string | null): string | null {
  if (!upr_cd) return null;
  const hit = sidoLocation.items.find((item) => item.SIDO_CD === upr_cd);
  if (!hit) return '선택 지역';
  return getShortSidoName(hit.SIDO_NAME);
}

function regionShortFromOrgNm(orgNm: string | null | undefined): string | null {
  if (!orgNm?.trim()) return null;
  return getShortSidoName(orgNm.trim());
}

function buildFilterSummaryRows(filters: AnimalFilterState): FilterSummaryRow[] {
  const rows: FilterSummaryRow[] = [];
  let n = 0;
  const pushText = (text: string, removeKey: FilterSummaryRemoveKey) => {
    rows.push({ key: `t-${n++}`, variant: 'text', text, removeKey });
  };

  const q = filters.searchQuery.trim();
  if (q) {
    const short = q.length > 26 ? `${q.slice(0, 26)}…` : q;
    pushText(short, 'searchQuery');
  }
  if (filters.quickFilter) {
    rows.push({
      key: `q-${filters.quickFilter}`,
      variant: 'quick',
      quick: filters.quickFilter,
      removeKey: 'quickFilter',
    });
  }
  if (
    filters.upKindCd &&
    filters.upKindCd !== '417000' &&
    UP_KIND_LABEL[filters.upKindCd]
  ) {
    pushText(UP_KIND_LABEL[filters.upKindCd], 'upKindCd');
  }
  if (filters.sexCd && SEX_LABEL[filters.sexCd]) {
    pushText(SEX_LABEL[filters.sexCd], 'sexCd');
  }
  if (filters.state && STATE_LABEL[filters.state]) {
    pushText(STATE_LABEL[filters.state], 'state');
  }
  if (filters.neuterYn && NEUTER_LABEL[filters.neuterYn]) {
    pushText(NEUTER_LABEL[filters.neuterYn], 'neuterYn');
  }
  const region = regionShortFromCode(filters.upr_cd) ?? regionShortFromOrgNm(filters.orgNm);
  if (region) {
    pushText(region, 'region');
  }
  const receipt = receiptRangeLabel(filters.bgnde, filters.endde);
  if (receipt) pushText(receipt, 'receiptDate');
  return rows;
}

export default function ShelterPostsClient(props: ShelterPostsClientProps) {
  const { isEnglish } = useLanguage();
  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const {
    filters, handleFilterChange, handleImageSearch, handleTextSearch, textSearchLoading, textSearchRemaining,
    searchError, imageSearchActive, handleResetImageSearch, handleAiFilterChange, aiSearchMode,
    failedPage, loadPage, shelterAnimalData, loading, hasMore, pageNo, totalPages, handlePageChange,
    imageSearchRemaining, totalCount,
  } = useShelterListings(props);
  const filterSummaryRows = buildFilterSummaryRows(filters);

  function handleRemoveFilterSummary(removeKey: FilterSummaryRemoveKey) {
    const next = { ...filters };

    switch (removeKey) {
      case 'searchQuery':
        next.searchQuery = '';
        break;
      case 'quickFilter':
        next.quickFilter = null;
        break;
      case 'upKindCd':
        next.upKindCd = '417000';
        break;
      case 'sexCd':
        next.sexCd = null;
        break;
      case 'state':
        next.state = null;
        break;
      case 'neuterYn':
        next.neuterYn = null;
        break;
      case 'region':
        next.upr_cd = null;
        next.orgNm = null;
        break;
      case 'receiptDate':
        next.bgnde = null;
        next.endde = null;
        break;
    }

    handleFilterChange(next);
  }

  return (
    <section className="flex min-w-0 flex-col gap-4 py-[var(--section-gap)]">
      <h2 className="type-h1">{isEnglish ? 'Animals waiting for a home' : '입양을 기다리는 아이들'}</h2>
      <AnimalFilterHeader
        filters={filters}
        onFilterChange={handleFilterChange}
        onImageSearch={handleImageSearch}
        onTextSearch={handleTextSearch}
        textSearchLoading={textSearchLoading}
        textSearchRemaining={textSearchRemaining}
        imageSearchRemaining={imageSearchRemaining}
        showFilters={false}
      />
      {searchError && (
        <p className="mx-auto w-full max-w-2xl text-center text-sm font-medium text-alert-ink">
          {searchError}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm text-text2" aria-live="polite">
          {loading ? (isEnglish ? 'Loading…' : '조회 중…') : failedPage !== null ? null : <>
            {isEnglish ? 'Results ' : '검색 결과 '}<strong className="font-semibold text-text1">{(imageSearchActive ? shelterAnimalData.length : totalCount).toLocaleString()}</strong>{!isEnglish && '건'}
          </>}
        </p>
        {imageSearchActive && <button
          type="button"
          onClick={() => { setFilterModalOpen(false); handleResetImageSearch(); }}
          className={listingToolbarButtonClass}
        >
          <MdRefresh className="size-4" aria-hidden />
          {isEnglish ? 'Reset results' : '결과 초기화'}
        </button>}
        <button
          type="button" onClick={() => setFilterModalOpen((open) => !open)}
          className={listingToolbarButtonClass} aria-controls="shelter-list-filters" aria-expanded={filterModalOpen}
        >
          <MdTune className="size-4" aria-hidden />
          {isEnglish ? 'Filters' : '필터'}
        </button>
        {!imageSearchActive && <div className="relative shrink-0">
          <select
            aria-label={isEnglish ? 'Sort adoption listings' : '공고 정렬'}
            value={filters.sortOrder}
            onChange={(event) => handleFilterChange({ ...filters, sortOrder: event.target.value === 'rescue' ? 'rescue' : 'notice' })}
            className={`${listingToolbarButtonClass} min-w-[112px] cursor-pointer appearance-none pl-2.5 pr-8 text-xs sm:min-w-[132px] sm:text-sm`}
          >
            <option value="notice">{isEnglish ? 'Newest notices' : '공고 최신순'}</option>
            <option value="rescue">{isEnglish ? 'Newest rescues' : '구조 최신순'}</option>
          </select>
          <MdArrowDropDown className="pointer-events-none absolute right-2.5 top-3 h-4 w-4" aria-hidden />
        </div>}
      </div>
      {filterModalOpen && (
        <div id="shelter-list-filters" className="relative z-30 rounded-lg bg-surface-muted p-3">
          <AnimalFilterHeader
            filters={filters}
            onFilterChange={imageSearchActive ? handleAiFilterChange : handleFilterChange}
            onImageSearch={handleImageSearch}
            onTextSearch={handleTextSearch}
            textSearchLoading={textSearchLoading}
            showSearch={false}
            compactFilters
            aiFilterMode={imageSearchActive ? (aiSearchMode ?? 'text') : undefined}
          />
        </div>
      )}
      {filterSummaryRows.length > 0 && (
        <div className="flex min-w-0 flex-wrap items-center gap-1.5" role="group" aria-label={isEnglish ? 'Applied filters' : '적용된 필터'}>
          {filterSummaryRows.map((row) => {
            if (row.variant === 'quick') {
              const Icon = QUICK_FILTER_ICONS[row.quick];
              const koreanLabel = QUICK_FILTER_LABEL[row.quick];
              const label = isEnglish ? ENGLISH_FILTER_LABEL[koreanLabel] || koreanLabel : koreanLabel;
              return (
                <button key={row.key} type="button" className="filter-chip" aria-label={isEnglish ? `Remove ${label} filter` : `${label} 필터 제거`} onClick={() => handleRemoveFilterSummary(row.removeKey)}>
                  <Icon className="h-3.5 w-3.5 shrink-0 opacity-90" aria-hidden />
                  <span className="truncate">{label}</span>
                  <MdClose className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden />
                </button>
              );
            }
            return (
              <button key={row.key} type="button" className="filter-chip" aria-label={isEnglish ? `Remove ${ENGLISH_FILTER_LABEL[row.text] || row.text} filter` : `${row.text} 필터 제거`} onClick={() => handleRemoveFilterSummary(row.removeKey)}>
                <span className="truncate">{isEnglish ? ENGLISH_FILTER_LABEL[row.text] || row.text : row.text}</span>
                <MdClose className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden />
              </button>
            );
          })}
        </div>
      )}
      {failedPage !== null ? (
        <div className="py-12 text-center text-sm">
          <p role="alert">{isEnglish ? 'Could not load adoption listings.' : '입양 공고를 불러오지 못했습니다.'}</p>
          <button type="button" className="mt-3 font-semibold text-primary-ink" onClick={() => void loadPage(failedPage, failedPage > 1)}>
            {isEnglish ? 'Try again' : '다시 불러오기'}
          </button>
        </div>
      ) : shelterAnimalData.length === 0 && !loading && !hasMore && pageNo === 1 ? (
        <div className="rounded-lg bg-surface-muted px-6 py-16 text-center text-muted-ink">
          {isEnglish ? 'No shelter animals found.' : '유기동물 데이터가 없습니다.'}
        </div>
      ) : (
        <>
          <div className="mx-auto w-full min-w-0 ">
            {loading && shelterAnimalData.length === 0 ? (
              <ul
                className="animal-grid"
                aria-busy="true"
                aria-label={isEnglish ? 'Loading adoption listings' : '입양 공고 목록 불러오는 중'}
              >
                {Array.from({ length: 12 }).map((_, index) => (
                  <li key={`skeleton-${index}`} className="min-w-0">
                    <AbandonedCardSkeleton />
                  </li>
                ))}
              </ul>
            ) : shelterAnimalData.length > 0 ? (
              <ul
                className="animal-grid"
                aria-label={isEnglish ? 'Adoption listings' : '입양 공고 목록'}
              >
                {shelterAnimalData.map((item, index) => (
                  <li key={item.id || `${item.desertionNo ?? ''}:${item.noticeNo ?? ''}`} className="min-w-0">
                    <AbandonedCard shelterAnimal={item} priority={index === 0} aiResult={imageSearchActive} />
                  </li>
                ))}
              </ul>
            ) : !loading ? (
              <div className="flex flex-col items-center gap-3 py-10 text-center text-sm text-text2 sm:py-14">
                <p className="max-w-md leading-relaxed">
                  {isEnglish ? 'No matching listings were found on this page.' : '현재 페이지에는 조건에 맞는 공고가 없습니다.'}
                </p>
              </div>
            ) : null}
          </div>
          {!imageSearchActive && !loading && totalPages > 1 && (
            <ShelterPagination page={pageNo} totalPages={totalPages} onChange={handlePageChange} />
          )}
        </>
      )}
    </section>
  );
}
