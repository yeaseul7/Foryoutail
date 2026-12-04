'use client';
import { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { ShelterAnimalItem } from '@/packages/type/postType';
import { getShortSidoName } from '@/packages/utils/locationUtils';
import AbandonedCard from '../base/AbandonedCard';
import ShelterPagination from './ShelterPagination';
import AbandonedCardSkeleton from '../skeleton/AbandonedCardSkeleton';
import AnimalFilterHeader, { AnimalFilterState } from './AnimalFilterHeader';
import { fetchShelterAnimalData, FetchShelterAnimalDataResult } from '@/lib/client/shelter';
import { applyListQuickFilter, type ListQuickFilterId } from '@/lib/shelter/listQuickFilter';
import { QUICK_FILTER_ICONS, QUICK_FILTER_LABEL } from '@/lib/shelter/quickFilterLabels';
import { sidoLocation } from '@/static/data/sidoLocation';
import { useSearchAnimal } from '@/hooks/useSearchAnimal';
import type { SimilarMatch } from '@/lib/search-animal/types';
import { useLanguage } from '@/lib/i18n/language';
import { parseShelterUrlFilters, type ShelterSearchParams } from '@/lib/shelter/urlFilters';
import { trackEvent } from '@/lib/analytics';
import { searchShelterAnimalsByText, TextSearchError } from '@/lib/client/textSearch';
import { useAuth } from '@/lib/supabase/auth';
import {
  MdArrowDropDown,
  MdClose,
  MdRefresh,
  MdTune,
} from 'react-icons/md';

const listingToolbarButtonClass =
  'inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#dedede] bg-white px-3 text-sm font-bold text-[#332d2a] shadow-sm transition-colors motion-reduce:transition-none hover:border-primary1/50 hover:bg-[#faf8f7] focus:outline-none focus-visible:ring-2 focus-visible:ring-primary1/25';

export interface ShelterPostsClientProps {
  initialData: FetchShelterAnimalDataResult;
  initialFilters: AnimalFilterState;
  initialListQuickFilter: ListQuickFilterId | null;
}

interface ShelterListCache {
  version: 7;
  savedAt: number;
  query: string;
  items: ShelterAnimalItem[];
  filters: AnimalFilterState;
  listQuickFilter: ListQuickFilterId | null;
  pageNo: number;
  hasMore: boolean;
  totalCount: number;
  pageSize: number;
  scrollY: number;
  imageSearchActive: boolean;
  aiMode?: 'text' | 'image';
  unfilteredResults?: ShelterAnimalItem[];
}

const SHELTER_LIST_CACHE_KEY = 'kkosunnae_shelter_list_cache';
const SHELTER_LIST_CACHE_TTL_MS = 5 * 60 * 1000;

function normalizeQueryString(value: string): string {
  const params = new URLSearchParams(value);
  params.sort();
  return params.toString();
}

function readShelterListCache(query: string): ShelterListCache | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(SHELTER_LIST_CACHE_KEY);
    if (!raw) return null;
    const cache = JSON.parse(raw) as ShelterListCache;
    const valid =
      cache?.version === 7 &&
      Date.now() - cache.savedAt <= SHELTER_LIST_CACHE_TTL_MS &&
      normalizeQueryString(cache.query) === normalizeQueryString(query) &&
      Array.isArray(cache.items) &&
      typeof cache.imageSearchActive === 'boolean' &&
      typeof cache.totalCount === 'number' &&
      cache.pageSize === (window.matchMedia('(max-width: 639px)').matches ? 10 : 50) &&
      cache.filters &&
      typeof cache.filters === 'object';
    if (!valid) {
      sessionStorage.removeItem(SHELTER_LIST_CACHE_KEY);
      return null;
    }
    return cache;
  } catch {
    return null;
  }
}

function writeShelterListCache(cache: ShelterListCache): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(SHELTER_LIST_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // 저장 용량을 초과하면 UX를 방해하지 않고 캐시만 포기한다.
  }
}

