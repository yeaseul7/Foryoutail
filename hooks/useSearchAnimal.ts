'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import type { SimilarMatch } from '@/lib/search-animal/types';
import { useAuth } from '@/lib/supabase/auth';
import { supabase } from '@/lib/supabase/client';
import type { AiSearchFiltersValues } from '@/packages/components/search-animals/AiSearchFilters';
import { sidoLocation } from '@/static/data/sidoLocation';
import { useLanguage } from '@/lib/i18n/language';
import { trackEvent } from '@/lib/analytics';

const DAILY_LIMIT = 10;
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
const AI_SEARCH_URL =
  process.env.NODE_ENV === 'development'
    ? 'http://localhost:8080/api/search/animals'
    : 'https://kkosunnae-backend-258374777454.asia-northeast3.run.app/api/search/animals';
const DEFAULT_TOP_K = 24;
const FILTERED_TOP_K = 50;

interface AiSearchUsageRow {
  last_ai: string | null;
  today_ai: number | null;
}

function getSidoNameByCode(sidoCd: string | null): string | null {
  if (!sidoCd) return null;
  const item = sidoLocation.items.find((i) => i.SIDO_CD === sidoCd);
  return item?.SIDO_NAME ?? null;
}

function applyAiSearchFilters(
  matches: SimilarMatch[],
  filters: AiSearchFiltersValues
): SimilarMatch[] {
  const sidoName = getSidoNameByCode(filters.sidoCd);
  return matches.filter((match) => {
    if (sidoName) {
      const orgNm = match.metadata?.orgNm;
      const orgName = typeof orgNm === 'string' ? orgNm : orgNm == null ? '' : String(orgNm);
      if (!orgName.includes(sidoName)) return false;
    }

    if (filters.petType) {
      const upKindCd = match.metadata?.upKindCd;
      const code = typeof upKindCd === 'string' ? upKindCd : upKindCd == null ? '' : String(upKindCd);
      if (code !== filters.petType) return false;
    }

    return true;
  });
}

/** lastAi 이후 24시간 지났거나 lastAi가 없으면 기본 사용 가능 횟수, 아니면 서버의 todayAi 반환 */
async function getDailyAiRemaining(uid: string, signal?: AbortSignal): Promise<number> {
  const query = supabase
    .from('ai_search_usage')
    .select('last_ai, today_ai')
    .eq('user_id', uid);
  if (signal) query.abortSignal(signal);
  const { data, error } = await query.maybeSingle<AiSearchUsageRow>();

  if (error) {
    throw new Error(error.message);
  }

  const lastAi = typeof data?.last_ai === 'string' ? data.last_ai : '';
  const todayAi =
    typeof data?.today_ai === 'number' ? data.today_ai : DAILY_LIMIT;
  if (!lastAi) return DAILY_LIMIT;
  const lastTime = new Date(lastAi).getTime();
  if (Number.isNaN(lastTime) || Date.now() - lastTime >= TWENTY_FOUR_HOURS_MS) {
    return DAILY_LIMIT;
  }
  return Math.min(DAILY_LIMIT, Math.max(0, todayAi));
}

/** 검색 횟수 차감. lastAi를 현재 시간(ISO)으로, todayAi를 남은 횟수로 저장. */
async function decrementDailyAiRemaining(uid: string, remaining: number): Promise<number> {
  const newRemaining = Math.max(0, remaining - 1);
  const { error } = await supabase.from('ai_search_usage').upsert(
    {
      user_id: uid,
      last_ai: new Date().toISOString(),
      today_ai: newRemaining,
    },
    { onConflict: 'user_id' },
  );

  if (error) {
    throw new Error(error.message);
  }

  return newRemaining;
}

export function useSearchAnimal() {
  const { t } = useLanguage();
  const { user } = useAuth();
  const searchGeneration = useRef(0);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [usage, setUsage] = useState<{ uid: string; used: number } | null>(null);
  const uid = user?.uid;
  const dailyAiUsed = usage && usage.uid === uid ? usage.used : null;
  const searchWithFile = useCallback(async (
    file: File,
    appliedFilters: AiSearchFiltersValues,
    signal?: AbortSignal,
  ): Promise<SimilarMatch[] | null> => {
    if (!user) {
      setSearchError(t('AI 검색을 이용하려면 로그인이 필요합니다.', 'Sign in to use AI image search.'));
      return null;
    }
    const generation = ++searchGeneration.current;
    const obsolete = () => signal?.aborted || generation !== searchGeneration.current;
    setSearchError(null);
    try {
      const remaining = await getDailyAiRemaining(user.uid, signal);
      if (obsolete()) return null;
      if (remaining <= 0) {
        setSearchError(t(`검색 횟수(${DAILY_LIMIT}회)를 모두 사용했습니다. 24시간이 지나면 다시 이용할 수 있습니다.`, `You have used all ${DAILY_LIMIT} searches. Try again in 24 hours.`));
        return null;
      }
      const newRemaining = await decrementDailyAiRemaining(user.uid, remaining);
      if (generation === searchGeneration.current) setUsage({ uid: user.uid, used: DAILY_LIMIT - newRemaining });
      if (obsolete()) return null;
      const formData = new FormData();
      const hasFilters = Boolean(appliedFilters.sidoCd || appliedFilters.petType);
      formData.append('file', file);
      formData.append('topK', String(hasFilters ? FILTERED_TOP_K : DEFAULT_TOP_K));

      const res = await fetch(AI_SEARCH_URL, {
        method: 'POST',
        signal,
        body: formData,
      });
      const json = await res.json();
      if (obsolete()) return null;
      if (!res.ok) {
        setSearchError(json.error ?? json.details ?? t('검색에 실패했습니다.', 'Search failed.'));
        return null;
      }
      const rawMatches = Array.isArray(json.matches) ? json.matches as SimilarMatch[] : [];
      const matches = applyAiSearchFilters(rawMatches, appliedFilters).slice(0, DEFAULT_TOP_K);
      trackEvent('complete_ai_search', {
        result_count: matches.length,
        animal_type: appliedFilters.petType || undefined,
        region_used: Boolean(appliedFilters.sidoCd),
      });
      return matches;
    } catch (e) {
      if (obsolete()) return null;
      setSearchError(e instanceof Error ? e.message : t('검색 중 오류가 발생했습니다.', 'An error occurred during search.'));
      return null;
    }
  }, [user, t]);

  useEffect(() => {
    if (!uid) return;
    const controller = new AbortController();
    const generation = searchGeneration.current;
    getDailyAiRemaining(uid, controller.signal)
      .then((remaining) => {
        if (!controller.signal.aborted && generation === searchGeneration.current) setUsage({ uid, used: DAILY_LIMIT - remaining });
      })
      .catch(() => { if (!controller.signal.aborted && generation === searchGeneration.current) setUsage(null); });
    return () => {
      controller.abort();
      searchGeneration.current += 1;
    };
  }, [uid]);

  return { searchWithFile, searchError, dailyAiUsed, dailyLimit: DAILY_LIMIT };
}
