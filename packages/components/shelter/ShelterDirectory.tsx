'use client';

import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { MdChevronLeft, MdChevronRight, MdLocationOn, MdMyLocation, MdSearch } from 'react-icons/md';
import type { ShelterInfoItem } from '@/packages/type/shelterTyps';
import { useLanguage } from '@/lib/i18n/language';
import { sidoLocation } from '@/static/data/sidoLocation';
import { createShelterSlug } from '@/lib/shelter/shelterSlug';

interface ShelterInfoResponse {
  response?: {
    body?: {
      items?: { item?: ShelterInfoItem[] };
      totalCount?: number;
    };
  };
  error?: string;
  districts?: string[];
}

const PAGE_SIZE = 20;
const DEFAULT_LOCATION = { lat: 37.4, lng: 127.08 };

function shortSidoName(name: string): string {
  return name.replace(/(특별자치도|특별자치시|특별시|광역시)$/, '');
}
const SHELTER_DIRECTORY_CACHE_KEY = 'matchichi:shelter-directory-state';
const SHELTER_DIRECTORY_RETURN_KEY = 'matchichi:returning-from-shelter-detail';

interface ShelterDirectoryCache {
  query: string;
  appliedQuery: string;
  region: string;
  district: string;
  districts: string[];
  protectedStatus: string;
  items: ShelterInfoItem[];
  page: number;
  totalCount: number;
  location: { lat: number; lng: number };
  scrollY: number;
}

const LEGACY_SIDO_NAMES: Record<string, string> = {
  강원도: '강원특별자치도',
  전라북도: '전북특별자치도',
};

function getShelterSidoCode(item: ShelterInfoItem | undefined): string {
  if (!item) return '';
  const address = (item.careAddr || item.jibunAddr || item.orgNm || '').trim();
  const firstPart = address.split(/\s+/)[0] || '';
  const normalizedName = LEGACY_SIDO_NAMES[firstPart] || firstPart;
  return sidoLocation.items.find((sido) => sido.SIDO_NAME === normalizedName)?.SIDO_CD || '';
}

