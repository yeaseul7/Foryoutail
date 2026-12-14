'use client';
import { useRouter } from 'next/navigation';
import { useSyncExternalStore } from 'react';
import { useLanguage } from '@/lib/i18n/language';

const subscribeToReferrer = () => () => {};
const hasLocalReferrer = () => document.referrer.startsWith(window.location.origin + '/');

export default function NotFound({ error }: { error: string }) {
  const router = useRouter();
  const { t } = useLanguage();

  const canGoBack = useSyncExternalStore(subscribeToReferrer, hasLocalReferrer, () => false);

  return (
    <div className="flex flex-col justify-center items-center py-12">
      <div className="text-alert-ink">
        {error || t('게시물을 찾을 수 없습니다.', 'The post could not be found.')}
      </div>
      {canGoBack && (
        <button
          type="button"
          onClick={() => router.back()}
          className="flex gap-2 items-center px-4 py-2 mt-4 text-text1 bg-primary1 rounded"
        >
          {t('뒤로가기', 'Back')}
        </button>
      )}
    </div>
  );
}
