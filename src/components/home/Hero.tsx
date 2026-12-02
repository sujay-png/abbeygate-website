'use client';

import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import Image from 'next/image';
import useEmblaCarousel from 'embla-carousel-react';
import Autoplay from 'embla-carousel-autoplay';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '../ui/Button';

interface HeroSlide {
  id: number;
  title: string;
  description: string;
  /** Solid bg colour for the left content panel on desktop (md+) */
  desktopBgClass: string;
  /** Gradient that covers the full image on mobile so text is readable */
  mobileGradient: string;
  isDark: boolean;
  image: string;
  imageAlt: string;
  cta1: { label: string; href: string };
  cta2: { label: string; href: string };
}

const SLIDES: HeroSlide[] = [
  {
    id: 1,
    title: 'Welcome to Abbeygate Business!',
    description:
      'Our new site allows you to choose from our Abbeygate England crafted products, add your branding & customisations and order online!',
    desktopBgClass: 'md:bg-brand-soft',
    mobileGradient: 'bg-gradient-to-b from-[#C1DDDD]/90 via-[#C1DDDD]/75 to-[#C1DDDD]/30',
    isDark: false,
    image: '/images/hero/slide-1.jpg',
    imageAlt: 'Abbeygate Business crafted diaries and notebooks',
    cta1: { label: 'Shop Diaries', href: '/collection/diaries' },
    cta2: { label: 'Shop Notebooks', href: '/collection/notebooks' },
  },
  {
    id: 2,
    title: '2027 Business Diaries',
    description: 'Still time to order your branded 2027 diaries & matching notebooks',
    desktopBgClass: 'md:bg-[#452451]',
    mobileGradient: 'bg-gradient-to-b from-[#452451]/90 via-[#452451]/75 to-[#452451]/30',
    isDark: true,
    image: '/images/hero/slide-2.jpeg',
    imageAlt: 'Branded 2027 business diaries and matching notebooks',
    cta1: { label: 'Shop Diaries', href: '/collection/diaries' },
    cta2: { label: 'Get Inspiration', href: '/bespoke/personalisation' },
  },
  {
    id: 3,
    title: 'Corporate Gifts',
    description:
      'Still looking for stylish Christmas gifts for your best clients? Order online or Contact Us for customisations.',
    desktopBgClass: 'md:bg-brand-gold',
    mobileGradient: 'bg-gradient-to-b from-[#D1B051]/90 via-[#D1B051]/75 to-[#D1B051]/30',
    isDark: false,
    image: '/images/hero/slide-3.jpeg',
    imageAlt: 'Corporate Christmas gifts and custom leather goods',
    cta1: { label: 'Shop Gifts', href: '/custom-gifts' },
    cta2: { label: 'Request A Quote', href: '/quote' },
  },
];

const EMBLA_OPTIONS = { loop: true, watchDrag: true, duration: 45 };

