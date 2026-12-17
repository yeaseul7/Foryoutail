import 'server-only';

import { unstable_cache } from 'next/cache';
import {
  getShelterAnimalByDesertionNo,
  queryShelterAnimals,
  type ShelterDataQueryParams,
} from '@/lib/domain/shelter/shelter-animals';

const REVALIDATE_SECONDS = 600;

export const getCachedShelterAnimal = unstable_cache(
  async (desertionNo: string) => getShelterAnimalByDesertionNo(desertionNo),
  ['shelter-animal-detail'],
  { revalidate: REVALIDATE_SECONDS, tags: ['shelter-animals'] },
);

export const getCachedShelterAnimals = unstable_cache(
  async (params: ShelterDataQueryParams) => queryShelterAnimals(params),
  ['shelter-animal-list-v2'],
  { revalidate: REVALIDATE_SECONDS, tags: ['shelter-animals'] },
);
