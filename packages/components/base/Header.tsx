'use client';

import RoundButton from '../common/RoundButton';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import LoginModal from '../auth/LoginModal';
import HeaderUserIcon from './HeaderUserIcon';
import { useAuth } from '@/lib/supabase/auth';
import Link from 'next/link';
import Image from 'next/image';
import NavLink from '../common/NavLink';
import { usePathname } from 'next/navigation';
import { useLanguage } from '@/lib/i18n/language';
import { MdClose, MdMenu } from 'react-icons/md';

interface HeaderProps {
  visibleHeaderButtons?: boolean;
}

const subscribeToHydration = () => () => {};

export default function Header({ visibleHeaderButtons = true }: HeaderProps) {
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const pathname = usePathname();
  const { language, setLanguage, isEnglish } = useLanguage();
  const { user, loading } = useAuth();
  const isHydrated = useSyncExternalStore(
    subscribeToHydration,
    () => true,
    () => false,
  );

  const openLoginModal = useCallback(() => {
    setIsLoginModalOpen((prev) => !prev);
  }, []);

  const menuTrigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!isMobileMenuOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMobileMenuOpen(false);
        menuTrigger.current?.focus();
      }
    };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [isMobileMenuOpen]);

  const menus = [
    { href: '/', label: isEnglish ? 'Adopt' : '입양하기', active: pathname === '/' || /^\/\d+$/.test(pathname) },
    { href: '/adoption-products', label: isEnglish ? 'Adoption supplies' : '추천템', active: pathname === '/adoption-products' },
  ];

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border bg-surface">
      <div className="site-container flex h-[var(--header-height)] items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1 md:gap-8">
          <button
            type="button"
            ref={menuTrigger}
            onClick={() => setIsMobileMenuOpen((open) => !open)}
            className="flex h-10 w-10 items-center justify-center rounded-full text-2xl text-text1 transition hover:bg-primary-soft md:hidden"
            aria-label={isEnglish ? 'Open menu' : '메뉴 열기'}
            aria-expanded={isMobileMenuOpen}
          >
            {isMobileMenuOpen ? <MdClose aria-hidden /> : <MdMenu aria-hidden />}
          </button>
          <Link
            href="/"
            className="flex min-w-0 items-center"
          >
            <Image
              src="/static/images/matchichi-logo.png?v=3"
              alt="matchichi"
              width={260}
              height={72}
              priority
              className="h-9 w-auto object-contain md:h-12"
            />
          </Link>

          <nav className="hidden items-center gap-5 md:flex" aria-label={isEnglish ? 'Main menu' : '주 메뉴'}>
            {menus.map((menu) => <NavLink key={menu.href} to={menu.href} isActive={() => menu.active}>{menu.label}</NavLink>)}
          </nav>
        </div>
        {visibleHeaderButtons && (
          <div className="flex gap-1 items-center sm:gap-2">
            <div
              className="ui-segmented"
              role="group"
              aria-label={isEnglish ? 'Select language' : '언어 선택'}
            >
              <button
                type="button"
                disabled={!isHydrated}
                onClick={() => setLanguage('ko')}
                aria-pressed={language === 'ko'}
              >
                KR
              </button>
              <button
                type="button"
                disabled={!isHydrated}
                onClick={() => setLanguage('en')}
                aria-pressed={language === 'en'}
              >
                EN
              </button>
            </div>
            {!loading && (
              <>
                {user ? (
                  <div className="flex items-center">
                    <HeaderUserIcon />
                  </div>
                ) : (
                  <RoundButton variant="primary" size="sm" onClick={openLoginModal}>
                    {isEnglish ? 'Log in' : '로그인'}
                  </RoundButton>
                )}
              </>
            )}
          </div>
        )}
      </div>
      {isMobileMenuOpen && (
        <>
          <button type="button" className="fixed inset-0 top-[var(--header-height)] z-40 cursor-default bg-black/10 md:hidden" onClick={() => setIsMobileMenuOpen(false)} aria-label={isEnglish ? 'Close menu' : '메뉴 닫기'} />
          <nav className="absolute left-4 top-full z-50 w-44 overflow-hidden rounded-2xl border border-border bg-white p-1.5 text-sm font-bold shadow-dropdown md:hidden" aria-label={isEnglish ? 'Main menu' : '주 메뉴'}>
            {menus.map((menu) => <Link key={menu.href} href={menu.href} aria-current={menu.active ? 'page' : undefined} onClick={() => setIsMobileMenuOpen(false)} className="block rounded-md px-4 py-3 hover:bg-surface-muted aria-[current=page]:bg-primary-soft aria-[current=page]:text-primary-ink">{menu.label}</Link>)}
          </nav>
        </>
      )}
      {isLoginModalOpen && (
        <LoginModal onClose={() => setIsLoginModalOpen(false)} />
      )}
    </header>
  );
}