export const Hero = () => {
  const [plugins] = useState(() => [
    Autoplay({ delay: 3000, stopOnInteraction: false, stopOnMouseEnter: true }),
  ]);
  const [emblaRef, emblaApi] = useEmblaCarousel(EMBLA_OPTIONS, plugins);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const scrollPrev = useCallback(() => emblaApi?.scrollPrev(), [emblaApi]);
  const scrollNext = useCallback(() => emblaApi?.scrollNext(), [emblaApi]);
  const scrollTo = useCallback((index: number) => emblaApi?.scrollTo(index), [emblaApi]);

  const onSelect = useCallback(() => {
    if (!emblaApi) return;
    setSelectedIndex(emblaApi.selectedScrollSnap());
  }, [emblaApi]);

  useEffect(() => {
    if (!emblaApi) return;
    emblaApi.on('init', onSelect);
    emblaApi.on('select', onSelect);
    emblaApi.on('reInit', onSelect);
    return () => {
      emblaApi.off('init', onSelect);
      emblaApi.off('select', onSelect);
      emblaApi.off('reInit', onSelect);
    };
  }, [emblaApi, onSelect]);

  return (
    <section
      className="group/hero relative w-full overflow-hidden bg-brand-cream"
      aria-roledescription="carousel"
      aria-label="Homepage Highlights"
    >
      <div className="overflow-hidden w-full touch-pan-y" ref={emblaRef}>
        <div className="flex w-full" style={{ willChange: 'transform', backfaceVisibility: 'hidden' }}>
          {SLIDES.map((slide, index) => (
            <div key={slide.id} className="flex-[0_0_100%] min-w-0">
              {/*
               * Layout:
               *  Mobile  — full-bleed photo, brand gradient over full image, content pinned to top-left
               *  Desktop — 5-col solid brand panel left | 7-col photo right
               */}
              {/*
               * Height ≈ 60% of the old full-viewport hero. Clamped with a hard max so
               * very tall viewports (e.g. Googlebot's rendering viewport) don't blow the
               * slide up to thousands of px and push the copy off-screen.
               */}
              <div
                className="relative h-(--hero-h) md:grid md:grid-cols-12"
                style={{ '--hero-h': 'clamp(420px, calc((100svh - var(--site-header-h, 80px)) * 0.6), 540px)' } as CSSProperties}
              >
                {/* Full-bleed photo — always covers entire slide */}
                <div className="absolute inset-0 md:col-span-7 md:col-start-6 md:row-start-1 md:relative md:inset-auto md:h-full">
                  <Image
                    src={slide.image}
                    alt={slide.imageAlt}
                    fill
                    priority={index === 0}
                    loading={index === 0 ? 'eager' : 'lazy'}
                    quality={80}
                    sizes="(max-width: 768px) 100vw, 60vw"
                    className="object-cover object-center"
                  />
                  {/* Mobile-only: gradient scrim so text is legible over the photo */}
                  <div
                    className={`md:hidden absolute inset-0 ${slide.mobileGradient} pointer-events-none`}
                    aria-hidden="true"
                  />
                </div>

                {/* Content panel
                 *  Mobile:  absolute, top-left, transparent bg (gradient above handles contrast)
                 *  Desktop: in-flow 5-col solid brand colour
                 */}
                <div
                  className={`
                    absolute inset-0 z-10
                    md:static md:col-span-5 md:col-start-1 md:row-start-1
                    ${slide.desktopBgClass}
                    flex flex-col justify-center
                    px-7 pt-8 pb-12
                    md:py-10 md:pl-20 md:pr-8
                    lg:pl-28 lg:pr-10 xl:pl-32
                  `}
                >
                  {index === 0 ? (
                    <h1
                      className={`font-josefin text-[28px] sm:text-[34px] lg:text-[40px] font-bold leading-[1.18] mb-3 md:mb-4 ${
                        slide.isDark ? 'text-white' : 'text-brand-primary-dark'
                      }`}
                    >
                      {slide.title}
                    </h1>
                  ) : (
                    <h2
                      className={`font-josefin text-[28px] sm:text-[34px] lg:text-[40px] font-bold leading-[1.18] mb-3 md:mb-4 ${
                        slide.isDark ? 'text-white' : 'text-brand-primary-dark'
                      }`}
                    >
                      {slide.title}
                    </h2>
                  )}

                  <p
                    className={`font-work text-[15px] sm:text-[17px] leading-relaxed mb-7 md:mb-8 max-w-sm md:max-w-md ${
                      slide.isDark ? 'text-white/95' : 'text-brand-primary-dark'
                    }`}
                  >
                    {slide.description}
                  </p>

                  <div className="flex flex-row flex-wrap gap-3 sm:gap-4">
                    <Button
                      href={slide.cta1.href}
                      variant={slide.isDark ? 'white' : 'primary'}
                      className="text-[14px] sm:text-[15px] px-5 sm:px-6"
                    >
                      {slide.cta1.label}
                    </Button>
                    <Button
                      href={slide.cta2.href}
                      variant="outline"
                      className={`text-[14px] sm:text-[15px] px-5 sm:px-6 ${
                        slide.isDark
                          ? '!border-white !text-white hover:!bg-white/15'
                          : 'bg-white/70 hover:bg-white'
                      }`}
                    >
                      {slide.cta2.label}
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Hover-reveal side arrows (desktop only) */}
      <button
        type="button"
        onClick={scrollPrev}
        className="hidden sm:flex items-center justify-center absolute left-3 md:left-4 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-white/75 hover:bg-white text-brand-primary-dark shadow-sm opacity-0 group-hover/hero:opacity-100 focus:opacity-100 transition-opacity duration-200"
        aria-label="Previous slide"
      >
        <ChevronLeft className="w-5 h-5" strokeWidth={1.75} />
      </button>
      <button
        type="button"
        onClick={scrollNext}
        className="hidden sm:flex items-center justify-center absolute right-3 md:right-4 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-white/75 hover:bg-white text-brand-primary-dark shadow-sm opacity-0 group-hover/hero:opacity-100 focus:opacity-100 transition-opacity duration-200"
        aria-label="Next slide"
      >
        <ChevronRight className="w-5 h-5" strokeWidth={1.75} />
      </button>

      {/* Dots — bottom of image area on mobile, centred under photo panel on desktop */}
      <div className="absolute bottom-6 left-7 md:left-[70.83%] md:-translate-x-1/2 md:bottom-5 z-20 flex items-center gap-2">
        {SLIDES.map((slide, index) => (
          <button
            key={slide.id}
            type="button"
            onClick={() => scrollTo(index)}
            className={`h-2 rounded-full transition-all duration-300 border-0 p-0 shadow-xs ${
              index === selectedIndex
                ? 'w-6 bg-brand-primary'
                : 'w-2 bg-white/70 hover:bg-white'
            }`}
            aria-label={`Go to slide ${index + 1}`}
          />
        ))}
      </div>
    </section>
  );
};
