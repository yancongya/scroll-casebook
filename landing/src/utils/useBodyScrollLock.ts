import { useEffect } from 'react';

// Reference-counted body scroll lock so stacked overlays (guide + modal) restore correctly
let lockCount = 0;
let savedOverflow = '';
let savedPaddingRight = '';

function applyLock(): void {
  const body = document.body;
  const scrollbarGap = window.innerWidth - document.documentElement.clientWidth;
  savedOverflow = body.style.overflow;
  savedPaddingRight = body.style.paddingRight;
  body.style.overflow = 'hidden';
  if (scrollbarGap > 0) body.style.paddingRight = `${scrollbarGap}px`;
}

function releaseLock(): void {
  const body = document.body;
  body.style.overflow = savedOverflow;
  body.style.paddingRight = savedPaddingRight;
}

/** Freeze background scrolling while a full-screen overlay is open. */
export function useBodyScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    if (lockCount === 0) applyLock();
    lockCount += 1;
    return () => {
      lockCount = Math.max(0, lockCount - 1);
      if (lockCount === 0) releaseLock();
    };
  }, [active]);
}
