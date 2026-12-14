import { useEffect, useState, useRef, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { ShelterAnimalItem } from '@/packages/type/postType';
import type { AnimalFilterState } from '@/packages/components/shelter/AnimalFilterHeader';
import { fetchShelterAnimalData, FetchShelterAnimalDataResult } from '@/lib/client/shelter';
import { applyListQuickFilter, type ListQuickFilterId } from '@/lib/shelter/listQuickFilter';
import { sidoLocation } from '@/static/data/sidoLocation';
import { useShelterSearchRequest } from '@/hooks/useShelterSearchRequest';
import { useSearchAnimal } from '@/hooks/useSearchAnimal';
import type { SimilarMatch } from '@/lib/search-animal/types';
import { useLanguage } from '@/lib/i18n/language';
import { parseShelterUrlFilters, type ShelterSearchParams } from '@/lib/shelter/urlFilters';
import { trackEvent } from '@/lib/analytics';
import { searchShelterAnimalsByText, TextSearchError } from '@/lib/client/textSearch';
import { useAuth } from '@/lib/supabase/auth';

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

export function useShelterListings({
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
  const {
    activeRequest, request, loading, textSearchLoading, failedPage, setFailedPage,
    textSearchError, setTextSearchError, beginRequest, finishRequest,
  } = useShelterSearchRequest();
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
  const [imageSearchActive, setImageSearchActive] = useState(false);
  const imageSearchActiveRef = useRef(false);
  const [aiSearchMode, setAiSearchMode] = useState<'text' | 'image' | null>(null);
  const aiSearchModeRef = useRef<'text' | 'image' | null>(null);
  const aiSearchResultsRef = useRef<ShelterAnimalItem[]>([]);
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
  }, [beginRequest, finishRequest, setFailedPage]);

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
  }, [activeRequest, loadPage, request.pending, request.kind]);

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
  }, [activeRequest, loading, failedPage, shelterAnimalData, filters, listQuickFilter, pageNo, hasMore, totalCount, pageSize, imageSearchActive]);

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
  }, [activeRequest]);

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

  const applyAiResults = useCallback((animals: ShelterAnimalItem[], selected: AnimalFilterState, mode: 'image' | 'text') => {
    aiSearchResultsRef.current = dedupeShelterAnimals(animals);
    imageSearchActiveRef.current = true;
    setImageSearchActive(true);
    aiSearchModeRef.current = mode;
    setAiSearchMode(mode);
    listQuickFilterRef.current = null;
    setListQuickFilter(null);
    setShelterAnimalData(filterAiAnimals(aiSearchResultsRef.current, selected, mode));
    setPageNo(1);
    setHasMore(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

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
      applyAiResults(animals, filtersRef.current, 'image');
      return true;
    } finally {
      finishRequest(signal);
    }
  }, [applyAiResults, beginRequest, finishRequest, searchWithFile]);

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
      applyAiResults(animals, nextFilters, 'text');
      trackEvent('search_animal_text', {
        result_count: animals.length,
        query_length: normalizedQuery.length,
      });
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
  }, [applyAiResults, beginRequest, finishRequest, isEnglish, setTextSearchError, textSearchLoading]);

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
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  return {
    totalCount,
    filters, handleFilterChange, handleImageSearch, handleTextSearch, textSearchLoading, textSearchRemaining,
    searchError, imageSearchActive, handleResetImageSearch, handleAiFilterChange, aiSearchMode,
    failedPage, loadPage, shelterAnimalData, loading, hasMore, pageNo, totalPages, handlePageChange,
    imageSearchRemaining: user ? Math.max(0, dailyLimit - (dailyAiUsed ?? 0)) : 0,
  };
}
