'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useLanguage } from '@/lib/i18n/language';

const FOOTER_LINKS = {
  둘러보기: [
    { label: '입양 공고', href: '/' },
  ],
  서비스: [
    { label: '회원가입', href: '/register' },
    { label: '건의함', href: '/feedback' },
  ],
  정책: [
    { label: '개인정보처리방침', href: '/privacy' },
    { label: '서비스 이용약관', href: '/terms' },
  ],
} as const;

export default function PageFooter() {
  const { isEnglish } = useLanguage();
  const footerLinks = isEnglish
    ? {
        Explore: [{ label: 'Adoption listings', href: '/' }],
        Service: [{ label: 'Sign up', href: '/register' }, { label: 'Feedback', href: '/feedback' }],
        Policies: [{ label: 'Privacy Policy', href: '/privacy' }, { label: 'Terms of Service', href: '/terms' }],
      }
    : FOOTER_LINKS;

  return (
    <footer className="w-full bg-white border-t border-border">
      <div className="site-container py-8">
        <div className="flex flex-col gap-8 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex max-w-sm flex-col items-center gap-3 text-center sm:items-start sm:text-left">
            <Link href="/" className="flex items-center gap-2 rounded focus:outline-none focus:ring-2 focus:ring-primary1/30">
              <Image
                src="/static/images/matchichi-logo.png?v=3"
                alt="matchichi logo"
                width={202}
                height={56}
                className="-my-3 h-14 w-auto object-contain"
              />
            </Link>
            <p className="text-xs leading-6 text-text2">
              {isEnglish ? 'Find shelter animal adoption listings across South Korea.' : '유기동물 공고를 빠르고 편하게 찾을 수 있는 서비스'}
            </p>
            <a
              href="https://www.instagram.com/earlys_day/"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 rounded text-text2 transition-colors hover:text-primary-ink focus:outline-none focus:ring-2 focus:ring-primary1/30"
              aria-label={isEnglish ? 'matchichi Instagram' : 'matchichi 인스타그램'}
            >
              <span className="text-xs">Instagram</span>
            </a>
            <a
              href="mailto:kkosunnaekr1@gmail.com"
              className="flex items-center gap-2 rounded text-text2 transition-colors hover:text-primary-ink focus:outline-none focus:ring-2 focus:ring-primary1/30"
              aria-label={isEnglish ? 'Email matchichi' : 'matchichi 이메일'}
            >
              <span className="text-xs">kkosunnaekr1@gmail.com</span>
            </a>
          </div>
          <div className="grid grid-cols-2 gap-8 min-[500px]:grid-cols-3 sm:gap-10">
            {Object.entries(footerLinks).map(([title, links]) => (
              <div key={title} className="min-w-0">
                <h3 className="mb-3 text-sm font-bold text-text1">{title}</h3>
                <ul className="flex flex-col gap-2">
                  {links.map(({ label, href }: { label: string; href: string }) => (
                    <li key={href}>
                      <Link
                        href={href}
                        className="break-words rounded text-xs text-text2 hover:text-primary-ink hover:underline focus:outline-none focus:ring-2 focus:ring-primary1/30"
                      >
                        {label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-8 flex flex-col items-center gap-1 border-t border-border pt-6 text-center text-xs text-text2">
          <div>created by lee yeaseul</div>
          <div>© copyright 2025. All rights reserved.</div>
        </div>
      </div>
    </footer>
  );
}
