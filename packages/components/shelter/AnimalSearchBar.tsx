import { useState } from 'react';
import { MdSearch } from 'react-icons/md';
import { useLanguage } from '@/lib/i18n/language';
import ImageSearchButton from './ImageSearchButton';
import type { AnimalFilterHeaderProps } from './AnimalFilterHeader';

type SearchBarProps = Pick<AnimalFilterHeaderProps,
  'filters' | 'onFilterChange' | 'onImageSearch' | 'onTextSearch' | 'textSearchLoading' |
  'textSearchRemaining' | 'imageSearchRemaining'
> & { onAnimalTypeChange: (code: string) => void };

const categories = [
  { code: '417000', ko: '강아지', en: 'Dogs' },
  { code: '422400', ko: '고양이', en: 'Cats' },
  { code: '429900', ko: '기타 축종', en: 'Other animals' },
];

export default function AnimalSearchBar({
  filters, onFilterChange, onAnimalTypeChange, onImageSearch, onTextSearch,
  textSearchLoading, textSearchRemaining, imageSearchRemaining,
}: SearchBarProps) {
  const { isEnglish, t } = useLanguage();
  const [draft, setDraft] = useState({ applied: filters.searchQuery, text: filters.searchQuery });
  if (draft.applied !== filters.searchQuery) {
    setDraft({ applied: filters.searchQuery, text: filters.searchQuery });
  }
  const textQuery = draft.text;
  const [searchMode, setSearchMode] = useState<'general' | 'ai'>('general');

  const submitTextSearch = (event: React.FormEvent) => {
    event.preventDefault();
    const query = textQuery.trim();
    if (!query || textSearchLoading) return;
    if (searchMode === 'ai') {
      if (onTextSearch) void onTextSearch(query);
      return;
    }
    onFilterChange({ ...filters, searchQuery: query });
  };

  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={isEnglish ? 'Animal type' : '축종'}>
        {categories.map(({ code, ko, en }) => (
          <label key={code} className="relative cursor-pointer">
            <input type="radio" name="listing-category" className="peer absolute inset-0 z-10 size-full cursor-pointer opacity-0"
              checked={(filters.upKindCd || '417000') === code} onChange={() => onAnimalTypeChange(code)} />
            <span className="ui-pill peer-checked:bg-primary-soft peer-checked:text-primary-ink peer-checked:font-semibold peer-checked:inset-ring-1 peer-checked:inset-ring-primary2 peer-focus-visible:outline-2 peer-focus-visible:outline-primary-ink">{isEnglish ? en : ko}</span>
          </label>
        ))}
      </div>
      <form className="search-field md:max-w-[min(52%,38rem)]" onSubmit={submitTextSearch}>
        <div className="ui-segmented" role="group" aria-label={isEnglish ? 'Search mode' : '검색 모드'}>
          <button type="button" onClick={() => setSearchMode('general')} aria-pressed={searchMode === 'general'}>{isEnglish ? 'Basic' : '일반'}</button>
          <button type="button" onClick={() => setSearchMode('ai')} aria-pressed={searchMode === 'ai'}>AI</button>
        </div>
        <input
          type="text"
          value={textQuery}
          onChange={(event) => setDraft({ applied: filters.searchQuery, text: event.target.value })}
          placeholder={searchMode === 'ai'
            ? (t('AI로 검색해보세요', 'Search with AI'))
            : (t('품종, 보호소, 특징 검색', 'Breed, shelter or traits'))}
          aria-label={isEnglish ? 'Search listings' : '공고 검색어'}
        />
        <button type="submit" disabled={!textQuery.trim() || textSearchLoading} className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-transparent text-primary-ink transition hover:bg-primary-soft disabled:cursor-not-allowed disabled:opacity-45" aria-label={t('검색', 'Search')}><MdSearch className={`h-5 w-5 ${textSearchLoading ? 'animate-pulse' : ''}`} aria-hidden /></button>
        <ImageSearchButton onSearch={onImageSearch} />
      </form>
      {searchMode === 'ai' && (
        <p className="w-full text-right text-xs text-text2">
          {isEnglish
            ? `Text searches ${textSearchRemaining ?? '-'} left · Image searches ${imageSearchRemaining ?? '-'} left`
            : `텍스트 검색 ${textSearchRemaining ?? '-'}회 남음 · 사진 검색 ${imageSearchRemaining ?? '-'}회 남음`}
        </p>
      )}
    </div>
  );
}