function dedupeShelterAnimals(
  items: ShelterAnimalItem[],
): ShelterAnimalItem[] {
  const map = new Map<string, ShelterAnimalItem>();

  items.forEach((item) => {
    const desertionNo = item.desertionNo?.trim();
    const noticeNo = item.noticeNo?.trim();
    const key = `${desertionNo || ''}::${noticeNo || ''}`;

    if (!desertionNo && !noticeNo) {
      return;
    }

    if (!map.has(key)) {
      map.set(key, item);
    }
  });

  return [...map.values()];
}

function filterAiAnimals(items: ShelterAnimalItem[], filters: AnimalFilterState, mode: 'text' | 'image'): ShelterAnimalItem[] {
  const regionName = filters.orgNm?.trim() ||
    sidoLocation.items.find((item) => item.SIDO_CD === filters.upr_cd)?.SIDO_NAME || '';

  return items.filter((animal) => {
    if (mode === 'text' && filters.upKindCd && animal.upKindCd !== filters.upKindCd) return false;
    if (mode === 'image' && filters.sexCd && animal.sexCd !== filters.sexCd) return false;
    if (regionName) {
      const location = `${animal.orgNm ?? ''} ${animal.careAddr ?? ''}`;
      if (!location.includes(regionName)) return false;
    }
    return true;
  });
}

function similarMatchToShelterAnimal(match: SimilarMatch): ShelterAnimalItem | null {
  const metadata = (match.metadata ?? {}) as Partial<ShelterAnimalItem> & { imageUrl?: unknown };
  const desertionNo = typeof metadata.desertionNo === 'string' && metadata.desertionNo.trim()
    ? metadata.desertionNo.trim()
    : match.id?.trim();
  if (!desertionNo) return null;
  const imageUrl = typeof metadata.imageUrl === 'string' ? metadata.imageUrl : undefined;
  return {
    ...metadata,
    desertionNo,
    aiSimilarityScore: typeof match.score === 'number' ? match.score : undefined,
    popfile: metadata.popfile || imageUrl,
    popfile1: metadata.popfile1 || metadata.popfile || imageUrl,
  };
}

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

function createFilterSearchParams(
  filters: AnimalFilterState,
  listQuickFilter: ListQuickFilterId | null = null,
): URLSearchParams {
  const params = new URLSearchParams();
  const q = filters.searchQuery.trim();

  if (q) params.set('q', q);
  if (filters.sexCd) params.set('sex', filters.sexCd);
  if (filters.upKindCd) params.set('upkind', filters.upKindCd);
  if (filters.neuterYn) params.set('neuter', filters.neuterYn);
  if (filters.state) params.set('state', filters.state);
  if (filters.quickFilter) params.set('quickFilter', filters.quickFilter);
  if (filters.bgnde) params.set('bgnde', filters.bgnde);
  if (filters.endde) params.set('endde', filters.endde);
  if (filters.upr_cd) params.set('upr_cd', filters.upr_cd);
  if (filters.orgNm?.trim()) params.set('orgNm', filters.orgNm.trim());
  if (filters.sortOrder === 'rescue') params.set('sort', 'rescue');
  if (listQuickFilter) params.set('listQuick', listQuickFilter);

  return params;
}

function replaceListingUrl(filters: AnimalFilterState, quick: ListQuickFilterId | null) {
  const url = new URL(window.location.href);
  for (const key of ['q', 'sex', 'upkind', 'neuter', 'state', 'quickFilter', 'bgnde', 'endde', 'upr_cd', 'orgNm', 'org_nm', 'sort', 'listQuick']) {
    url.searchParams.delete(key);
  }
  createFilterSearchParams(filters, quick).forEach((value, key) => url.searchParams.set(key, value));
  if (url.href !== window.location.href) window.history.replaceState(null, '', url);
  return url.searchParams.toString();
}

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

