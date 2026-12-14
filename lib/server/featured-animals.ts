import 'server-only';
import { unstable_cache } from 'next/cache';
import type { ShelterAnimalRow } from '@/packages/type/shelterAnimalTypes';
import { createSupabaseAdminClient } from './supabase-admin';

type PreviewRow = Pick<ShelterAnimalRow, 'desertion_no' | 'notice_start_date' | 'kind_nm' | 'care_nm' | 'popfiles'>;
const PAGE_SIZE = 12;
// An empty date sorts after all dated listings.
export const featuredCursorPattern = /^(\d{4}-\d{2}-\d{2}|undated)\.(\d{1,30})$/;

export const getFeaturedAnimals = unstable_cache(async (cursor: string | null) => {
  const db = await createSupabaseAdminClient();
  let query = db.from('animals')
    .select('desertion_no,notice_start_date,kind_nm,care_nm,popfiles')
    .in('process_state', ['notice', 'protect'])
    .not('desertion_no', 'is', null)
    .order('notice_start_date', { ascending: false, nullsFirst: false })
    .order('desertion_no', { ascending: false })
    .limit(PAGE_SIZE + 1);

  if (cursor) {
    const match = featuredCursorPattern.exec(cursor);
    if (!match) throw new Error('Invalid featured animal cursor');
    const [, date, number] = match;
    query = date === 'undated'
      ? query.is('notice_start_date', null).lt('desertion_no', number)
      : query.or(`notice_start_date.lt.${date},and(notice_start_date.eq.${date},desertion_no.lt.${number}),notice_start_date.is.null`);
  }

  const { data, error } = await query.overrideTypes<PreviewRow[], { merge: false }>();
  if (error) throw error;
  const rows = data.slice(0, PAGE_SIZE);
  const last = rows.at(-1);
  return {
    items: rows.map(row => ({
      desertionNo: String(row.desertion_no),
      kindNm: row.kind_nm ?? undefined,
      careNm: row.care_nm ?? undefined,
      image: row.popfiles?.find(file => file?.trim()) ?? null,
    })),
    nextCursor: data.length > PAGE_SIZE && last
      ? `${last.notice_start_date ?? 'undated'}.${last.desertion_no}`
      : null,
  };
}, ['featured-animals'], { revalidate: 600, tags: ['shelter-animals'] });

export type FeaturedAnimalPage = Awaited<ReturnType<typeof getFeaturedAnimals>>;
