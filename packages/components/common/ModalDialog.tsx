'use client';

import { useLanguage } from '@/lib/i18n/language';
import { type ReactNode, useLayoutEffect, useRef } from 'react';

interface ModalDialogProps {
  label: string;
  className: string;
  onDismiss?: () => void;
  dismissOnBackdrop?: boolean;
  children: ReactNode;
}

export default function ModalDialog({ label, className, children, onDismiss, dismissOnBackdrop }: ModalDialogProps) {
  const { t } = useLanguage();
  const ref = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    dialog.querySelector<HTMLElement>('[data-initial-focus]')?.focus();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      className={`modal-dialog fixed inset-0 m-0 h-dvh w-full max-h-none max-w-none items-end justify-center border-0 bg-transparent p-0 text-inherit open:flex sm:items-center ${className}`}
      onCancel={(event) => { event.preventDefault(); onDismiss?.(); }}
    >
      {children}
      {dismissOnBackdrop && <button
        type="button"
        tabIndex={-1}
        aria-label={t('배경을 눌러 닫기', 'Close dialog backdrop')}
        disabled={!onDismiss}
        className="absolute inset-0 -z-10 cursor-default"
        onClick={onDismiss}
      />}
    </dialog>
  );
}
