import type { ShelterAnimalItem } from '@/packages/type/shelterAnimalTypes';
import { animalBreedLabel, animalStatusLabel } from '@/lib/i18n/animal-labels';

export function noticeDate(value?: string | null): string | undefined {
  const match = /^(\d{4})-?(\d{2})-?(\d{2})(?:$|[ T]|\d{6}$)/.exec(value?.trim() ?? '');
  return match ? `${match[1]}-${match[2]}-${match[3]}` : undefined;
}

export function noticeTitle(animal: ShelterAnimalItem, english = false) {
  const breed = animalBreedLabel(animal.kindNm || animal.kindFullNm, english) || (english ? 'Animal' : '유기동물');
  const title = english ? `${breed} adoption notice` : `${breed} 입양 공고`;
  return [[animal.orgNm, title].filter(Boolean).join(' '), animal.noticeNo || animal.desertionNo].filter(Boolean).join(' · ');
}

export function noticeDescription(animal: ShelterAnimalItem) {
  return [animalStatusLabel(animal.processState, false), animal.careNm, animal.careTel, animal.specialMark].filter(Boolean).join(' · ');
}

export function noticeSourceUrl(desertionNo: string) {
  return `https://www.animal.go.kr/front/awtis/public/publicDtl.do?desertionNo=${encodeURIComponent(desertionNo)}&menuNo=1000000055`;
}
