import type { ShelterAnimalData, ShelterAnimalItem } from '@/packages/type/shelterAnimalTypes';

import { SHELTER_API_PAGE_SIZE, type ListQuickFilterId } from '@/lib/shelter/listQuickFilter';

export type QuickFilterKey = 'likesHuman' | 'gentle' | 'nearby' | 'young';
export type ShelterSortOrder = 'notice' | 'rescue';

export interface AnimalFilterState {
  sortOrder: ShelterSortOrder;
  sexCd: string | null;
  state: string | null;
  upKindCd: string | null;
  neuterYn: string | null;
  quickFilter: QuickFilterKey | null;
  searchQuery: string;
  bgnde: string | null;
  endde: string | null;
  upr_cd: string | null; // 시도 코드
  orgNm?: string | null; // 관할기관명
}

export interface FetchShelterAnimalDataResult {
  items: ShelterAnimalItem[];
  hasMore: boolean;
  totalCount: number;
}

function parseShelterItemsFromResponse(shelterAnimalResponse: {
  response?: {
    header?: { resultCode?: string };
    body?: ShelterAnimalData['body'] & { items?: { item?: unknown } | string };
  };
}): ShelterAnimalItem[] {
  const resultCode = shelterAnimalResponse?.response?.header?.resultCode;
  if (resultCode && resultCode !== '00' && resultCode !== '0') {
    return [];
  }

  const rawItems = shelterAnimalResponse?.response?.body?.items;
  const itemData =
    rawItems != null && typeof rawItems === 'object' && !Array.isArray(rawItems)
      ? (rawItems as { item?: unknown }).item
      : undefined;

  if (itemData == null || itemData === '') {
    return [];
  }

  return Array.isArray(itemData)
    ? itemData.filter((x): x is ShelterAnimalItem => x != null && typeof x === 'object')
    : typeof itemData === 'object' && itemData !== null
      ? [itemData as ShelterAnimalItem]
      : [];
}

export async function fetchShelterAnimalData(
  page: number,
  filters: AnimalFilterState,
  listQuick?: ListQuickFilterId,
  signal?: AbortSignal,
): Promise<FetchShelterAnimalDataResult> {
  const params = new URLSearchParams();
  params.append('pageNo', page.toString());
  params.append('numOfRows', String(SHELTER_API_PAGE_SIZE));

  if (filters.sexCd) params.append('sex_cd', filters.sexCd);
  if (filters.state) params.append('state', filters.state);
  if (filters.upKindCd) params.append('upkind', filters.upKindCd);
  if (filters.neuterYn) params.append('neuter_yn', filters.neuterYn);
  if (filters.bgnde) params.append('bgnde', filters.bgnde);
  if (filters.endde) params.append('endde', filters.endde);
  if (filters.upr_cd) params.append('upr_cd', filters.upr_cd);
  if (filters.orgNm) params.append('orgNm', filters.orgNm);
  if (filters.searchQuery.trim()) params.append('searchQuery', filters.searchQuery.trim());
  params.append('sort', filters.sortOrder);
  if (filters.quickFilter) params.append('quickFilter', filters.quickFilter);
  if (listQuick) params.append('listQuick', listQuick);

  const response = await fetch(`/api/shelter-data?${params.toString()}`, { signal });
  if (!response.ok) {
    throw new Error('Failed to fetch shelter data');
  }

  const shelterAnimalResponse = (await response.json()) as Parameters<
    typeof parseShelterItemsFromResponse
  >[0];
  const itemsArray = parseShelterItemsFromResponse(shelterAnimalResponse);
  const totalCount = shelterAnimalResponse.response?.body?.totalCount ?? itemsArray.length;
  const responsePage = shelterAnimalResponse.response?.body?.pageNo ?? page;
  const hasMore = responsePage * SHELTER_API_PAGE_SIZE < totalCount;

  return { items: itemsArray, hasMore, totalCount };
}
