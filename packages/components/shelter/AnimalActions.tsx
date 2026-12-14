'use client';

import { HiHeart, HiOutlineHeart, HiShare } from 'react-icons/hi2';
import { useShelterLike } from '@/hooks/useShelterLike';
import type { ShelterAnimalItem } from '@/packages/type/postType';
import { useLanguage } from '@/lib/i18n/language';
import { trackEvent } from '@/lib/analytics';

export default function AnimalActions({ animal }: { animal: ShelterAnimalItem }) {
  const desertionNo = animal.desertionNo ?? '';
  const { isLiked, isUpdating, handleLike } = useShelterLike(desertionNo, animal);
  const { t } = useLanguage();

  const handleShare = async () => {
    const url = `${window.location.origin}/${desertionNo}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: t('matchichi 입양 공고', 'matchichi adoption listing'), url });
        trackEvent('share_animal', { animal_id: animal.id, method: 'native' });
      } catch {
        // 공유 취소는 성공 이벤트로 기록하지 않는다.
      }
      return;
    }
    await navigator.clipboard.writeText(url);
    trackEvent('share_animal', { animal_id: animal.id, method: 'clipboard' });
    alert(t('공유 링크가 복사되었습니다.', 'The share link was copied.'));
  };

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={handleLike}
        disabled={isUpdating}
        aria-label={isLiked ? t('관심 공고 해제', 'Remove saved listing') : t('관심 공고 저장', 'Save listing')}
        className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors ${isLiked ? 'bg-alert/10 hover:bg-alert/20' : 'bg-surface-muted hover:bg-border'} ${isUpdating ? 'cursor-not-allowed opacity-50' : ''}`}
      >
        {isLiked ? <HiHeart className="h-5 w-5 text-alert-ink" /> : <HiOutlineHeart className="h-5 w-5 text-text2" />}
      </button>
      <button
        type="button"
        onClick={() => void handleShare()}
        aria-label={t('공고 공유', 'Share listing')}
        className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-muted transition-colors hover:bg-border"
      >
        <HiShare className="h-5 w-5 text-text2" />
      </button>
    </div>
  );
}
