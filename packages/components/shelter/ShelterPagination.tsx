import { MdChevronLeft, MdChevronRight } from 'react-icons/md';
import { useLanguage } from '@/lib/i18n/language';

function paginationItems(currentPage: number, totalPages: number): Array<number | `ellipsis-${number}`> {
  if (totalPages <= 4) return Array.from({ length: totalPages }, (_, index) => index + 1);
  const pages = [...new Set([currentPage, currentPage + 1, totalPages - 1, totalPages]
    .filter((page) => page >= 1 && page <= totalPages))].sort((a, b) => a - b);
  const items: Array<number | `ellipsis-${number}`> = [];
  if (pages[0] > 1) items.push(`ellipsis-${pages[0]}`);
  pages.forEach((page, index) => {
    if (index > 0 && page - pages[index - 1] > 1) items.push(`ellipsis-${page}`);
    items.push(page);
  });
  return items;
}

const arrowClass = 'flex h-10 w-10 items-center justify-center rounded-xl border border-[#eadfd7] bg-white text-xl text-[#5f5752] hover:border-primary1/60 hover:bg-primary-soft disabled:cursor-not-allowed disabled:opacity-40';

export default function ShelterPagination({ page, totalPages, onChange }: {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
}) {
  const { t } = useLanguage();
  return (
    <nav aria-label={t('공고 페이지', 'Adoption listing pages')} className="flex items-center justify-center gap-3 py-8 sm:gap-1.5">
      <button type="button" disabled={page <= 1} onClick={() => onChange(page - 1)} className={arrowClass} aria-label={t('이전 페이지', 'Previous page')}>
        <MdChevronLeft aria-hidden />
      </button>
      <div className="hidden items-center gap-1.5 sm:flex">
        {paginationItems(page, totalPages).map((item) => typeof item === 'number' ? (
          <button key={item} type="button" onClick={() => onChange(item)} aria-label={t(`${item}페이지`, `Page ${item}`)}
            aria-current={item === page ? 'page' : undefined}
            className="flex h-10 min-w-8 items-center justify-center rounded-lg px-1 text-sm font-bold text-[#817873] hover:bg-primary-soft aria-[current=page]:text-primary1">
            {item}
          </button>
        ) : <span key={item} className="min-w-5 text-center text-[#9a918b]" aria-hidden>…</span>)}
      </div>
      <button type="button" disabled={page >= totalPages} onClick={() => onChange(page + 1)} className={arrowClass} aria-label={t('다음 페이지', 'Next page')}>
        <MdChevronRight aria-hidden />
      </button>
    </nav>
  );
}
