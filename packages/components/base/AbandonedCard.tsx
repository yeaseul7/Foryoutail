'use client';
import Link from 'next/link';
import { useMemo } from 'react';
import { ShelterAnimalItem } from '@/packages/type/postType';
import {
  normalizeAnimalImageUrl,
  shouldBypassNextImageOptimization,
} from '@/packages/utils/imageSource';
import {
  HiHeart,
  HiOutlineHeart,
} from 'react-icons/hi2';
import { useShelterLike } from '@/hooks/useShelterLike';
import CardImage from '@/packages/components/common/CardImage';
import { useLanguage } from '@/lib/i18n/language';
import { animalBreedLabel, animalColorLabel, animalStatusLabel, animalNoteLabel } from '@/lib/i18n/animal-labels';

export default function AbandonedCard({
  shelterAnimal,
  priority = false,
  aiResult = false,
  hideShelterInfo = false,
  spacious = false,
}: {
  shelterAnimal: ShelterAnimalItem;
  priority?: boolean;
  aiResult?: boolean;
  hideShelterInfo?: boolean;
  spacious?: boolean;
}) {
  const { isEnglish, t } = useLanguage();
  const desertionNo = shelterAnimal.desertionNo;
  const { isLiked, isUpdating, handleLike } = useShelterLike(
    desertionNo,
    shelterAnimal,
  );
  const photo = [
    shelterAnimal.popfile1, shelterAnimal.popfile2, shelterAnimal.popfile3, shelterAnimal.popfile4,
    shelterAnimal.popfile5, shelterAnimal.popfile6, shelterAnimal.popfile7, shelterAnimal.popfile8, shelterAnimal.popfile,
  ].find((src) => src?.trim());

  const defaultImage = useMemo(() => {
    const species = `${shelterAnimal.upKindCd || ''} ${shelterAnimal.upKindNm || ''}`.toLowerCase();
    if (species.includes('422400') || species.includes('고양이') || species.includes('cat')) {
      return '/static/images/defaultCat.png';
    }
    if (species.includes('429900') || species.includes('기타') || species.includes('other')) {
      return '/static/images/defaultOtherAnimals.png';
    }
    return '/static/images/defaultDog.png';
  }, [shelterAnimal.upKindCd, shelterAnimal.upKindNm]);

  const displayImage = photo ? normalizeAnimalImageUrl(photo) : defaultImage;
  const state = shelterAnimal.processState?.trim();
  const status = animalStatusLabel(state, isEnglish);
  const headlineSpecialMark = useMemo(() => {
    const raw = shelterAnimal.specialMark?.trim();
    if (!raw || raw === '-') return t('품종 미상', 'Unknown breed');
    return animalNoteLabel(raw, isEnglish) || raw;
  }, [isEnglish, shelterAnimal.specialMark, t]);

  const ageLabel = useMemo(() => {
    if (shelterAnimal.birthYear) return isEnglish ? `Born ${shelterAnimal.birthYear}` : `${shelterAnimal.birthYear}년생`;
    const age = shelterAnimal.age?.trim();
    if (!age) return '';
    return /^\d+$/.test(age) ? (isEnglish ? `${age} yr` : `${age}살`) : age;
  }, [isEnglish, shelterAnimal.age, shelterAnimal.birthYear]);

  const sexLabel = useMemo(() => {
    if (!shelterAnimal.sexCd) return '';
    if (shelterAnimal.sexCd === 'M') return t('수컷', 'Male');
    if (shelterAnimal.sexCd === 'F') return t('암컷', 'Female');
    return shelterAnimal.sexCd === 'Q' ? t('성별 미상', 'Sex unknown') : shelterAnimal.sexCd;
  }, [shelterAnimal.sexCd, t]);

  const cardTitle = useMemo(() => {
    const kind = shelterAnimal.kindNm?.trim();
    return animalBreedLabel(kind, isEnglish) || headlineSpecialMark;
  }, [isEnglish, shelterAnimal.kindNm, headlineSpecialMark]);

  const locationLabel = useMemo(
    () => shelterAnimal.careNm?.trim() || shelterAnimal.orgNm?.trim() || t('보호소 확인', 'Check shelter'),
    [shelterAnimal.careNm, shelterAnimal.orgNm, t],
  );

  const summaryLabel = useMemo(
    () =>
      [sexLabel, ageLabel, animalColorLabel(shelterAnimal.colorCd?.trim(), isEnglish)]
        .filter(Boolean)
        .join(' · ') || t('정보 확인 중', 'Details pending'),
    [isEnglish, shelterAnimal.colorCd, sexLabel, ageLabel, t],
  );

  const aiLocationLabel = useMemo(
    () => shelterAnimal.orgNm?.trim() || shelterAnimal.careAddr?.trim() || shelterAnimal.happenPlace?.trim() || locationLabel,
    [locationLabel, shelterAnimal.careAddr, shelterAnimal.happenPlace, shelterAnimal.orgNm],
  );

  const similarityLabel = useMemo(() => {
    const score = shelterAnimal.aiSimilarityScore;
    if (typeof score !== 'number' || !Number.isFinite(score)) return '-';
    const percentage = score <= 1 ? score * 100 : score;
    return `${Math.max(0, Math.min(100, Math.round(percentage)))}%`;
  }, [shelterAnimal.aiSimilarityScore]);

  return (
    <article className="group relative flex h-full min-w-0 flex-col">
      {desertionNo && <Link href={`/${desertionNo}`} target="_blank" rel="noopener noreferrer"
        aria-label={t(`${cardTitle} 상세 정보 새 창에서 보기`, `Open ${cardTitle} details in a new tab`)}
        className="absolute inset-0 z-10 rounded-lg" />}
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg bg-surface-muted">
        <CardImage key={displayImage} src={displayImage} alt={cardTitle} fallbackSrc={defaultImage}
          className="object-cover motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:scale-[1.02]"
          sizes="(min-width: 1440px) 326px, (min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
          unoptimized={shouldBypassNextImageOptimization(displayImage)} priority={priority} />
        <span className={`pointer-events-none absolute left-2 top-2 max-w-[calc(100%-4rem)] rounded-sm bg-surface px-2 py-1 text-xs font-semibold ${state === 'protect' || state === '보호중' ? 'text-success-ink' : 'text-text1'}`}>{status}</span>
        {!aiResult && <button type="button" onClick={(event) => void handleLike(event)}
          disabled={isUpdating || !desertionNo} aria-pressed={isLiked}
          aria-label={isLiked ? t('찜 해제', 'Remove from saved') : t('찜하기', 'Save animal')}
          className="absolute right-2 top-2 z-20 grid size-8 place-items-center rounded-full bg-surface text-text1 transition-colors hover:bg-primary-soft disabled:opacity-60 md:size-10">
          {isLiked ? <HiHeart className="size-5 text-primary-ink" aria-hidden /> : <HiOutlineHeart className="size-5" aria-hidden />}
        </button>}
      </div>
      <div className={spacious ? 'pt-4' : 'pt-3'}>
        <h3 className="type-card-title">{cardTitle}</h3>
        <p className="type-secondary mt-1">{summaryLabel}</p>
        {!hideShelterInfo && <p className="type-secondary mt-1 break-words">{locationLabel}</p>}
        {aiResult && <div className="type-secondary mt-2 flex flex-wrap items-center gap-2">
          {aiLocationLabel !== locationLabel && <span>{aiLocationLabel}</span>}
          <span className="rounded-sm bg-primary-soft px-2 py-1 text-xs font-semibold text-primary-ink">{t('유사도', 'Similarity')} {similarityLabel}</span>
        </div>}
      </div>
    </article>
  );
}
