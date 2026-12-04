'use client';

export type AnalyticsEventName =
  | 'view_animal_list'
  | 'view_animal_detail'
  | 'save_animal'
  | 'complete_ai_search'
  | 'search_animal_text'
  | 'share_animal'
  | 'click_adoption_phone';

type AnalyticsValue = string | number | boolean;
type AnalyticsParams = Record<string, AnalyticsValue | undefined>;
type TagCommand =
  | ['js', Date]
  | ['config', string]
  | ['event', AnalyticsEventName, AnalyticsParams];

const measurementId = 'G-9P3M59NTFM';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...command: TagCommand) => void;
  }
}

function analyticsEnabled(): boolean {
  return process.env.NODE_ENV === 'production' &&
    ['matchichi.com', 'www.matchichi.com'].includes(window.location.hostname);
}

export function initializeAnalytics(): void {
  if (!analyticsEnabled()) return;
  if (document.getElementById('matchichi-ga4')) return;

  const queue = window.dataLayer ??= [];
  window.gtag ??= function () {
    // Google 태그는 명령을 arguments 객체로 받아 순서대로 처리한다.
    // eslint-disable-next-line prefer-rest-params
    queue.push(arguments);
  };
  window.gtag('js', new Date());
  window.gtag('config', measurementId);

  const script = document.createElement('script');
  script.id = 'matchichi-ga4';
  script.async = true;
  script.fetchPriority = 'low';
  script.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}`;
  document.head.appendChild(script);
}

export function trackEvent(
  eventName: AnalyticsEventName,
  params: AnalyticsParams = {},
): void {
  if (typeof window === 'undefined') return;

  const definedParams = Object.fromEntries(
    Object.entries(params).filter((entry): entry is [string, AnalyticsValue] => entry[1] !== undefined),
  );

  if (process.env.NODE_ENV === 'development') {
    console.debug('[analytics]', eventName, definedParams);
  }

  if (analyticsEnabled()) window.gtag?.('event', eventName, definedParams);
}
