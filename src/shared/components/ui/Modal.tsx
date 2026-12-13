'use client';

import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/shared/utils/cn';
import { useSmartModalViewport } from '@/shared/hooks/useSmartModalViewport';
import { useBodyScrollLock } from '@/shared/hooks/useBodyScrollLock';
import { useAnimatedPresence } from '@/shared/hooks/useAnimatedPresence';

interface ModalProps {
  open: boolean;
  title?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  footerClassName?: string;
  onClose: () => void;
  className?: string;
  panelClassName?: string;
  headerClassName?: string;
  titleClassName?: string;
  bodyClassName?: string;
  closeButtonClassName?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  theme?: 'light' | 'dark';
  /** Limit automatic mobile scrolling to text-entry controls. */
  focusScrollMode?: 'default' | 'text-entry';
}

const sizes = {
  sm: 'max-w-md',
  md: 'max-w-xl',
  lg: 'max-w-3xl',
  xl: 'max-w-5xl',
};

function isFormControl(element: Element | null): element is HTMLElement {
  return Boolean(element?.matches('input, textarea, select, [role="combobox"], [contenteditable="true"]'));
}

export function Modal({ open, title, children, footer, footerClassName, onClose, className, panelClassName, headerClassName, titleClassName, bodyClassName, closeButtonClassName, size = 'md', theme = 'light', focusScrollMode = 'default' }: ModalProps) {
  const viewport = useSmartModalViewport(16);
  const mounted = useAnimatedPresence(open);
  const panelRef = useRef<HTMLElement>(null);
  const scrollAreaRef = useRef<HTMLDivElement>(null);

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;

    let timeout = 0;

    function keepFocusedControlVisible(target?: EventTarget | null) {
      const element = target instanceof Element ? target : document.activeElement;
      const scrollArea = scrollAreaRef.current;

      // Cancel a queued scroll when the user moves to a different control.
      if (focusScrollMode === 'text-entry') window.clearTimeout(timeout);
      if (!isFormControl(element) || !scrollArea?.contains(element)) return;
      if (focusScrollMode === 'text-entry' && !element.matches('textarea, [contenteditable="true"], input:not([type]), input:is([type="text"],[type="search"],[type="email"],[type="number"],[type="tel"],[type="url"],[type="password"])')) return;

      const viewportWidth = window.visualViewport?.width ?? window.innerWidth;
      if (viewportWidth > 768) return;

      window.clearTimeout(timeout);
      timeout = window.setTimeout(() => {
        const currentScrollArea = scrollAreaRef.current;
        if (!currentScrollArea?.contains(element)) return;
        if (focusScrollMode === 'text-entry' && document.activeElement !== element) return;

        const areaRect = currentScrollArea.getBoundingClientRect();
        const controlRect = element.getBoundingClientRect();
        const safeOffset = 18;
        if (focusScrollMode === 'text-entry' && controlRect.top >= areaRect.top && controlRect.bottom <= areaRect.bottom) return;
        const nextTop = currentScrollArea.scrollTop + controlRect.top - areaRect.top - safeOffset;

        currentScrollArea.scrollTo({
          top: Math.max(0, nextTop),
          behavior: focusScrollMode === 'text-entry' && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        });
      }, 180);
    }

    function onFocusIn(event: FocusEvent) {
      keepFocusedControlVisible(event.target);
    }

    function onViewportChange() {
      keepFocusedControlVisible();
    }

    function cancelPendingScroll() { window.clearTimeout(timeout); }

    const panel = panelRef.current;
    panel?.addEventListener('focusin', onFocusIn);
    if (focusScrollMode === 'text-entry') panel?.addEventListener('pointerdown', cancelPendingScroll, true);
    window.visualViewport?.addEventListener('resize', onViewportChange);
    if (focusScrollMode === 'default') window.visualViewport?.addEventListener('scroll', onViewportChange);

    return () => {
      window.clearTimeout(timeout);
      panel?.removeEventListener('focusin', onFocusIn);
      panel?.removeEventListener('pointerdown', cancelPendingScroll, true);
      window.visualViewport?.removeEventListener('resize', onViewportChange);
      window.visualViewport?.removeEventListener('scroll', onViewportChange);
    };
  }, [open, focusScrollMode]);

  if (!mounted || typeof document === 'undefined') return null;

  const isDark = theme === 'dark';

  return createPortal(
    <div
      data-lcb-scroll-lock-overlay="true"
      data-theme={theme}
      data-state={open ? 'open' : 'closed'}
      aria-hidden={!open}
      className={cn('lcb-modal-overlay fixed z-[100] flex items-start justify-center overflow-hidden bg-black/70 p-3 backdrop-blur-sm sm:items-center sm:p-4', !open && 'pointer-events-none', className)}
      style={{
        top: viewport.offsetTop,
        left: viewport.offsetLeft,
        width: viewport.width,
        height: viewport.height,
      }}
      onMouseDown={open ? onClose : undefined}
    >
      <section
        ref={panelRef}
        data-state={open ? 'open' : 'closed'}
        role="dialog"
        aria-modal="true"
        aria-label={title ?? 'Ventana de diálogo'}
        className={cn(
          'lcb-modal-panel my-auto flex w-full min-w-0 flex-col overflow-hidden rounded-sm border shadow-dark',
          sizes[size],
          isDark ? 'border-white/10 bg-[#191919] text-white skeleton-dark' : 'border-neutral-200 bg-white text-central-carbon',
          panelClassName,
        )}
        style={{ maxHeight: viewport.maxHeight }}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className={cn("flex shrink-0 items-start justify-between gap-4 border-b border-current/10 px-3.5 py-3 sm:px-5 sm:py-4", headerClassName)}>
          {title ? <h2 className={cn("min-w-0 text-[18px] font-semibold tracking-tight sm:text-[20px]", titleClassName)}>{title}</h2> : <span />}
          <button className={cn("shrink-0 rounded-full p-2 text-current/70 transition duration-200 hover:bg-current/10 hover:text-current", closeButtonClassName)} onClick={onClose} aria-label="Cerrar modal">
            <X size={20} />
          </button>
        </div>
        <div
          ref={scrollAreaRef}
          className={cn("keyboard-aware-scroll custom-scrollbar min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden px-3.5 py-3.5 pb-[calc(.875rem+env(safe-area-inset-bottom))] sm:px-5 sm:py-4", bodyClassName)}
        >
          {children}
        </div>
        {footer ? <footer className={cn('shrink-0', footerClassName)}>{footer}</footer> : null}
      </section>
    </div>,
    document.body,
  );
}
