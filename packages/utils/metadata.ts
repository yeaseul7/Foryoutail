import { Metadata } from 'next';
import { normalizeAnimalImageUrl } from './imageSource';

/**
 * HTML에서 텍스트를 추출합니다.
 */
export function extractText(html: string | undefined): string {
  if (!html) return '';
  return html
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * HTML에서 첫 번째 이미지 URL을 추출합니다.
 */
export function extractFirstImage(html: string | undefined): string | null {
  if (!html || typeof html !== 'string') {
    return null;
  }
  const imgRegex = /<img[^>]+src=["']([^"']+)["'][^>]*>/i;
  const match = html.match(imgRegex);
  return match && match[1] ? match[1] : null;
}

// All public metadata uses the same origin, including builds on preview hosts.
export function getBaseUrl(): string {
  return 'https://matchichi.com';
}

export function normalizeImageUrl(
  imageUrl: string | null | undefined,
  baseUrl: string,
  defaultImagePath: string = '/static/images/matchichi-social.png?v=3',
): string {
  if (!imageUrl) {
    return `${baseUrl}${defaultImagePath}`;
  }

  const safeImageUrl = normalizeAnimalImageUrl(imageUrl).replace(/^http:\/\//, 'https://');

  if (safeImageUrl.startsWith('/')) {
    return `${baseUrl}${safeImageUrl}`;
  }

  if (safeImageUrl.startsWith('https://')) {
    return safeImageUrl;
  }

  return `${baseUrl}/${safeImageUrl}`;
}


export interface GenerateMetadataOptions {
  title: string;
  description: string;
  imageUrl?: string | null;
  url: string;
  type?: 'website' | 'article';
  siteName?: string;
  locale?: string;
  defaultImagePath?: string;
  includeCanonical?: boolean;
  includeTwitterCreator?: boolean;
  includeOtherOgTags?: boolean;
  imageAlt?: string;
  imageWidth?: number;
  imageHeight?: number;
}


export function generateMetadata(options: GenerateMetadataOptions): Metadata {
  const {
    title,
    description,
    imageUrl,
    url,
    type = 'website',
    siteName = 'matchichi',
    locale = 'ko_KR',
    defaultImagePath = '/static/images/matchichi-social.png?v=3',
    includeCanonical = true, // 기본값을 true로 추천 (SEO 중복 방지)
    includeTwitterCreator = false,
    imageAlt,
    imageWidth = 1200,
    imageHeight = 630,
  } = options;

  const baseUrl = getBaseUrl();
  const normalizedImageUrl = normalizeImageUrl(imageUrl, baseUrl, defaultImagePath);
  const imageAltText = imageAlt || `${title} - matchichi`;
  const fullTitle = title.toLocaleLowerCase().startsWith(`${siteName.toLocaleLowerCase()} |`)
    ? title
    : `${title} | ${siteName}`;

  // 160자 제한으로 설명문 최적화
  const truncatedDescription = extractText(description)?.substring(0, 160) || '';

  return {
    // 루트 layout의 title template과 중복으로 서비스명이 붙지 않도록 한다.
    title: { absolute: fullTitle },
    description: truncatedDescription,
    metadataBase: new URL(baseUrl),
    alternates: includeCanonical ? { canonical: url } : undefined,
    openGraph: {
      title,
      description: truncatedDescription,
      url,
      siteName,
      images: [
        {
          url: normalizedImageUrl,
          width: imageWidth,
          height: imageHeight,
          alt: imageAltText,
        },
      ],
      locale,
      type,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description: truncatedDescription,
      images: [normalizedImageUrl],
      creator: includeTwitterCreator ? '@kkosunnae' : undefined,
    },
    // 로봇 제어 (필요 시 추가)
    robots: {
      index: true,
      follow: true,
    },
  };
}


export function generateDefaultMetadata(
  defaultTitle: string,
  defaultDescription: string,
  url: string,
  options?: {
    type?: 'website' | 'article';
    defaultImagePath?: string;
    includeCanonical?: boolean;
    includeTwitterCreator?: boolean;
    imageWidth?: number;
    imageHeight?: number;
  },
): Metadata {
  const {
    type = 'website',
    defaultImagePath = '/static/images/matchichi-social.png?v=3',
    includeCanonical = true,
    includeTwitterCreator = false,
    imageWidth = 1200,
    imageHeight = 630,
  } = options || {};

  return generateMetadata({
    title: defaultTitle,
    description: defaultDescription,
    url,
    type,
    defaultImagePath,
    includeCanonical,
    includeTwitterCreator,
    imageAlt: 'matchichi',
    imageWidth,
    imageHeight,
  });
}
