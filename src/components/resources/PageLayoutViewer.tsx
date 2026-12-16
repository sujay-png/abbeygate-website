'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useLenis } from 'lenis/react';
import { Check, Plus } from 'lucide-react';
import type { PageLayoutSection } from '@/data/internal-page-layouts';
import { Modal } from '@/components/ui/Modal';
import { Container } from '@/components/ui/Container';

const GROUPS = [
  { type: 'diaries', title: 'Diaries' },
  { type: 'notebooks', title: 'Notebooks' },
] as const;

type Preview = { src: string; alt: string };

const FeatureList = ({ title, items, icon }: { title: string; items: string[]; icon?: 'check' | 'plus' }) => (
  <div>
    <h4 className="mb-4 font-bold text-brand-primary-dark">{title}</h4>
    <ul className="space-y-2.5">
      {items.map((item) => (
        <li key={item} className="flex gap-2.5 text-[15px] leading-snug text-brand-body/80">
          {icon === 'check' && <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-accent" aria-hidden="true" />}
          {icon === 'plus' && <Plus className="mt-0.5 h-4 w-4 shrink-0 text-brand-grey" aria-hidden="true" />}
          <span>{item}</span>
        </li>
      ))}
    </ul>
  </div>
);

const FormatsTable = ({ section }: { section: PageLayoutSection }) => (
  <table className="w-full text-left text-[14px]">
    <caption className="sr-only">Layouts available in {section.name} {section.type}</caption>
    <thead className="border-b border-[var(--brand-border)] text-brand-grey">
      <tr>
        {['Size', 'Layout', 'Pages', 'Paper'].map((heading) => (
          <th key={heading} scope="col" className="py-2.5 pr-3 font-medium">{heading}</th>
        ))}
        <th scope="col" className="hidden py-2.5 font-medium sm:table-cell">Cover size</th>
      </tr>
    </thead>
    <tbody>
      {section.formats.map((f) => (
        <tr key={`${f.size}-${f.format}-${f.paper}`} className="border-b border-[var(--brand-border)] text-brand-body">
          <th scope="row" className="py-2.5 pr-3 font-bold">
            {f.size}
            {f.edition && <span className="ml-1.5 font-normal text-brand-grey">{f.edition}</span>}
            {f.coverSize && <span className="block text-[12px] font-normal text-brand-grey sm:hidden">{f.coverSize}</span>}
          </th>
          <td className="py-2.5 pr-3">{f.format}</td>
          <td className="py-2.5 pr-3">{f.pages ?? '—'}</td>
          <td className="py-2.5 pr-3">{f.paper}</td>
          <td className="hidden py-2.5 sm:table-cell">{f.coverSize ?? '—'}</td>
        </tr>
      ))}
    </tbody>
  </table>
);

export function PageLayoutViewer({ sections }: { sections: PageLayoutSection[] }) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const lenis = useLenis();

  // Arriving from a product page: the route change resets the scroll to the top, so jump to the
  // linked collection once that has settled.
  useEffect(() => {
    const jump = () => {
      const target = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
      if (!target) return;
      const header = document.querySelector('header')?.offsetHeight ?? 0;
      const top = target.getBoundingClientRect().top + window.scrollY - header - 24;
      if (lenis) lenis.scrollTo(top, { immediate: true, force: true });
      else window.scrollTo(0, top);
    };
    const timer = setTimeout(jump, 200);
    window.addEventListener('hashchange', jump);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('hashchange', jump);
    };
  }, [lenis]);

  const renderImage = (src: string, alt: string, caption: string) => (
    <figure>
      <button
        type="button"
        onClick={() => setPreview({ src, alt })}
        aria-label={`Enlarge: ${alt}`}
        className="relative block aspect-[2/1] w-full cursor-zoom-in overflow-hidden rounded-lg border border-[var(--brand-border)] bg-white transition-opacity hover:opacity-90"
      >
        <Image src={src} alt={alt} fill className="object-contain" sizes="(max-width: 1024px) 100vw, 50vw" quality={95} />
      </button>
      <figcaption className="mt-2 text-[13px] text-brand-grey">{caption}</figcaption>
    </figure>
  );

  return (
    <section className="bg-brand-cream py-12 md:py-16">
      <Container maxWidthClass="max-w-[1400px]">
        <p className="max-w-3xl text-[16px] leading-relaxed text-brand-body/80">
          Find your collection to see the page layouts it comes in, what is included as standard and what you can add.
        </p>

        <nav aria-label="Collections" className="mt-8 grid gap-6 md:grid-cols-2">
          {GROUPS.map((group) => (
            <div key={group.type}>
              <h2 className="mb-3 text-lg font-bold text-brand-primary-dark">{group.title}</h2>
              <ul className="flex flex-wrap gap-2.5">
                {sections.filter((s) => s.type === group.type).map((s) => (
                  <li key={s.id}>
                    <a
                      href={`#${s.id}`}
                      className="inline-flex min-h-[40px] items-center rounded bg-brand-tint px-4 text-sm text-brand-body transition-colors hover:bg-brand-primary hover:text-white"
                    >
                      {s.name}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        {sections.map((section) => {
          const title = `${section.name} ${section.type === 'diaries' ? 'Diaries' : 'Notebooks'}`;
          return (
            <article key={section.id} id={section.id} aria-labelledby={`${section.id}-title`} className="mt-14 border-t border-[var(--brand-border)] pt-10">
              <h3 id={`${section.id}-title`} className="mb-6 text-2xl font-bold tracking-tight text-brand-primary-dark md:text-3xl">
                {title}
              </h3>

              <div className={section.image ? 'grid grid-cols-1 gap-10 lg:grid-cols-2' : ''}>
                <div>
                  <h4 className="mb-2 font-bold text-brand-primary-dark">Layouts available</h4>
                  <FormatsTable section={section} />
                </div>
                {section.image && renderImage(section.image, `${title} page layouts`, 'Examples of page formats. Select to enlarge.')}
              </div>

              <div className="mt-8 grid gap-8 md:grid-cols-3">
                <div className="rounded-lg bg-brand-tint p-6">
                  <FeatureList title="Included as standard" items={section.standardFeatures} icon="check" />
                </div>
                <div className="rounded-lg border border-[var(--brand-border)] p-6">
                  <FeatureList title="Optional extras" items={section.optionalExtras} icon="plus" />
                </div>
                <div className="rounded-lg border border-[var(--brand-border)] p-6">
                  <FeatureList title="Branding options" items={section.brandingOptions} icon="plus" />
                </div>
              </div>

              <div className="mt-8 grid items-center gap-8 md:grid-cols-2">
                {section.bespokeImage &&
                  renderImage(section.bespokeImage, `${title} bespoke pages with your logo`, 'Bespoke pages printed with your logo. Select to enlarge.')}
                <p className="text-[15px] leading-relaxed text-brand-body/80">
                  Bespoke {section.type === 'diaries' ? 'diary' : 'notebook'} pages and other extras are also available.{' '}
                  <Link href="/quote" className="font-bold text-brand-primary underline underline-offset-2 hover:text-brand-primary-dark">
                    Contact our sales team
                  </Link>{' '}
                  for further information.
                </p>
              </div>
            </article>
          );
        })}
      </Container>

      <Modal isOpen={!!preview} onClose={() => setPreview(null)} imageSrc={preview?.src || ''} imageAlt={preview?.alt || ''} />
    </section>
  );
}
