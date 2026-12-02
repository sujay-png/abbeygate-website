'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * Horizontal product rail with hidden scrollbar and always-visible
 * left/right arrow buttons. Children are the individual slide items.
 */
export const ProductScroller = ({ children }: { children: ReactNode }) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(true);

  const updateArrows = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    setCanPrev(el.scrollLeft > 4);
    setCanNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    updateArrows();
    el.addEventListener('scroll', updateArrows, { passive: true });
    const ro = new ResizeObserver(updateArrows);
    ro.observe(el);
    return () => {
      el.removeEventListener('scroll', updateArrows);
      ro.disconnect();
    };
  }, [updateArrows]);

  const scrollByPage = (dir: 1 | -1) => {
    const el = trackRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth * 0.9, behavior: 'smooth' });
  };

  const arrowBase =
    'absolute top-[38%] -translate-y-1/2 z-10 flex items-center justify-center w-11 h-11 rounded-full ' +
    'bg-brand-primary text-white shadow-md transition-all duration-200 ' +
    'hover:bg-brand-primary-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary ' +
    'disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-brand-primary';

  return (
    <div className="relative">
      <div
        ref={trackRef}
        className="flex flex-nowrap gap-5 md:gap-6 overflow-x-auto pb-2 snap-x snap-mandatory scrollbar-none"
      >
        {children}
      </div>

      <button
        type="button"
        onClick={() => scrollByPage(-1)}
        disabled={!canPrev}
        aria-label="Scroll products left"
        className={`${arrowBase} left-1 lg:-left-5`}
      >
        <ChevronLeft className="w-6 h-6" strokeWidth={2} />
      </button>
      <button
        type="button"
        onClick={() => scrollByPage(1)}
        disabled={!canNext}
        aria-label="Scroll products right"
        className={`${arrowBase} right-1 lg:-right-5`}
      >
        <ChevronRight className="w-6 h-6" strokeWidth={2} />
      </button>
    </div>
  );
};