export default function ShelterPostsClient({
  initialData,
  initialFilters,
  initialListQuickFilter,
}: ShelterPostsClientProps) {
  const { searchWithFile, searchError: imageSearchError, dailyAiUsed, dailyLimit } = useSearchAnimal();
  const { user } = useAuth();
  const userId = user?.uid;
  const { isEnglish } = useLanguage();
  const searchParams = useSearchParams();
  const cacheReadRef = useRef(false);
  const appliedUrl = useRef<string | null>(null);
  const [shelterAnimalData, setShelterAnimalData] = useState<ShelterAnimalItem[]>(
    initialData.items
  );
  const activeRequest = useRef<AbortController | null>(null);
  const [request, setRequest] = useState<{ kind: 'list' | 'text' | 'image'; pending: boolean }>({ kind: 'list', pending: false });
  const loading = request.pending;
  const textSearchLoading = request.kind === 'text' && loading;
  const [failedPage, setFailedPage] = useState<number | null>(null);
  const [pageNo, setPageNo] = useState(1);
  const [hasMore, setHasMore] = useState(initialData.hasMore);
  const [totalCount, setTotalCount] = useState(initialData.totalCount);
  const [pageSize, setPageSize] = useState(50);
  const pageSizeRef = useRef(50);
  /** 기본 축종: 강아지(개) */
  const [filters, setFilters] = useState<AnimalFilterState>(initialFilters);
  const filtersRef = useRef<AnimalFilterState>(filters);
  const [listQuickFilter, setListQuickFilter] = useState<ListQuickFilterId | null>(initialListQuickFilter);
  const listQuickFilterRef = useRef<ListQuickFilterId | null>(initialListQuickFilter);
  const lastCompletedView = useRef<ShelterListCache | null>(null);
  const [restoredScrollY, setRestoredScrollY] = useState<number | null>(null);
  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const [imageSearchActive, setImageSearchActive] = useState(false);
  const imageSearchActiveRef = useRef(false);
  const [aiSearchMode, setAiSearchMode] = useState<'text' | 'image' | null>(null);
  const aiSearchModeRef = useRef<'text' | 'image' | null>(null);
  const aiSearchResultsRef = useRef<ShelterAnimalItem[]>([]);
  const [textSearchError, setTextSearchError] = useState<string | null>(null);
  const [textSearchRemaining, setTextSearchRemaining] = useState<number | null>(null);

  useEffect(() => {
    setTextSearchRemaining(userId ? 30 : 2);
  }, [userId]);

  useEffect(() => {
    trackEvent('view_animal_list', {
      result_count: initialData.items.length,
      animal_type: initialFilters.upKindCd ?? undefined,
    });
  }, [initialData.items.length, initialFilters.upKindCd]);

  const beginRequest = useCallback((kind: 'list' | 'text' | 'image') => {
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    setRequest({ kind, pending: true });
    setFailedPage(null);
    setTextSearchError(null);
    return controller.signal;
  }, []);

  const finishRequest = useCallback((signal: AbortSignal) => {
    if (signal.aborted) return;
    activeRequest.current = null;
    setRequest((current) => ({ ...current, pending: false }));
  }, []);

  useEffect(() => () => activeRequest.current?.abort(), []);

  const loadPage = useCallback(async (page: number, scroll = false) => {
    const signal = beginRequest('list');
    const size = pageSizeRef.current;
    const selected = filtersRef.current;
    const quick = listQuickFilterRef.current;
    if (page === 1) {
      setPageNo(1);
      setShelterAnimalData([]);
    }
    try {
      const result = await fetchShelterAnimalData(page, selected, quick === 'noticeEnding' ? quick : undefined, size, signal);
      if (signal.aborted) return;
      setShelterAnimalData(dedupeShelterAnimals(applyListQuickFilter(result.items, quick)));
      setTotalCount(result.totalCount);
      setHasMore(result.hasMore);
      setPageNo(page);
      if (scroll) window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      if (signal.aborted) return;
      console.error('입양 공고 조회 실패:', error);
      setFailedPage(page);
    } finally {
      finishRequest(signal);
    }
  }, [beginRequest, finishRequest]);

  useEffect(() => {
    if (cacheReadRef.current) return;
    cacheReadRef.current = true;
    const cache = readShelterListCache(searchParams.toString());
    if (!cache) return;

    appliedUrl.current = searchParams.toString();
    lastCompletedView.current = cache;
    filtersRef.current = cache.filters;
    listQuickFilterRef.current = cache.listQuickFilter;
    imageSearchActiveRef.current = cache.imageSearchActive;
    aiSearchResultsRef.current = cache.imageSearchActive ? cache.unfilteredResults ?? cache.items : [];
    setImageSearchActive(cache.imageSearchActive);
    const restoredAiMode = cache.imageSearchActive
      ? cache.aiMode ?? (cache.filters.searchQuery ? 'text' : 'image')
      : null;
    aiSearchModeRef.current = restoredAiMode;
    setAiSearchMode(restoredAiMode);
    setShelterAnimalData(cache.items);
    setFilters(cache.filters);
    setListQuickFilter(cache.listQuickFilter);
    setPageNo(cache.pageNo);
    setHasMore(cache.hasMore);
    setTotalCount(cache.totalCount);
    pageSizeRef.current = cache.pageSize;
    setPageSize(cache.pageSize);
    setRestoredScrollY(cache.scrollY);
  }, [searchParams]);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 639px)');
    const applyPageSize = () => {
      if (request.pending && request.kind !== 'list') return;
      const nextPageSize = media.matches ? 10 : 50;
      if (pageSizeRef.current === nextPageSize && !activeRequest.current?.signal.aborted) return;
      pageSizeRef.current = nextPageSize;
      setPageSize(nextPageSize);
      if (imageSearchActiveRef.current) return;
      void loadPage(1);
    };

    applyPageSize();
    media.addEventListener('change', applyPageSize);
    return () => media.removeEventListener('change', applyPageSize);
  }, [loadPage, request.pending, request.kind]);

  useEffect(() => {
    if (loading || activeRequest.current || failedPage !== null || filters !== filtersRef.current || pageSize !== pageSizeRef.current) return;
    const cache: ShelterListCache = {
      version: 7, savedAt: Date.now(), query: window.location.search.slice(1), items: shelterAnimalData,
      filters, listQuickFilter, pageNo, hasMore, totalCount, pageSize, scrollY: window.scrollY, imageSearchActive,
      aiMode: aiSearchModeRef.current ?? undefined,
      unfilteredResults: imageSearchActive && aiSearchResultsRef.current.length > shelterAnimalData.length
        ? aiSearchResultsRef.current : undefined,
    };
    lastCompletedView.current = cache;
    writeShelterListCache(cache);
  }, [loading, failedPage, shelterAnimalData, filters, listQuickFilter, pageNo, hasMore, totalCount, pageSize, imageSearchActive]);

  useEffect(() => {
    const saveScroll = () => {
      const cache = lastCompletedView.current;
      if (cache && !activeRequest.current) writeShelterListCache({ ...cache, scrollY: window.scrollY });
    };
    window.addEventListener('pagehide', saveScroll);
    return () => {
      window.removeEventListener('pagehide', saveScroll);
      saveScroll();
    };
  }, []);

  useEffect(() => {
    if (!restoredScrollY || restoredScrollY <= 0) return;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => window.scrollTo({ top: restoredScrollY, behavior: 'auto' }));
    });
    return () => cancelAnimationFrame(frame);
  }, [restoredScrollY]);

  const handleFilterChange = useCallback((
    next: AnimalFilterState,
    syncUrl = true,
    quick = listQuickFilterRef.current,
  ) => {
    imageSearchActiveRef.current = false;
    aiSearchModeRef.current = null;
    setImageSearchActive(false);
    setAiSearchMode(null);
    filtersRef.current = next;
    setFilters(next);
    listQuickFilterRef.current = quick;
    setListQuickFilter(quick);
    if (syncUrl) appliedUrl.current = replaceListingUrl(next, quick);
    void loadPage(1);
  }, [loadPage]);

  const handleRemoveFilterSummary = useCallback(
    (removeKey: FilterSummaryRemoveKey) => {
      const base = filtersRef.current;
      const next: AnimalFilterState = { ...base };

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
    },
    [handleFilterChange],
  );

  const handleImageSearch = useCallback(async (file: File): Promise<boolean> => {
    const sidoCd = filtersRef.current.upr_cd ??
      sidoLocation.items.find((item) => item.SIDO_NAME === filtersRef.current.orgNm)?.SIDO_CD ??
      null;
    const signal = beginRequest('image');
    try {
      const matches = await searchWithFile(file, { sidoCd, petType: '' }, signal);
      if (!matches || signal.aborted) return false;

      const animals = matches
        .map(similarMatchToShelterAnimal)
        .filter((animal): animal is ShelterAnimalItem => animal !== null);
      aiSearchResultsRef.current = dedupeShelterAnimals(animals);
      imageSearchActiveRef.current = true;
      setImageSearchActive(true);
      aiSearchModeRef.current = 'image';
      setAiSearchMode('image');
      listQuickFilterRef.current = null;
      setListQuickFilter(null);
      setShelterAnimalData(filterAiAnimals(aiSearchResultsRef.current, filtersRef.current, 'image'));
      setPageNo(1);
      setHasMore(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return true;
    } finally {
      finishRequest(signal);
    }
  }, [beginRequest, finishRequest, searchWithFile]);

  const handleTextSearch = useCallback(async (query: string): Promise<void> => {
    const normalizedQuery = query.trim();
    if (!normalizedQuery || textSearchLoading) return;

    const signal = beginRequest('text');
    try {
      const currentFilters = filtersRef.current;
      const region = currentFilters.orgNm?.trim() ||
        sidoLocation.items.find((item) => item.SIDO_CD === currentFilters.upr_cd)?.SIDO_NAME;
      const upKindCd = currentFilters.upKindCd === '417000' || currentFilters.upKindCd === '422400'
        ? currentFilters.upKindCd
        : undefined;
      const textResult = await searchShelterAnimalsByText(normalizedQuery, 24, {
        upKindCd,
        region: region || undefined,
      }, signal);
      if (signal.aborted) return;
      const animals = textResult.items;
      if (textResult.usage) setTextSearchRemaining(textResult.usage.remaining);
      const nextFilters = { ...filtersRef.current, searchQuery: normalizedQuery };
      filtersRef.current = nextFilters;
      setFilters(nextFilters);
      imageSearchActiveRef.current = true;
      setImageSearchActive(true);
      aiSearchModeRef.current = 'text';
      setAiSearchMode('text');
      listQuickFilterRef.current = null;
      setListQuickFilter(null);
      aiSearchResultsRef.current = dedupeShelterAnimals(animals);
      setShelterAnimalData(filterAiAnimals(aiSearchResultsRef.current, nextFilters, 'text'));
      setPageNo(1);
      setHasMore(false);
      trackEvent('search_animal_text', {
        result_count: animals.length,
        query_length: normalizedQuery.length,
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      if (signal.aborted) return;
      if (error instanceof TextSearchError && error.status === 429) {
        setTextSearchError(isEnglish
          ? 'You have reached today’s search limit. Sign in for up to 30 searches per day.'
          : '오늘의 검색 횟수를 모두 사용했습니다. 로그인하면 하루 30회까지 검색할 수 있어요.');
      } else {
        setTextSearchError(error instanceof Error && error.message
          ? error.message
          : (isEnglish ? 'Could not read the search results. Try again.' : '검색 결과를 읽지 못했습니다. 다시 시도해주세요.'));
      }
    } finally {
      finishRequest(signal);
    }
  }, [beginRequest, finishRequest, isEnglish, textSearchLoading]);

  const handleAiFilterChange = useCallback((newFilters: AnimalFilterState) => {
    const mode = aiSearchModeRef.current ?? 'text';
    const nextFilters = {
      ...filtersRef.current,
      ...(mode === 'text' ? { upKindCd: newFilters.upKindCd } : { sexCd: newFilters.sexCd }),
      upr_cd: newFilters.upr_cd,
      orgNm: newFilters.orgNm,
    };
    filtersRef.current = nextFilters;
    setFilters(nextFilters);
    setShelterAnimalData(filterAiAnimals(aiSearchResultsRef.current, nextFilters, mode));
    setPageNo(1);
    setHasMore(false);
  }, []);

  const handleResetImageSearch = () => {
    aiSearchResultsRef.current = [];
    setFilterModalOpen(false);
    handleFilterChange({ ...filtersRef.current, searchQuery: '' }, true, null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    const query = searchParams.toString();
    if (appliedUrl.current === query) return;
    appliedUrl.current = query;
    const values: ShelterSearchParams = {};
    searchParams.forEach((value, key) => { values[key] ??= value; });
    const next = parseShelterUrlFilters(values);
    const current = createFilterSearchParams(filtersRef.current, listQuickFilterRef.current);
    if (current.toString() !== createFilterSearchParams(next.filters, next.listQuickFilter).toString()) {
      handleFilterChange(next.filters, false, next.listQuickFilter);
    }
  }, [handleFilterChange, searchParams]);

  const handlePageChange = (nextPage: number) => {
    if (nextPage < 1 || nextPage === pageNo || activeRequest.current) return;
    void loadPage(nextPage, true);
  };

  const searchError = request.kind === 'image' ? imageSearchError : textSearchError;
  const filterSummaryRows = useMemo(() => buildFilterSummaryRows(filters), [filters]);
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  return (
    <div className="mx-auto w-full min-w-0 max-w-7xl pb-4 sm:pb-5">
      <div className="flex flex-col pt-4 sm:pt-5">
        <div className="flex min-w-0 w-full flex-1 flex-col items-stretch gap-2 sm:gap-2.5">
          <AnimalFilterHeader
            filters={filters}
            onFilterChange={handleFilterChange}
            onImageSearch={handleImageSearch}
            onTextSearch={handleTextSearch}
            textSearchLoading={textSearchLoading}
            textSearchRemaining={textSearchRemaining}
            imageSearchRemaining={user ? Math.max(0, dailyLimit - (dailyAiUsed ?? 0)) : 0}
            showFilters={false}
          />
          {searchError && (
            <p className="mx-auto w-full max-w-2xl text-center text-sm font-medium text-red-600">
              {searchError}
            </p>
          )}
          {/* 입양 공고: 제목·설명·적용 필터 칩 아래에 빠른 선택 뱃지 */}
          <div className="flex w-full flex-col gap-2 px-0 pb-1 pt-0 sm:pb-4 sm:pt-7">
            <div className="flex w-full flex-row items-start justify-between gap-2 sm:items-center">
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                <div className="relative shrink-0">
                  {imageSearchActive ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleResetImageSearch()}
                        className={listingToolbarButtonClass}
                      >
                        <MdRefresh className="h-4 w-4" aria-hidden />
                        <span>{isEnglish ? 'Reset results' : '결과 초기화'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setFilterModalOpen((open) => !open)}
                        className={listingToolbarButtonClass}
                        aria-controls="shelter-list-filters"
                        aria-expanded={filterModalOpen}
                      >
                        <MdTune className="h-4 w-4" aria-hidden />
                        <span>{isEnglish ? 'Filters' : '필터'}</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setFilterModalOpen((open) => !open)}
                      className={listingToolbarButtonClass}
                      aria-controls="shelter-list-filters"
                      aria-expanded={filterModalOpen}
                    >
                      <MdTune className="h-4 w-4" aria-hidden />
                      <span>{isEnglish ? 'Filters' : '필터'}</span>
                    </button>
                  )}
                </div>
                <div
                  id="shelter-list-filters"
                  inert={!filterModalOpen}
                  aria-hidden={!filterModalOpen}
                  className={`relative basis-full transition-[max-height,max-width,opacity,translate] motion-reduce:transition-none duration-300 ease-in-out md:basis-auto ${filterModalOpen
                    ? 'z-[210] max-h-40 translate-y-0 overflow-visible opacity-100 md:max-h-none md:max-w-[48rem] md:translate-x-0 md:translate-y-0'
                    : 'pointer-events-none max-h-0 -translate-y-2 overflow-hidden opacity-0 md:max-h-none md:max-w-0 md:-translate-x-2 md:translate-y-0'
                    }`}
                >
                  {filterModalOpen && <div className={`w-full md:w-max ${imageSearchActive ? 'md:max-w-sm' : 'md:max-w-[48rem]'}`}>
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
                  </div>}
                </div>
                {filterSummaryRows.length > 0 && (
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5" role="group" aria-label={isEnglish ? 'Applied filters' : '적용된 필터'}>
                    {filterSummaryRows.map((row) => {
                      const chipClass =
                        'inline-flex h-9 max-w-full items-center gap-1.5 rounded-lg border-0 bg-primary1 px-3 text-sm font-medium text-white transition-colors hover:bg-primary2 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary1/30';
                      if (row.variant === 'quick') {
                        const Icon = QUICK_FILTER_ICONS[row.quick];
                        const koreanLabel = QUICK_FILTER_LABEL[row.quick];
                        const label = isEnglish ? ENGLISH_FILTER_LABEL[koreanLabel] || koreanLabel : koreanLabel;
                        return (
                          <button key={row.key} type="button" className={chipClass} aria-label={isEnglish ? `Remove ${label} filter` : `${label} 필터 제거`} onClick={() => handleRemoveFilterSummary(row.removeKey)}>
                            <Icon className="h-3.5 w-3.5 shrink-0 opacity-90" aria-hidden />
                            <span className="truncate">{label}</span>
                            <MdClose className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden />
                          </button>
                        );
                      }
                      return (
                        <button key={row.key} type="button" className={chipClass} aria-label={isEnglish ? `Remove ${ENGLISH_FILTER_LABEL[row.text] || row.text} filter` : `${row.text} 필터 제거`} onClick={() => handleRemoveFilterSummary(row.removeKey)}>
                          <span className="truncate">{isEnglish ? ENGLISH_FILTER_LABEL[row.text] || row.text : row.text}</span>
                          <MdClose className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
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
          </div>

          {failedPage !== null ? (
            <div className="py-12 text-center text-sm">
              <p role="alert">{isEnglish ? 'Could not load adoption listings.' : '입양 공고를 불러오지 못했습니다.'}</p>
              <button type="button" className="mt-3 font-semibold text-primary1" onClick={() => void loadPage(failedPage, failedPage > 1)}>
                {isEnglish ? 'Try again' : '다시 불러오기'}
              </button>
            </div>
          ) : shelterAnimalData.length === 0 && !loading && !hasMore && pageNo === 1 ? (
            <div className="my-4 rounded-[20px] border border-dashed border-[#d9d0cb] bg-white/70 px-6 py-16 text-center text-[#817873] sm:py-20">
              {isEnglish ? 'No shelter animals found.' : '유기동물 데이터가 없습니다.'}
            </div>
          ) : (
            <>
              <div className="mx-auto w-full min-w-0 ">
                {loading && shelterAnimalData.length === 0 ? (
                  <ul
                    className="grid grid-cols-2 justify-items-stretch gap-2 sm:gap-4 lg:grid-cols-4"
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
                    className="grid grid-cols-2 justify-items-stretch gap-2 sm:gap-4 lg:grid-cols-4"
                    aria-label={isEnglish ? 'Adoption listings' : '입양 공고 목록'}
                  >
                    {shelterAnimalData.map((item, index) => (
                      <li key={item.id || `${item.desertionNo ?? ''}:${item.noticeNo ?? ''}`} className="min-w-0">
                        <AbandonedCard shelterAnimal={item} priority={index === 0} aiResult={imageSearchActive} />
                      </li>
                    ))}
                  </ul>
                ) : !loading ? (
                  <div className="flex flex-col items-center gap-3 py-10 text-center text-sm text-gray-600 sm:py-14">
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
        </div>
      </div>
    </div>
  );
}