export default function ShelterDirectory() {
  const { t } = useLanguage();
  const [query, setQuery] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [region, setRegion] = useState('');
  const [district, setDistrict] = useState('');
  const [districts, setDistricts] = useState<string[]>([]);
  const locationRef = useRef(DEFAULT_LOCATION);
  const [locating, setLocating] = useState(false);
  const [protectedStatus, setProtectedStatus] = useState('');
  const [items, setItems] = useState<ShelterInfoItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const initializedRef = useRef(false);
  const searchRequest = useRef<AbortController | null>(null);
  const districtRequest = useRef<AbortController | null>(null);

  const startSearch = useCallback(() => {
    searchRequest.current?.abort();
    searchRequest.current = new AbortController();
    setLocating(false);
    return searchRequest.current.signal;
  }, []);

  const load = useCallback(async (nextPage: number, keyword: string, uprCd: string, districtName: string, status: string, currentLocation = locationRef.current, signal = startSearch()) => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ pageNo: String(nextPage), numOfRows: String(PAGE_SIZE) });
      if (keyword) params.set('q', keyword);
      if (uprCd) params.set('upr_cd', uprCd);
      if (districtName) params.set('district', districtName);
      if (status) params.set('protected_status', status);
      params.set('lat', String(currentLocation.lat));
      params.set('lng', String(currentLocation.lng));
      const response = await fetch(`/api/shelter-info?${params}`, { cache: 'no-store', signal });
      if (!response.ok) {
        const body = await response.json().catch(() => null) as ShelterInfoResponse | null;
        throw new Error(body?.error || t('보호소를 불러오지 못했습니다.', 'Could not load shelters.'));
      }
      const body = await response.json() as ShelterInfoResponse;
      if (signal.aborted) return;
      setItems(body.response?.body?.items?.item ?? []);
      setTotalCount(body.response?.body?.totalCount ?? 0);
      setPage(nextPage);
    } catch (loadError) {
      if (signal.aborted) return;
      setItems([]);
      setTotalCount(0);
      setError(loadError instanceof Error ? loadError.message : t('보호소를 불러오지 못했습니다.', 'Could not load shelters.'));
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [startSearch, t]);

  useEffect(() => () => {
    searchRequest.current?.abort();
    districtRequest.current?.abort();
  }, []);

  useEffect(() => {
    if (initializedRef.current && !searchRequest.current?.signal.aborted) return;
    initializedRef.current = true;
    try {
      const raw = sessionStorage.getItem(SHELTER_DIRECTORY_CACHE_KEY);
      const cache = raw ? JSON.parse(raw) as ShelterDirectoryCache : null;
      if (cache) {
        const shouldRestoreScroll = sessionStorage.getItem(SHELTER_DIRECTORY_RETURN_KEY) === '1';
        sessionStorage.removeItem(SHELTER_DIRECTORY_CACHE_KEY);
        sessionStorage.removeItem(SHELTER_DIRECTORY_RETURN_KEY);
        setQuery(cache.query);
        setAppliedQuery(cache.appliedQuery);
        setRegion(cache.region);
        setDistrict(cache.district);
        setDistricts(cache.districts);
        setProtectedStatus(cache.protectedStatus);
        setItems(cache.items);
        setPage(cache.page);
        setTotalCount(cache.totalCount);
        locationRef.current = cache.location;
        setLoading(false);
        if (shouldRestoreScroll) {
          requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo({ top: cache.scrollY, behavior: 'auto' })));
        }
        return;
      }
    } catch {
      sessionStorage.removeItem(SHELTER_DIRECTORY_CACHE_KEY);
    }
    void load(1, '', '', '', '', DEFAULT_LOCATION);
  }, [load]);

  const persistDirectoryState = () => {
    const cache: ShelterDirectoryCache = {
      query, appliedQuery, region, district, districts, protectedStatus,
      items, page, totalCount, location: locationRef.current, scrollY: window.scrollY,
    };
    sessionStorage.setItem(SHELTER_DIRECTORY_CACHE_KEY, JSON.stringify(cache));
    sessionStorage.setItem(SHELTER_DIRECTORY_RETURN_KEY, '1');
    sessionStorage.setItem('matchichi:adoption-search-mode', 'shelters');
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const keyword = query.trim();
    setAppliedQuery(keyword);
    void load(1, keyword, region, district, protectedStatus);
  };
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  const changeRegion = (code: string) => {
    districtRequest.current?.abort();
    setRegion(code);
    setDistrict('');
    setDistricts([]);
    if (!code) return;
    const controller = new AbortController();
    districtRequest.current = controller;
    void fetch(`/api/shelter-info?districts=1&upr_cd=${encodeURIComponent(code)}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) return;
        const body = await response.json() as ShelterInfoResponse;
        if (!controller.signal.aborted) setDistricts(body.districts ?? []);
      })
      .catch(() => { /* 시군구 조회 실패 시 시도 단위 결과를 유지한다. */ });
  };

  const selectNearbyRegion = async (currentLocation: { lat: number; lng: number }, signal: AbortSignal) => {
    const params = new URLSearchParams({
      pageNo: '1',
      numOfRows: '1',
      lat: String(currentLocation.lat),
      lng: String(currentLocation.lng),
    });
    const response = await fetch(`/api/shelter-info?${params}`, { cache: 'no-store', signal });
    if (!response.ok) return '';
    const body = await response.json().catch(() => null) as ShelterInfoResponse | null;
    const nearbyShelter = body?.response?.body?.items?.item?.[0];
    return getShelterSidoCode(nearbyShelter);
  };

  return (
    <section className="w-full py-[var(--section-gap)]">
      <h2 className="type-h1 mb-4">{t('보호소 조회', 'Find a shelter')}</h2>
      <div className="flex flex-col gap-4">
        <form onSubmit={submit} className="search-field max-w-xl">
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('보호소명 또는 주소를 검색해보세요', 'Search by shelter name or address')} aria-label={t('보호소명 또는 주소', 'Shelter name or address')} />
          <button type="submit" className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-primary-ink transition hover:bg-primary-soft" aria-label={t('보호소 검색', 'Search shelters')}><MdSearch className="h-5 w-5" /></button>
        </form>
        <div className="flex w-full flex-col items-stretch gap-3">
          <div className="flex flex-wrap gap-2" aria-label={t('시도 선택', 'Select province')}>
            {[{ SIDO_CD: '', SIDO_NAME: t('전국', 'All Korea') }, ...sidoLocation.items].map((sido) => {
              const selected = region === sido.SIDO_CD;
              return <button key={sido.SIDO_CD || 'all'} type="button" aria-pressed={selected} onClick={() => {
                changeRegion(sido.SIDO_CD);
                void load(1, appliedQuery, sido.SIDO_CD, '', protectedStatus);
              }} className="ui-pill">{sido.SIDO_CD ? shortSidoName(sido.SIDO_NAME) : sido.SIDO_NAME}</button>;
            })}
          </div>
          {region && districts.length > 0 && <div className="flex flex-wrap gap-2 rounded-xl bg-primary-soft/50 p-3" aria-label={t('시군구 선택', 'Select district')}>
            {[t('전체', 'All'), ...districts].map((name, index) => {
              const value = index === 0 ? '' : name;
              const selected = district === value;
              return <button key={value || 'all-districts'} type="button" aria-pressed={selected} onClick={() => {
                setDistrict(value);
                void load(1, appliedQuery, region, value, protectedStatus);
              }} className={`rounded-full px-2.5 py-1 text-xs font-semibold transition sm:px-3 sm:py-1.5 sm:text-sm ${selected ? 'bg-primary-soft text-primary-ink' : 'text-text2 hover:bg-surface-muted'}`}>{name}</button>;
            })}
          </div>}
        </div>
      </div>

      <div className="mt-5 flex flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
      <div className="ui-segmented self-start" role="group" aria-label={t('보호 동물 유무', 'Animals in care')}>
        {[
          { value: '', label: t('전체', 'All') },
          { value: 'yes', label: t('보호동물 있음', 'In care') },
          { value: 'no', label: t('보호동물 없음', 'None') },
        ].map((option) => (
          <button
            key={option.value || 'all'}
            type="button"
            aria-pressed={protectedStatus === option.value}
            onClick={() => {
              setProtectedStatus(option.value);
              void load(1, appliedQuery, region, district, option.value);
            }}
            className="min-h-8"
          >
            {option.label}
          </button>
        ))}
      </div>
      <button
        type="button"
        disabled={locating}
        onClick={() => {
          if (!navigator.geolocation) {
            changeRegion('');
            void load(1, appliedQuery, '', '', protectedStatus);
            return;
          }
          const signal = startSearch();
          setLocating(true);
          navigator.geolocation.getCurrentPosition(
            async (position) => {
              if (signal.aborted) return;
              const nextLocation = { lat: position.coords.latitude, lng: position.coords.longitude };
              const nearbyRegion = await selectNearbyRegion(nextLocation, signal).catch(() => '');
              if (signal.aborted) return;
              locationRef.current = nextLocation;
              changeRegion(nearbyRegion);
              await load(1, appliedQuery, nearbyRegion, '', protectedStatus, nextLocation, signal);
              if (!signal.aborted) setLocating(false);
            },
            async () => {
              if (signal.aborted) return;
              changeRegion('');
              await load(1, appliedQuery, '', '', protectedStatus, locationRef.current, signal);
              if (!signal.aborted) setLocating(false);
            },
            { enableHighAccuracy: true, timeout: 10000 },
          );
        }}
        className="inline-flex h-10 w-full shrink-0 items-center justify-center gap-1.5 rounded-xl bg-white px-3 text-xs font-bold text-text2 transition hover:bg-primary-soft hover:text-primary-ink disabled:opacity-50 sm:w-auto sm:text-sm"
      >
        <MdMyLocation className={`h-4 w-4 text-primary-ink ${locating ? 'animate-pulse' : ''}`} aria-hidden />
        {locating ? t('위치 확인 중', 'Locating') : t('내 주변 보호소 찾기', 'Find nearby shelters')}
      </button>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {loading ? Array.from({ length: 6 }).map((_, index) => <div key={index} className="h-36 animate-pulse rounded-2xl bg-surface-muted" />) : items.map((shelter) => {
          const address = shelter.careAddr || shelter.jibunAddr || '';
          return (
            <article key={shelter.id || shelter.careRegNo} className="relative flex min-w-0 flex-col rounded-2xl border border-border bg-white p-4 transition hover:border-primary1/40 hover:bg-surface-warm">
              {shelter.careRegNo && <Link href={`/shelters/${createShelterSlug(shelter.careNm, shelter.careRegNo)}`} onClick={persistDirectoryState} className="absolute inset-0 z-0 rounded-2xl" aria-label={t(`${shelter.careNm || '보호소'} 상세 정보`, `${shelter.careNm || 'Shelter'} details`)} />}
              <div className="flex min-w-0 items-center justify-between gap-3">
                <h2 className="min-w-0 truncate text-sm font-bold text-text1">{shelter.careNm || t('보호소명 미확인', 'Unknown shelter')}</h2>
                <span className="inline-flex shrink-0 items-center rounded-full bg-primary-soft px-2 py-1 text-xs font-bold text-primary-ink">
                  {t(
                    `보호중 ${shelter.protectedAnimalCount ?? 0}마리`,
                    `${shelter.protectedAnimalCount ?? 0} in care`,
                  )}
                </span>
              </div>
              {address && <p className="mt-3 flex min-w-0 items-start gap-1.5 text-xs leading-5 text-text2"><MdLocationOn className="mt-0.5 h-4 w-4 shrink-0 text-primary-ink" /><span>{address}</span></p>}
              {address && <div className="relative z-10 mt-auto flex flex-wrap gap-2 pt-4 text-xs font-semibold"><a href={`https://map.naver.com/p/search/${encodeURIComponent(address)}`} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-[#03c75a]/40 px-3 py-2 text-[#03a84d] hover:bg-[#03c75a]/5">{t('네이버 지도', 'Naver Maps')}</a><a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-[#4285f4]/40 px-3 py-2 text-[#3574d4] hover:bg-[#4285f4]/5">{t('구글 지도', 'Google Maps')}</a></div>}
            </article>
          );
        })}
      </div>
      {!loading && error && <p className="py-14 text-center text-sm text-alert-ink">{error}</p>}
      {!loading && !error && items.length === 0 && <p className="py-14 text-center text-sm text-text2">{appliedQuery ? t('검색된 보호소가 없습니다.', 'No shelters found.') : t('등록된 보호소가 없습니다.', 'No shelters available.')}</p>}
      {!loading && !error && totalPages > 1 && <nav className="mt-7 flex items-center justify-center gap-3" aria-label={t('보호소 페이지', 'Shelter pages')}><button type="button" disabled={page <= 1} onClick={() => void load(page - 1, appliedQuery, region, district, protectedStatus)} className="rounded-xl border border-border p-2 text-text2 hover:bg-primary-soft disabled:opacity-35" aria-label={t('이전 페이지', 'Previous page')}><MdChevronLeft className="h-5 w-5" /></button><span className="text-sm font-semibold text-text2">{page} / {totalPages}</span><button type="button" disabled={page >= totalPages} onClick={() => void load(page + 1, appliedQuery, region, district, protectedStatus)} className="rounded-xl border border-border p-2 text-text2 hover:bg-primary-soft disabled:opacity-35" aria-label={t('다음 페이지', 'Next page')}><MdChevronRight className="h-5 w-5" /></button></nav>}
    </section>
  );
}
