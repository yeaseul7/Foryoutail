const ONE_HOUR_MS = 60 * 60 * 1000;
const ONE_DAY_MS = 24 * ONE_HOUR_MS;

const dateFormatters = {
  'ko-KR': new Intl.DateTimeFormat('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' }),
  'en-US': new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'short', day: 'numeric' }),
};

export function formatCommunityPostDate(
  createdAt: string,
  locale: 'ko-KR' | 'en-US' = 'ko-KR',
): string {
  const createdTime = new Date(createdAt).getTime();
  const elapsed = Date.now() - createdTime;

  if (Number.isFinite(createdTime) && elapsed >= 0 && elapsed < ONE_DAY_MS) {
    const hours = Math.max(1, Math.floor(elapsed / ONE_HOUR_MS));
    return locale === 'en-US'
      ? `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`
      : `${hours}시간 전`;
  }

  return dateFormatters[locale].format(createdTime);
}
