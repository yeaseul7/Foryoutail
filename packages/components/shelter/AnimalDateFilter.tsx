import { useState } from 'react';
import { MdArrowDropDown } from 'react-icons/md';
import { useLanguage } from '@/lib/i18n/language';
import type { AnimalFilterState } from './AnimalFilterHeader';

// 모바일에서는 필터 행 전체를 날짜 팝오버의 위치 기준으로 사용해 화면 밖으로
// 밀려나지 않게 하고, 데스크톱에서는 날짜 버튼을 기준으로 배치한다.
const filterDateFieldWrapClass = 'static w-full min-w-0 sm:relative sm:w-72';
const datePopoverInputClass = 'ui-input [color-scheme:light]';
const datePopoverLabelClass = 'mb-1.5 block text-xs font-semibold text-text2';

function dashYmdToDotLabel(isoDash: string): string | null {
  if (!isoDash || isoDash.length < 10) return null;
  const [y, m, d] = isoDash.split('-');
  if (!y || !m || !d) return null;
  return `${y}.${m}.${d}`;
}

function getDateRangeSummaryLabel(startDash: string, endDash: string): string {
  const a = dashYmdToDotLabel(startDash);
  const b = dashYmdToDotLabel(endDash);
  if (!a && !b) return '기간 선택';
  if (a && b) return `${a} ~ ${b}`;
  if (a) return `${a} ~ …`;
  return `… ~ ${b!}`;
}

function inputDate(value: string | null) {
  return value?.length === 8 ? `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6)}` : '';
}

interface DateFilterProps {
  filters: AnimalFilterState;
  onFilterChange: (filters: AnimalFilterState) => void;
  dateRangeOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function AnimalDateFilter({ filters, onFilterChange, dateRangeOpen, onOpenChange }: DateFilterProps) {
  const { isEnglish, t } = useLanguage();
  const [startDate, setStartDate] = useState(() => inputDate(filters.bgnde));
  const [endDate, setEndDate] = useState(() => inputDate(filters.endde));
  const invalidDateRange = Boolean(startDate && endDate && startDate > endDate);

  function applyRange(start: string, end: string) {
    setStartDate(start);
    setEndDate(end);
    onFilterChange({ ...filters, bgnde: start.replaceAll('-', '') || null, endde: end.replaceAll('-', '') || null });
    onOpenChange(false);
  }

  function applyRecentDateRange(days: number) {
    const end = new Date();
    const start = new Date(end);
    start.setDate(end.getDate() - (days - 1));
    const toLocalDate = (date: Date) => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };
    applyRange(toLocalDate(start), toLocalDate(end));
  }

  return (
    <div className={`${filterDateFieldWrapClass} ${dateRangeOpen ? 'z-[120]' : 'z-0'}`} data-filter-dropdown-root>
      <button
        type="button"
        aria-expanded={dateRangeOpen}
        onClick={() => onOpenChange(!dateRangeOpen)}
        className="flex w-full min-h-9 items-center justify-between gap-1.5 px-2.5 py-1 min-w-0 text-xs font-medium text-text1 bg-white border border-border rounded-lg hover:border-primary1/60 hover:bg-primary-soft transition-colors"
      >
        <span className="flex items-center gap-1.5 min-w-0 sm:gap-2">
          <span className="truncate text-left">
            {startDate || endDate ? getDateRangeSummaryLabel(startDate, endDate) : (t('기간 선택', 'Select dates'))}
          </span>
        </span>
        <MdArrowDropDown
          className={`h-4 w-4 shrink-0 transition-transform ${dateRangeOpen ? 'rotate-180' : ''}`}
          aria-hidden
        />
      </button>
      {dateRangeOpen && (
        <div className="absolute left-0 top-full sm:left-auto sm:right-0 z-[100] mt-1 w-full max-w-[23rem] sm:w-80 rounded-2xl border border-border/95 bg-white p-4 shadow-dropdown outline-none">
          <p className="text-sm font-bold text-text1">{t('기간 선택', 'Choose a date range')}</p>
          <p className="mt-1 text-xs text-text2">{t('최근 기간을 빠르게 선택하거나 날짜를 직접 입력하세요.', 'Quickly select a recent period or enter dates.')}</p>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {[{ days: 1, ko: '오늘', en: 'Today' }, { days: 7, ko: '최근 7일', en: '7 days' }, { days: 30, ko: '최근 30일', en: '30 days' }].map((option) => (
              <button key={option.days} type="button" onClick={() => applyRecentDateRange(option.days)} className="min-h-9 rounded-xl border border-border bg-white px-2 text-xs font-semibold text-text2 transition hover:border-primary1/60 hover:bg-primary-soft hover:text-primary-ink">
                {isEnglish ? option.en : option.ko}
              </button>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label>
              <span className={datePopoverLabelClass}>{t('시작일', 'Start date')}</span>
              <input type="date" value={startDate} max={endDate || undefined} onChange={(event) => setStartDate(event.target.value)} className={datePopoverInputClass} />
            </label>
            <label>
              <span className={datePopoverLabelClass}>{t('종료일', 'End date')}</span>
              <input type="date" value={endDate} min={startDate || undefined} onChange={(event) => setEndDate(event.target.value)} className={datePopoverInputClass} />
            </label>
          </div>
          {invalidDateRange && <p className="mt-2 text-xs font-medium text-alert-ink">{t('종료일은 시작일보다 빠를 수 없습니다.', 'The end date must be on or after the start date.')}</p>}
          <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-3">
            <button
              type="button"
              onClick={() => applyRange('', '')}
              className="min-h-10 rounded-xl px-3 text-sm font-medium text-text2 hover:bg-surface-muted"
            >
              {t('기간 지우기', 'Clear')}
            </button>
            <button
              type="button"
              onClick={() => applyRange(startDate, endDate)}
              disabled={invalidDateRange || (!startDate && !endDate)}
              className="min-h-10 rounded-xl bg-primary1 px-5 text-sm font-semibold text-text1 transition hover:bg-primary2 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {t('적용', 'Apply')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
