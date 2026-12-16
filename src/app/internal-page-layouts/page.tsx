import { Breadcrumb, PageHero } from '@/components/content';
import { CustomisationCTA } from '@/components/shared/CustomisationCTA';
import { PageLayoutViewer } from '@/components/resources/PageLayoutViewer';
import { internalPageLayoutsHero, pageLayoutSections } from '@/data/internal-page-layouts';
import type { Metadata } from "next";
import { getSEOMetadata } from "@/lib/seo";

export const metadata: Metadata = getSEOMetadata("/internal-page-layouts");

export default function InternalPageLayoutsPage() {
  return (
    <main className="flex flex-col min-h-screen bg-brand-cream">
      <Breadcrumb paths={[{ label: 'Home', href: '/' }, { label: 'Internal Page Layouts' }]} />
      
      <PageHero 
        title={internalPageLayoutsHero.title} 
        overline={internalPageLayoutsHero.overline}
        backgroundImage={internalPageLayoutsHero.backgroundImage} 
      />
      
      <PageLayoutViewer sections={pageLayoutSections} />
      
      <CustomisationCTA />
    </main>
  );
}
