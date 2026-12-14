'use client';
import { useState, useEffect } from 'react';
import type { ReactNode } from 'react';
import {
  MdArrowDropDown,
  MdCheck,
} from 'react-icons/md';
import { RiResetLeftFill } from 'react-icons/ri';
import { getSidoDisplayName } from '@/packages/utils/locationUtils';
import type { QuickFilterKey, ShelterSortOrder } from '@/lib/client/shelter';
import { sidoLocation } from '@/static/data/sidoLocation';
import { useLanguage } from '@/lib/i18n/language';
import AnimalDateFilter from './AnimalDateFilter';
import AnimalSearchBar from './AnimalSearchBar';

interface SidoItem {
  SIDO_CD: string;
  SIDO_NAME: string;
}

const sexOptions = [
  { value: null, label: '전체' },
  { value: 'F', label: '여자' },
  { value: 'M', label: '남자' },
  { value: 'Q', label: '미상' },
];

const animalTypeOptions = [
  { value: '417000', label: '강아지', englishLabel: 'Dogs' },
  { value: '422400', label: '고양이', englishLabel: 'Cats' },
  { value: '429900', label: '기타', englishLabel: 'Other' },
] as const;

/** AnimalFilterHeader 전용 — 검색(더 높게) / 필터 pill(더 낮게) */
const filterRowClass =
  'mx-auto flex w-full max-w-3xl min-w-0 flex-col justify-center gap-2 sm:flex-row sm:flex-wrap sm:items-stretch';
const filterPillButtonClass =
  'flex w-full min-h-9 items-center justify-between gap-1.5 px-2.5 py-1 min-w-0 text-xs font-medium text-text1 bg-white border border-border rounded-lg hover:border-primary1/60 hover:bg-primary-soft transition-colors';
const filterPillLeadClass = 'flex items-center gap-1.5 min-w-0 sm:gap-2';
const filterChevronClass = 'h-4 w-4 shrink-0 transition-transform';
const filterDropdownRootClass = 'relative w-full min-w-0 sm:w-32';
const filterDropdownMenuBaseClass =
  'absolute left-0 top-full z-10 mt-2 min-w-0 w-full sm:min-w-[150px] overflow-hidden rounded-xl border border-border bg-white p-0 shadow-dropdown divide-y divide-border';
const filterDropdownMenuScrollableClass = `${filterDropdownMenuBaseClass} max-h-[min(60vh,22rem)] overflow-y-auto`;
const filterDropdownOptionClass =
  'flex min-h-10 cursor-pointer items-center gap-3 px-4 py-2 text-sm transition-colors';
const filterDropdownOptionSelectedClass = 'bg-primary-soft/60 font-semibold text-primary-ink';
const filterDropdownOptionIdleClass = 'bg-white text-text1 hover:bg-surface-muted';
const filterResetButtonClass =
  'w-full shrink-0 min-h-9 sm:w-auto sm:flex-none px-2.5 py-1 text-xs font-medium text-text1 border border-border bg-white flex items-center justify-center gap-1.5 hover:bg-surface-muted rounded-lg transition-colors';

function filterDropdownOptionStateClass(selected: boolean): string {
  return `${filterDropdownOptionClass} ${selected ? filterDropdownOptionSelectedClass : filterDropdownOptionIdleClass}`;
}

export interface AnimalFilterState {
  sortOrder: ShelterSortOrder;
  sexCd: string | null;
  state: string | null;
  upKindCd: string | null;
  neuterYn: string | null;
  quickFilter: QuickFilterKey | null;
  searchQuery: string;
  bgnde: string | null;
  endde: string | null;
  upr_cd: string | null;
  orgNm?: string | null;
}

export interface AnimalFilterHeaderProps {
  filters: AnimalFilterState;
  onFilterChange: (filters: AnimalFilterState) => void;
  onImageSearch: (file: File) => Promise<boolean>;
  onTextSearch?: (query: string) => Promise<void>;
  textSearchLoading?: boolean;
  quickFilters?: ReactNode;
  showSearch?: boolean;
  showFilters?: boolean;
  compactFilters?: boolean;
  panelFilters?: boolean;
  aiFilterMode?: 'text' | 'image';
  textSearchRemaining?: number | null;
  imageSearchRemaining?: number | null;
}

