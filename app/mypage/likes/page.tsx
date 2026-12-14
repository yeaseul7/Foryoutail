'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { HiHeart } from 'react-icons/hi2';
import { useAuth } from '@/lib/supabase/auth';
import PageTemplate from '@/packages/components/base/PageTemplate';
import PageFooter from '@/packages/components/base/PageFooter';
import Loading from '@/packages/components/base/Loading';
import LikedAnimalList from '@/packages/components/shelter/LikedAnimalList';
import { useLanguage } from '@/lib/i18n/language';

export default function LikedAnimalsPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const { t } = useLanguage();

  useEffect(() => {
    if (!loading && !user) router.replace('/');
  }, [loading, user, router]);

  return (
    <main className="page-container-full">
      <PageTemplate>
        <section className="w-full flex-1 py-[var(--section-gap)]">
          <div className="mb-6 flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary-soft text-primary-ink">
              <HiHeart className="h-6 w-6" aria-hidden />
            </span>
            <div>
              <h1 className="type-h1">{t('찜한 동물', 'Saved animals')}</h1>
              <p className="mt-1 text-sm text-text2">{t('관심 있게 본 아이들을 다시 확인해보세요.', 'Revisit the animals you saved.')}</p>
            </div>
          </div>
          {loading ? <Loading /> : user ? <LikedAnimalList userId={user.uid} /> : null}
        </section>
      </PageTemplate>
      <PageFooter />
    </main>
  );
}
