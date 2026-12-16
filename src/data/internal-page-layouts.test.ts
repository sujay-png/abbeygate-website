import { describe, expect, it } from 'vitest';
import { getPageLayoutSection, pageLayoutSections } from './internal-page-layouts';

const product = (sku: string, ...slugs: string[]) => ({
  sku,
  categories: slugs.map((slug, id) => ({ id, name: slug, slug, link: '' })),
});

describe('internal page layouts', () => {
  it('gives every collection a unique anchor', () => {
    const ids = pageLayoutSections.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('links a product to its own collection and type', () => {
    expect(getPageLayoutSection(product('FG-RD-P-073', 'diaries'))?.id).toBe('richmond-diaries');
    expect(getPageLayoutSection(product('FG-RD-U-31-E-P', 'notebooks'))?.id).toBe('richmond-notebooks');
    expect(getPageLayoutSection(product('HZ-BK/RD-P-083', 'diaries'))?.id).toBe('dorchester-horizon-diaries');
  });

  it('gives gifts no link', () => {
    expect(getPageLayoutSection(product('SH-RD-40003', 'custom-gifts', 'harrogate-collection'))).toBeNull();
  });
});
