import type { Metadata } from 'next';
import { Breadcrumb } from '@/components/content';
import { Button } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { getSEOMetadata } from '@/lib/seo';
import { diarySizesContent } from '@/data/diary-sizes';
import { DiarySizesGraphic } from '@/features/diary-sizes/DiarySizesGraphic';

export const metadata: Metadata = getSEOMetadata('/corporate-diary-sizes');

export default function CorporateDiarySizesPage() {
  const { overline, title, paragraphs } = diarySizesContent;

  return (
    <div className="flex flex-col bg-brand-cream">
      <Breadcrumb
        paths={[
          { label: 'Home', href: '/' },
          { label: 'Diaries', href: '/collection/diaries' },
          { label: 'Diary Sizes' },
        ]}
      />

      {/* Same container and spacing as /bespoke/personalisation */}
      <div className="py-4 md:py-6">
        <Container maxWidthClass="max-w-[1296px]">
          <section id="choosing-your-diary-size" className="pt-6 pb-16 md:pt-10 md:pb-20 lg:pb-24">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-10 md:gap-12 lg:gap-16 items-start md:items-stretch">
              <div>
                {/* Stays in view below the sticky header while the tall graphic scrolls past (tablet/desktop) */}
                <div
                  className="flex flex-col justify-center md:sticky"
                  style={{ top: 'calc(var(--site-header-h, 150px) + 2rem)' }}
                >
                  <p className="text-xs font-bold tracking-widest text-brand-grey uppercase mb-2">{overline}</p>
                  <h1 className="text-3xl md:text-5xl lg:text-[54px] font-bold font-josefin tracking-tight text-brand-primary-dark mb-6 leading-tight">
                    {title}
                  </h1>
                  <div className="flex flex-col gap-3">
                    {paragraphs.map((p) => (
                      <p key={p} className="text-[15px] md:text-base text-brand-body/90 font-work leading-relaxed">{p}</p>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-4 mt-8">
                    <Button href="/collection/diaries" variant="primary" className="uppercase text-[13px] tracking-wider px-8 font-bold">
                      Shop Diaries
                    </Button>
                    <Button href="/quote" variant="outline" className="uppercase text-[13px] tracking-wider px-8 font-bold">
                      Get a Quote
                    </Button>
                  </div>
                </div>
              </div>

              <DiarySizesGraphic />
            </div>
          </section>
        </Container>
      </div>
    </div>
  );
}
