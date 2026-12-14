'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { useLanguage } from '@/lib/i18n/language';
import { loadSupabaseBrowserConfig, supabase } from '@/lib/supabase/client';

type Product = { name: string; url: string; image?: string | null; price?: number | null };
type BestList = { products: Product[]; synced_at: string };

export default function AdoptionProducts({ animalKind }: { animalKind?: string }) {
  const { t, isEnglish } = useLanguage();
  const [best, setBest] = useState<BestList | null>(null);
  const [picks, setPicks] = useState<Product[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      if (!await loadSupabaseBrowserConfig() || controller.signal.aborted) return;
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      await Promise.all([
        supabase.from('coupang_pet_best').select('products,synced_at').eq('category_id', 1029)
          .gt('synced_at', since).abortSignal(controller.signal).maybeSingle().then(({ data }) => {
            if (!controller.signal.aborted) setBest(data);
          }),
        supabase.from('toss_adoption_products').select('name,url')
          .in('animal_kind', animalKind ? ['all', animalKind] : ['all'])
          .order('created_at', { ascending: false }).limit(6).abortSignal(controller.signal).then(({ data }) => {
            if (!controller.signal.aborted) setPicks(data ?? []);
          }),
      ]);
    }
    void load();
    return () => controller.abort();
  }, [animalKind]);

  if (!best?.products.length && !picks.length) return null;
  return (
    <section className="mx-4 space-y-5 border-t border-border py-6 sm:mx-0" aria-labelledby="adoption-products-title">
      <h2 id="adoption-products-title" className="text-xl font-bold">{t('입양 준비 추천템', 'Adoption supplies')}</h2>
      {[
        { title: t('쿠팡 반려동물용품 베스트', 'Coupang pet bestsellers'), items: best?.products ?? [],
          disclosure: t('쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.', 'We earn a commission through Coupang Partners.'),
          date: best?.synced_at },
        { title: t('직접 고른 토스쇼핑 추천템', 'Our Toss Shopping picks'), items: picks,
          disclosure: t('토스쇼핑 쉐어링크를 통한 구매 시 수수료를 받을 수 있습니다.', 'We may earn a commission on purchases through Toss Sharelink.') },
      ].filter(group => group.items.length > 0).map(({ title, items, disclosure, date }) => (
        <div key={title}>
          <h3 className="font-bold">{title}</h3>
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
