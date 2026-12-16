'use client';

import { useEffect } from 'react';
import Link from 'next/link';

import PageTemplate from '@/packages/components/base/PageTemplate';
import PageFooter from '@/packages/components/base/PageFooter';
import AnimalImgCard from '@/packages/components/shelter/AnimalImgCard';
import AnimalInfoCard from '@/packages/components/shelter/AnimalInfoCard';
import ShelterOperationInfoComponent, { PhoneNumber } from '@/packages/components/common/AnimalNotice';
import type { ShelterAnimalItem } from '@/packages/type/postType';
import type { ShelterInfoItem } from '@/packages/type/shelterTyps';
import { getBaseUrl, normalizeImageUrl } from '@/packages/utils/metadata';
import { useLanguage } from '@/lib/i18n/language';
import { animalBreedLabel, animalStatusLabel } from '@/lib/i18n/animal-labels';
import { noticeDate, noticeDescription, noticeSourceUrl, noticeTitle } from '@/lib/shelter/notice';
import { trackEvent } from '@/lib/analytics';

function animalImages(animal: ShelterAnimalItem): string[] {
  const images: string[] = [];
  for (let index = 1; index <= 8; index += 1) {
    const image = animal[`popfile${index}` as keyof ShelterAnimalItem];
    if (typeof image === 'string' && image.trim()) images.push(image);
  }
  return images;
}

function normalizedGender(value: string | undefined, isEnglish: boolean): string {
  if (value === 'F') return isEnglish ? 'Female' : '암컷';
  if (value === 'M') return isEnglish ? 'Male' : '수컷';
  return isEnglish ? 'Unknown' : '미상';
}

export default function ShelterDetailPageContent({
  animalData,
  shelterInfo,
  protectedAnimalCount,
}: {
  animalData: ShelterAnimalItem;
  shelterInfo: ShelterInfoItem | null;
  protectedAnimalCount: number;
}) {
  const { isEnglish, t } = useLanguage();
  const images = animalImages(animalData);
  const desertionNo = animalData.desertionNo ?? '';
  const animalId = animalData.id?.trim() || desertionNo;

  useEffect(() => {
    trackEvent('view_animal_detail', {
      animal_id: animalId,
      animal_type: animalData.upKindCd ?? animalData.upKindNm,
    });
  }, [animalData.upKindCd, animalData.upKindNm, animalId]);

  const baseUrl = getBaseUrl().replace(/\/$/, '');
  const pageUrl = `${baseUrl}/${desertionNo}`;
  const source = noticeSourceUrl(desertionNo);
  const updated = noticeDate(animalData.updTm);
  const contact = animalData.careTel || shelterInfo?.careTel;
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: noticeTitle(animalData),
    description: noticeDescription(animalData),
    citation: source,
    url: pageUrl,
    mainEntityOfPage: pageUrl,
    image: images.map((image) => normalizeImageUrl(image, baseUrl)),
    datePublished: noticeDate(animalData.noticeSdt || animalData.happenDt),
    dateModified: updated,
    about: {
      '@type': 'Thing',
      name: animalData.kindNm || animalData.kindFullNm || '유기동물',
      description: animalData.specialMark || undefined,
      identifier: desertionNo,
    },
    provider: {
      '@type': 'AnimalShelter',
      name: animalData.careNm || shelterInfo?.careNm || '동물보호소',
      telephone: animalData.careTel || shelterInfo?.careTel || undefined,
      address: animalData.careAddr || shelterInfo?.careAddr || undefined,
    },
  };

  return (
    <div className="min-h-screen w-full bg-white font-sans">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, '\\u003c') }}
      />
      <main className="flex min-h-screen w-full flex-col items-center justify-between bg-white">
        <PageTemplate>
          <article className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-0 pb-5 pt-2 sm:gap-6 sm:px-6 sm:py-8 lg:px-8">
            <header className="space-y-3 px-4 sm:px-0">
              <h1 className="type-h1 break-keep">{noticeTitle(animalData, isEnglish)}</h1>
              <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
                <div className="flex gap-2"><dt className="text-text2">{t('현재 상태', 'Status')}</dt><dd>{animalStatusLabel(animalData.processState, isEnglish)}</dd></div>
                <div className="flex flex-wrap gap-2"><dt className="text-text2">{t('입양 문의', 'Adoption contact')}</dt><dd>{animalData.careNm || shelterInfo?.careNm} {contact ? <PhoneNumber value={contact} /> : t('연락처 미제공', 'Phone unavailable')}</dd></div>
                <div className="flex gap-2"><dt className="text-text2">{t('원문 최종 갱신', 'Source updated')}</dt><dd>{updated ? <time dateTime={updated}>{updated}</time> : t('미제공', 'Unavailable')}</dd></div>
              </dl>
              <a href={source} target="_blank" rel="noopener noreferrer" className="inline-block text-sm font-semibold text-primary-ink underline underline-offset-2">{t('국가동물보호정보시스템 원문 보기', 'View the official animal notice')}</a>
            </header>
            <div className="grid w-full grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
              <AnimalImgCard
                animalData={animalData}
                animalImgList={images}
              />
              <div className="flex flex-col gap-6">
                <AnimalInfoCard
                  animalData={animalData}
                  statusText={animalStatusLabel(animalData.processState, isEnglish)}
                  genderText={normalizedGender(animalData.sexCd, isEnglish)}
                  breedText={animalBreedLabel(animalData.kindNm || animalData.kindFullNm, isEnglish) || t('품종 미상', 'Unknown breed')}
                  desertionNo={desertionNo}
                />
                <ShelterOperationInfoComponent shelterInfo={shelterInfo} animalData={animalData} protectedAnimalCount={protectedAnimalCount} />
                <Link
                  href={`/?q=${encodeURIComponent(animalData.careNm || shelterInfo?.careNm || '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center rounded-lg bg-primary1 px-4 py-3 text-sm font-bold text-text1 transition hover:bg-primary2"
                >
                  {t(
                    `입양 가능한 동물 더보기 (${protectedAnimalCount}마리)`,
                    `View adoptable animals (${protectedAnimalCount})`,
                  )}
                </Link>
              </div>
            </div>
            <Link
              href={animalData.upKindCd ? `/adoption-products?kind=${encodeURIComponent(animalData.upKindCd)}` : '/adoption-products'}
              className="mx-4 self-start text-sm font-bold text-primary-ink underline underline-offset-4 sm:mx-0"
            >
              {t('입양 준비 추천템 보기', 'Browse adoption supplies')}
            </Link>
          </article>
        </PageTemplate>
        <PageFooter />
      </main>
    </div>
  );
}
