import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { getCachedShelterAnimal } from '@/lib/server/cached-shelter';
import { noticeDescription, noticeTitle } from '@/lib/shelter/notice';
import { generateMetadata as buildMetadata, getBaseUrl } from '@/packages/utils/metadata';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const animal = await getCachedShelterAnimal(id);
  if (!animal) return { title: '공고를 찾을 수 없습니다', robots: { index: false } };

  const title = noticeTitle(animal);
  return buildMetadata({
    title,
    description: noticeDescription(animal),
    url: `${getBaseUrl()}/${encodeURIComponent(id)}`,
    imageUrl: animal.popfile1 || animal.popfile,
    imageAlt: title,
    type: 'article',
  });
}

export default function ShelterDetailLayout({ children }: { children: ReactNode }) {
  return children;
}
