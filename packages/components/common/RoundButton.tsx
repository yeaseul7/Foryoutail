'use client';

import Link from 'next/link';
import type { ButtonHTMLAttributes } from 'react';

interface RoundButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> {
  to?: string;
  onClick?: () => void;
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'icon';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  bgcolor?: string;
  hoverColor?: string;
  borderColor?: string;
  textColor?: string;
}

export default function RoundButton({
  to, variant = 'outline', size = 'md', loading, disabled, children,
  bgcolor, hoverColor, borderColor, textColor, className, onClick, type = 'button', ...props
}: RoundButtonProps) {
  const classes = ['ui-button', `ui-button-${variant}`, bgcolor, hoverColor, borderColor, textColor, className].filter(Boolean).join(' ');
  const content = <>{loading && <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" />}{children}</>;
  if (to && !disabled && !loading) {
    return <Link href={to} data-size={size} className={classes} aria-label={props['aria-label']} onClick={onClick}>{content}</Link>;
  }
  return <button {...props} type={type} disabled={disabled || loading} aria-busy={loading || undefined} onClick={onClick} data-size={size} className={classes}>{content}</button>;
}
