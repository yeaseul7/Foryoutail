'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

interface NavLinkProps {
  to: string;
  activeClassName?: string;
  isActive?: (match: boolean, location: { pathname: string }) => boolean;
  children: React.ReactNode;
  className?: string;
  [key: string]: unknown;
}

export default function NavLink({
  to,
  activeClassName = '',
  isActive,
  children,
  className = '',
  ...rest
}: NavLinkProps) {
  const pathname = usePathname();

  // 기본 매칭: 현재 경로가 to를 포함하거나 정확히 일치하면 active
  const defaultMatch = pathname === to || pathname.startsWith(`${to}/`);
  const match = isActive ? isActive(defaultMatch, { pathname }) : defaultMatch;

  return (
    <Link href={to} className={`ui-tab ${className} ${match ? activeClassName : ''}`} aria-current={match ? 'page' : undefined} {...rest}>
      {children}
    </Link>
  );
}