export default function AnimalFilterHeader({
  filters,
  onFilterChange,
  onImageSearch,
  onTextSearch,
  textSearchLoading = false,
  quickFilters,
  showSearch = true,
  showFilters = true,
  compactFilters = false,
  panelFilters = false,
  aiFilterMode,
  textSearchRemaining,
  imageSearchRemaining,
}: AnimalFilterHeaderProps) {
  const { isEnglish } = useLanguage();
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [dateResetCount, setDateResetCount] = useState(0);
  const [dateRangeOpen, setDateRangeOpen] = useState(false);
  const [sidoList, setSidoList] = useState<SidoItem[]>(sidoLocation.items);
  useEffect(() => {
    try {
      const raw = localStorage.getItem('sido_data');
      if (!raw) return;
      const parsed = JSON.parse(raw) as SidoItem[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        queueMicrotask(() => setSidoList(parsed));
      }
    } catch {
      // 저장소에 접근할 수 없으면 기본 시도 목록을 사용한다.
    }
  }, []);

  useEffect(() => {
    if (!openDropdown && !dateRangeOpen) return;
    const onDocMouseDown = (e: MouseEvent) => {
      const el = e.target as HTMLElement | null;
      if (!el?.closest('[data-filter-dropdown-root]')) {
        setOpenDropdown(null);
        setDateRangeOpen(false);
      }
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      const root = document.activeElement?.closest('[data-filter-dropdown-root]');
      root?.querySelector('button')?.focus();
      setOpenDropdown(null);
      setDateRangeOpen(false);
    };
    document.addEventListener('keydown', escape);
    document.addEventListener('mousedown', onDocMouseDown);
    return () => {
      document.removeEventListener('keydown', escape);
      document.removeEventListener('mousedown', onDocMouseDown);
    };
  }, [openDropdown, dateRangeOpen]);

  const handleFilterChange = (key: keyof AnimalFilterState, value: string | null) => {
    const newFilters = { ...filters, [key]: value };
    onFilterChange(newFilters);
    setOpenDropdown(null);
    setDateRangeOpen(false);
  };

  const handleRegionFilterChange = (sido: SidoItem | null) => {
    onFilterChange({
      ...filters,
      upr_cd: null,
      orgNm: sido?.SIDO_NAME ?? null,
    });
    setOpenDropdown(null);
    setDateRangeOpen(false);
  };

  const getSexFilterLabel = (): string => {
    const selected = sexOptions.find((opt) => opt.value === filters.sexCd);
    if (!isEnglish) return selected?.label || '전체';
    return ({ F: 'Female', M: 'Male', Q: 'Unknown' } as Record<string, string>)[filters.sexCd ?? ''] || 'All';
  };

  const getAnimalTypeLabel = (): string => {
    const selected = animalTypeOptions.find((option) => option.value === filters.upKindCd);
    if (!selected) return isEnglish ? 'Dogs' : '강아지';
    return isEnglish ? selected.englishLabel : selected.label;
  };

  const getRegionFilterLabel = (): string => {
    if (filters.orgNm?.trim()) return getSidoDisplayName(filters.orgNm.trim(), isEnglish);
    if (!filters.upr_cd) return isEnglish ? 'All Korea' : '전국';
    const hit = sidoList.find((s) => s.SIDO_CD === filters.upr_cd);
    return hit ? getSidoDisplayName(hit.SIDO_NAME, isEnglish) : (isEnglish ? 'All Korea' : '전국');
  };

  const hasSidoList = sidoList.length > 0;

  return (
    <div className="w-full">
      <div className="w-full">
        <div className="flex flex-col gap-2">
          {showSearch && <AnimalSearchBar
            filters={filters}
            onFilterChange={onFilterChange}
            onAnimalTypeChange={(code) => handleFilterChange('upKindCd', code)}
            onImageSearch={onImageSearch}
            onTextSearch={onTextSearch}
            textSearchLoading={textSearchLoading}
            textSearchRemaining={textSearchRemaining}
            imageSearchRemaining={imageSearchRemaining}
          />}
          {showSearch && quickFilters}

          {showFilters && <div className={`relative ${panelFilters ? 'grid w-full grid-cols-1 gap-2 sm:grid-cols-2 sm:[&>[data-filter-dropdown-root]]:!w-full' : compactFilters ? 'grid w-full grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:[&>[data-filter-dropdown-root]]:w-auto' : filterRowClass}`}>
            {aiFilterMode !== 'image' && <>
            {/* 축종 */}
            <div className={`${filterDropdownRootClass} ${openDropdown === 'upKindCd' ? 'z-[120]' : 'z-0'}`} data-filter-dropdown-root>
              <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={openDropdown === 'upKindCd'}
                onClick={() => {
                  setDateRangeOpen(false);
                  setOpenDropdown(openDropdown === 'upKindCd' ? null : 'upKindCd');
                }}
                className={filterPillButtonClass}
              >
                <span className={filterPillLeadClass}>
                  <span className="truncate">{getAnimalTypeLabel()}</span>
                </span>
                <MdArrowDropDown className={`${filterChevronClass} ${openDropdown === 'upKindCd' ? 'rotate-180' : ''}`} aria-hidden />
              </button>
              {openDropdown === 'upKindCd' && (
                <ul className={filterDropdownMenuBaseClass} role="listbox" aria-label={isEnglish ? 'Animal type' : '축종 목록'}>
                  {animalTypeOptions.map((option) => (
                    <li key={option.value} role="none">
                      <button
                        type="button"
                        role="option"
                        aria-selected={filters.upKindCd === option.value}
                        className={`${filterDropdownOptionStateClass(filters.upKindCd === option.value)} w-full text-left`}
                        onClick={() => handleFilterChange('upKindCd', option.value)}
                      >
                        <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${filters.upKindCd === option.value ? 'border-primary1 bg-primary1 text-text1' : 'border-border-strong bg-white'}`}>
                          {filters.upKindCd === option.value && <MdCheck className="h-3.5 w-3.5" aria-hidden />}
                        </span>
                        {isEnglish ? option.englishLabel : option.label}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            </>}

            {aiFilterMode !== 'text' && <>
            {/* 성별 */}
            <div className={`${filterDropdownRootClass} ${openDropdown === 'sexCd' ? 'z-[120]' : 'z-0'}`} data-filter-dropdown-root>
              <button
                type="button"
                onClick={() => {
                  setDateRangeOpen(false);
                  setOpenDropdown(openDropdown === 'sexCd' ? null : 'sexCd');
                }}
                className={filterPillButtonClass}
              >
                <span className={filterPillLeadClass}>
                  <span className="truncate">{getSexFilterLabel()}</span>
                </span>
                <MdArrowDropDown
                  className={`${filterChevronClass} ${openDropdown === 'sexCd' ? 'rotate-180' : ''}`}
                />
              </button>
              {openDropdown === 'sexCd' && (
                <ul className={filterDropdownMenuBaseClass}>
                  {sexOptions.map((option) => (
                    <li key={option.value || 'all'}>
                      <button
                        type="button"
                        className={`${filterDropdownOptionStateClass(filters.sexCd === option.value)} w-full text-left`}
                        onClick={() => handleFilterChange('sexCd', option.value)}
                      >
                        <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${filters.sexCd === option.value ? 'border-primary1 bg-primary1 text-text1' : 'border-border-strong bg-white'}`}>
                          {filters.sexCd === option.value && <MdCheck className="h-3.5 w-3.5" aria-hidden />}
                        </span>
                        {isEnglish ? ({ F: 'Female', M: 'Male', Q: 'Unknown' } as Record<string, string>)[option.value ?? ''] || 'All' : option.label}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            </>}

            {/* 지역 (시도) */}
            {hasSidoList && (
              <div className={`${filterDropdownRootClass} ${openDropdown === 'upr_cd' ? 'z-[120]' : 'z-0'}`} data-filter-dropdown-root>
                <button
                  type="button"
                  aria-haspopup="listbox"
                  aria-expanded={openDropdown === 'upr_cd'}
                  aria-label={`${isEnglish ? 'Region' : '지역'} · ${getRegionFilterLabel()}`}
                  onClick={() => {
                    setDateRangeOpen(false);
                    setOpenDropdown(openDropdown === 'upr_cd' ? null : 'upr_cd');
                  }}
                  className={filterPillButtonClass}
                >
                  <span className={filterPillLeadClass}>
                    <span className="truncate">{getRegionFilterLabel()}</span>
                  </span>
                  <MdArrowDropDown
                    className={`${filterChevronClass} ${openDropdown === 'upr_cd' ? 'rotate-180' : ''}`}
                    aria-hidden
                  />
                </button>
                {openDropdown === 'upr_cd' && (
                  <ul
                    className={filterDropdownMenuScrollableClass}
                    role="listbox"
                    aria-label={isEnglish ? 'Region list' : '시도 목록'}
                  >
                    <li role="none">
                      <button
                        type="button"
                        role="option"
                        aria-selected={!filters.upr_cd && !filters.orgNm}
                        className={`${filterDropdownOptionStateClass(!filters.upr_cd && !filters.orgNm)} w-full text-left`}
                        onClick={() => handleRegionFilterChange(null)}
                      >
                        <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${!filters.upr_cd && !filters.orgNm ? 'border-primary1 bg-primary1 text-text1' : 'border-border-strong bg-white'}`}>
                          {!filters.upr_cd && !filters.orgNm && <MdCheck className="h-3.5 w-3.5" aria-hidden />}
                        </span>
                        {isEnglish ? 'All Korea' : '전국'}
                      </button>
                    </li>
                    {sidoList.map((sido) => (
                      <li key={sido.SIDO_CD} role="none">
                        <button
                          type="button"
                          role="option"
                          aria-selected={filters.orgNm === sido.SIDO_NAME || filters.upr_cd === sido.SIDO_CD}
                          className={`${filterDropdownOptionStateClass(filters.orgNm === sido.SIDO_NAME || filters.upr_cd === sido.SIDO_CD)} w-full text-left`}
                          onClick={() => handleRegionFilterChange(sido)}
                        >
                          <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${filters.orgNm === sido.SIDO_NAME || filters.upr_cd === sido.SIDO_CD ? 'border-primary1 bg-primary1 text-text1' : 'border-border-strong bg-white'}`}>
                            {(filters.orgNm === sido.SIDO_NAME || filters.upr_cd === sido.SIDO_CD) && <MdCheck className="h-3.5 w-3.5" aria-hidden />}
                          </span>
                          {getSidoDisplayName(sido.SIDO_NAME, isEnglish)}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {!aiFilterMode && <>
            {/* 접수일: 한 컨트롤에서 from~to (팝오버) — 가로 2비율 */}
            <AnimalDateFilter
              key={`${filters.bgnde}-${filters.endde}-${dateResetCount}`}
              filters={filters}
              onFilterChange={onFilterChange}
              dateRangeOpen={dateRangeOpen}
              onOpenChange={(open) => { setOpenDropdown(null); setDateRangeOpen(open); }}
            />

            {/* 필터 초기화 */}
            {(filters.sexCd !== null || filters.state !== null || (filters.upKindCd !== null && filters.upKindCd !== '417000') || filters.neuterYn !== null || filters.quickFilter !== null || filters.searchQuery || filters.bgnde || filters.endde || filters.upr_cd || filters.orgNm) && (<>
              {compactFilters && <span className="h-0 basis-full sm:hidden" aria-hidden />}
              <button
                type="button"
                onClick={() => {
                  const resetFilters = { sortOrder: filters.sortOrder, sexCd: null, state: null, upKindCd: '417000', neuterYn: null, quickFilter: null, searchQuery: '', bgnde: null, endde: null, upr_cd: null, orgNm: null };
                  onFilterChange(resetFilters);
                  setDateResetCount((count) => count + 1);
                  setDateRangeOpen(false);
                }}
                className={filterResetButtonClass}
              >
                <RiResetLeftFill className="w-4 h-4 shrink-0" />
                {isEnglish ? 'Reset filters' : '필터 초기화'}
              </button>
            </>)}
            </>}
          </div>}
        </div>
      </div>
    </div>
  );
}
