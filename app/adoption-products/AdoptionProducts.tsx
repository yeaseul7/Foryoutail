'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { useLanguage } from '@/lib/i18n/language';
import { loadSupabaseBrowserConfig, supabase } from '@/lib/supabase/client';

type Product = { name: string; url: string; image?: string | null; price?: number | null };
type BestList = { products: Product[]; synced_at: string };

export default function AdoptionProducts({ initialKind }: { initialKind: string }) {
  const { t, isEnglish } = useLanguage();
  const [animalKind, setAnimalKind] = useState(initialKind);
  const [best, setBest] = useState<BestList | null>(null);
  const [picks, setPicks] = useState<(Product & { animal_kind: string })[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      if (!await loadSupabaseBrowserConfig()) throw new Error('Supabase unavailable');
      if (controller.signal.aborted) return;
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const [coupang, toss] = await Promise.all([
        supabase.from('coupang_pet_best').select('products,synced_at').eq('category_id', 1029)
          .gt('synced_at', since).abortSignal(controller.signal).maybeSingle(),
        supabase.from('toss_adoption_products').select('name,url,animal_kind')
          .order('created_at', { ascending: false }).abortSignal(controller.signal),
      ]);
      if (controller.signal.aborted) return;
      setBest(coupang.data);
      setPicks(toss.data ?? []);
      setStatus(coupang.error || toss.error ? 'error' : 'ready');
    }
    void load().catch(() => { if (!controller.signal.aborted) setStatus('error'); });
    return () => controller.abort();
  }, []);

  const visiblePicks = picks.filter(item => animalKind === 'all' || item.animal_kind === 'all' || item.animal_kind === animalKind);
  return (
    <section className="mx-auto w-full max-w-5xl space-y-6 py-[var(--section-gap)]" aria-labelledby="adoption-products-title">
      <h1 id="adoption-products-title" className="type-h1">{t('입양 준비 추천템', 'Adoption supplies')}</h1>
      {status === 'loading' && <p role="status">{t('추천템을 불러오는 중입니다.', 'Loading products…')}</p>}
      {status === 'error' && <p role="alert">{t('추천템을 모두 불러오지 못했습니다. 새로고침해 주세요.', 'Some products could not be loaded. Please refresh.')}</p>}
      {status === 'ready' && !best?.products.length && !picks.length && (
        <p className="rounded-xl bg-surface-muted p-6 text-text2">{t('아직 등록된 추천템이 없습니다.', 'No adoption supplies have been listed yet.')}</p>
      )}
      {[
        { title: t('직접 고른 토스쇼핑 추천템', 'Our Toss Shopping picks'), items: visiblePicks, show: picks.length > 0,
          disclosure: t('토스쇼핑 쉐어링크를 통한 구매 시 수수료를 받을 수 있습니다.', 'We may earn a commission on purchases through Toss Sharelink.') },
        { title: t('쿠팡 반려동물용품 베스트', 'Coupang pet bestsellers'), items: best?.products ?? [], show: Boolean(best?.products.length),
          disclosure: t('쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.', 'We earn a commission through Coupang Partners.'),
          date: best?.synced_at },
      ].filter(group => group.show).map(({ title, items, disclosure, date }) => (
        <div key={title}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold">{title}</h2>
            {!date && <label className="flex items-center gap-2 text-sm">{t('대상 동물', 'Animal')}
              <select value={animalKind} onChange={event => setAnimalKind(event.target.value)} className="rounded-lg border border-border bg-white px-3 py-2">
                <option value="all">{t('전체', 'All animals')}</option>
                <option value="417000">{t('강아지', 'Dogs')}</option>
                <option value="422400">{t('고양이', 'Cats')}</option>
                <option value="429900">{t('기타 동물', 'Other animals')}</option>
              </select>
            </label>}
          </div>
          {!items.length && <p className="my-3 text-text2">{t('이 동물에 등록된 추천템이 없습니다.', 'No picks for this animal yet.')}</p>}
          <p className="mb-3 mt-1 text-xs text-text2">{disclosure}</p>
          <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item, index) => (
              <li key={item.url}>
                <a href={item.url} target="_blank" rel="sponsored noopener noreferrer"
                  className="flex h-full items-center gap-3 rounded-xl border border-border p-3 hover:border-primary1">
                  {date && <span className="text-sm font-bold text-text2">{index + 1}</span>}
                  {item.image && <Image src={item.image} alt="" width={56} height={56} className="size-14 shrink-0 rounded-lg object-contain" />}
                  <span className="min-w-0 break-words text-sm font-semibold">
                    {item.name}
                    {item.price && <span className="block">{item.price.toLocaleString(isEnglish ? 'en-US' : 'ko-KR')}{t('원', ' KRW')}</span>}
                  </span>
                </a>
              </li>
            ))}
          </ol>
          {date && <p className="mt-2 text-xs text-text2">
            {t('가격·순위 기준', 'Prices and rankings as of')} <time dateTime={date}>{new Date(date).toLocaleString(isEnglish ? 'en-US' : 'ko-KR', { timeZone: 'Asia/Seoul' })} KST</time>
          </p>}
        </div>
      ))}
    </section>
  );
}
