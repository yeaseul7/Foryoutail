const ANIMAL_IMAGE_HOSTS = new Set([
  'openapi.animal.go.kr',
  'www.animal.go.kr',
]);

export function isAnimalApiImageUrl(src?: string | null): boolean {
  if (!src) return false;

  try {
    return ANIMAL_IMAGE_HOSTS.has(new URL(src).hostname);
  } catch {
    return src.includes('openapi.animal.go.kr') || src.includes('www.animal.go.kr');
  }
}

export function normalizeAnimalImageUrl(src: string): string {
  if (!isAnimalApiImageUrl(src)) return src;

  try {
    const url = new URL(src);
    const downloadPath = '/openapi/service/rest/fileDownloadSrvc';
    if (url.hostname === 'openapi.animal.go.kr' && url.pathname.startsWith(downloadPath + '/files/shelter/')) {
      const official = new URL('https://www.animal.go.kr/front/fileMng/imageView.do');
      official.searchParams.set('f', url.pathname.slice(downloadPath.length));
      return official.href;
    }
    if (url.protocol === 'http:') {
      url.protocol = 'https:';
    }
    return url.toString();
  } catch {
    return src.replace(/^http:\/\/(?=(?:openapi|www)\.animal\.go\.kr)/, 'https://');
  }
}

export function shouldBypassNextImageOptimization(src?: string | null): boolean {
  if (!src) return false;
  return src.startsWith('/static/') || isAnimalApiImageUrl(src);
}
