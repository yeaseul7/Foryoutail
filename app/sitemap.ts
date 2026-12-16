import type { MetadataRoute } from 'next';
import { createSupabaseAdminClient } from '@/lib/server/supabase-admin';
import { getCachedShelterRefs } from '@/lib/server/cached-shelter-info';
import { createShelterSlug } from '@/lib/shelter/shelterSlug';
import { getBaseUrl } from '@/packages/utils/metadata';
import { noticeDate } from '@/lib/shelter/notice';

export const revalidate = 600;
const baseUrl = getBaseUrl();

async function animalPages(): Promise<MetadataRoute.Sitemap> {
  const db = await createSupabaseAdminClient();
  const pages: MetadataRoute.Sitemap = [];
  let after = '';
  while (true) {
    const { data, error } = await db.from('animals')
      .select('desertion_no, upd_tm, notice_start_date')
      .in('process_state', ['notice', 'protect'])
      .gt('desertion_no', after)
      .order('desertion_no')
      .limit(1000);
    if (error) throw new Error(error.message);
    if (!data.length) return pages;
    for (const row of data) {
      if (row.desertion_no === after) continue;
      after = row.desertion_no;
      pages.push({
        url: `${baseUrl}/${encodeURIComponent(after)}`,
        lastModified: noticeDate(row.upd_tm) ?? row.notice_start_date ?? undefined,
      });
    }
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [animals, shelters] = await Promise.all([animalPages(), getCachedShelterRefs()]);
  return [
    ...['', '/adoption-products', '/privacy', '/terms', '/feedback'].map((path) => ({ url: baseUrl + path })),
    ...animals,
    ...shelters.map(({ careNm, careRegNo }) => ({
      url: `${baseUrl}/shelters/${encodeURIComponent(createShelterSlug(careNm, careRegNo))}`,
    })),
  ];
}
