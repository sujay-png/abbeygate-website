import type { StoreProduct } from '@/features/products/types/store-product';

export type LayoutFormat = {
  size: string;
  format: string;
  paper: string;
  pages?: string;
  coverSize?: string;
  edition?: string;
};

export interface PageLayoutSection {
  /** Anchor on /internal-page-layouts, linked to from product pages. */
  id: string;
  type: 'diaries' | 'notebooks';
  name: string;
  /** First part of the SKU shared by every product in the collection, e.g. "FG" in FG-RD-P-073. */
  skuPrefix: string;
  formats: LayoutFormat[];
  standardFeatures: string[];
  brandingOptions: string[];
  optionalExtras: string[];
  image?: string;
  bespokeImage?: string;
}

const WHITE = 'White FSC Recycled';
const CREAM = 'Cream FSC';
const DPP = 'Day per page';
const WTV = 'Week to view';
const RULED = 'Feint ruled';

const A4_COVER = '303 × 216mm';
const QUARTO_COVER = '263 × 208mm';
const A5_COVER = '216 × 154mm';
const POCKET_COVER = '166 × 82mm';

/** Reference pages found in every diary. */
const DIARY_PAGES = [
  'General information pages and forward planners',
  'UK and international holidays',
  'Contacts directory and notes pages',
  'Full colour map section',
  'Smyth sewn binding, so pages lie flat when open',
];

/** Options every customisable product offers in the online customiser. */
const ONLINE_BRANDING = ['Full colour UV (digital) print', 'Foil blocking in gold or silver', 'Blind debossing'];
const ONLINE_EXTRAS = ['Gold or silver metal corners'];

const EXTRAS = {
  information: 'Customer information pages',
  edges: 'Coloured page edges',
  corners: 'Gold or silver corners',
  cartons: 'Presentation cartons',
  giftBox: 'Tissue wrapped with gift box',
  ribbon: 'Coloured or printed ribbon marker',
  names: 'Personalised names or initials',
};
const ALL_EXTRAS = Object.values(EXTRAS);
const EXTRAS_WITHOUT_EDGES = ALL_EXTRAS.filter((extra) => extra !== EXTRAS.edges);

const PRINT_OPTIONS = ['Full colour transfer print', 'Silk screen print', 'Decal – up to 4 colours'];
const EMBOSSING_RECOMMENDED = ['Embossing – recommended', 'Foiling – 15 different colours available', ...PRINT_OPTIONS];

/**
 * Formats and standard features come from each product's own specification in WooCommerce.
 * Keep them in step if a specification changes there.
 */
export const pageLayoutSections: PageLayoutSection[] = [
  {
    id: 'richmond-diaries',
    type: 'diaries',
    name: 'Richmond',
    skuPrefix: 'FG',
    image: '/images/internal-layout/richmond-pagelayout.webp',
    bespokeImage: '/images/internal-layout/rich.webp',
    formats: [
      { size: 'A4', format: DPP, pages: '384', paper: WHITE, coverSize: A4_COVER },
      { size: 'A5', format: DPP, pages: '384', paper: WHITE, coverSize: A5_COVER },
      { size: 'A5', format: WTV, pages: '128', paper: WHITE, coverSize: A5_COVER },
      { size: 'Quarto', format: WTV, pages: '128', paper: WHITE, coverSize: QUARTO_COVER },
      { size: 'Pocket', format: WTV, pages: '128', paper: WHITE, coverSize: POCKET_COVER },
      { size: 'A5', format: DPP, pages: '384', paper: CREAM, coverSize: A5_COVER, edition: 'Deluxe' },
      { size: 'Quarto', format: WTV, pages: '144', paper: CREAM, coverSize: QUARTO_COVER, edition: 'Deluxe' },
    ],
    standardFeatures: [
      'Fine grain faux leather cover',
      'Padded cover (Pocket size is unpadded)',
      'White ribbon marker and square corners',
      'Deluxe edition: gilt page edges, gilt metal corners and a gold ribbon marker',
      ...DIARY_PAGES,
    ],
    brandingOptions: [
      'Foiling – recommended, 15 different colours available',
      'Embossing',
      'Full colour digital print',
      'Silk screen print',
      'Decal – up to 4 colours',
    ],
    optionalExtras: ALL_EXTRAS,
  },
  {
    id: 'dorchester-diaries',
    type: 'diaries',
    name: 'Dorchester',
    skuPrefix: 'NF',
    image: '/images/internal-layout/richmond-pagelayout.webp',
    bespokeImage: '/images/internal-layout/rich.webp',
    formats: [
      { size: 'A5', format: DPP, pages: '384', paper: WHITE, coverSize: A5_COVER },
      { size: 'A5', format: WTV, paper: WHITE },
      { size: 'Pocket', format: WTV, pages: '128', paper: WHITE, coverSize: POCKET_COVER },
    ],
    standardFeatures: [
      'Soft feel faux leather cover, padded',
      'Perimeter stitching',
      'Colour thermo-changing cover that reveals your debossed logo',
      'Ribbon marker',
      ...DIARY_PAGES,
    ],
    brandingOptions: ['Foiling – recommended, 15 different colours available', ...PRINT_OPTIONS],
    optionalExtras: EXTRAS_WITHOUT_EDGES,
  },
  {
    id: 'dorchester-bicolour-diaries',
    type: 'diaries',
    name: 'Dorchester Bicolour',
    skuPrefix: 'NB',
    image: '/images/internal-layout/dorchester-bicolour.webp',
    bespokeImage: '/images/internal-layout/dorchester-mini-bi.webp',
    formats: [
      { size: 'Quarto', format: WTV, pages: '144', paper: CREAM, coverSize: QUARTO_COVER },
      { size: 'Pocket', format: WTV, pages: '144', paper: CREAM, coverSize: POCKET_COVER },
    ],
    standardFeatures: [
      'Two-tone faux leather cover with contrast stitching',
      'Padded cover (Pocket size is unpadded)',
      'Gold ribbon marker and square corners',
      ...DIARY_PAGES,
    ],
    brandingOptions: EMBOSSING_RECOMMENDED,
    optionalExtras: ALL_EXTRAS,
  },
  {
    id: 'dorchester-horizon-diaries',
    type: 'diaries',
    name: 'Dorchester Horizon',
    skuPrefix: 'HZ',
    formats: [
      { size: 'A5', format: DPP, pages: '384', paper: WHITE, coverSize: A5_COVER },
      { size: 'Quarto', format: WTV, pages: '128', paper: WHITE, coverSize: QUARTO_COVER },
      { size: 'Quarto', format: WTV, paper: CREAM },
      { size: 'Pocket', format: WTV, pages: '128', paper: WHITE, coverSize: POCKET_COVER },
    ],
    standardFeatures: [
      'Two-tone Horizon faux leather cover with contrast stitching',
      'Padded cover (Pocket size is unpadded)',
      'Ribbon marker',
      ...DIARY_PAGES,
    ],
    brandingOptions: ONLINE_BRANDING,
    optionalExtras: ONLINE_EXTRAS,
  },
  {
    id: 'harrogate-diaries',
    type: 'diaries',
    name: 'Harrogate',
    skuPrefix: 'SH',
    image: '/images/internal-layout/harrogate-diaries.webp',
    bespokeImage: '/images/internal-layout/harrogate-diaries-mini.webp',
    formats: [
      { size: 'A5', format: DPP, pages: '384', paper: CREAM, coverSize: A5_COVER },
      { size: 'Quarto', format: WTV, pages: '144', paper: CREAM, coverSize: QUARTO_COVER },
      { size: 'Pocket', format: WTV, pages: '144', paper: CREAM, coverSize: POCKET_COVER },
    ],
    standardFeatures: [
      'Soft grained faux leather cover, unpadded',
      'Perimeter stitching',
      'Gold ribbon marker and square corners',
      ...DIARY_PAGES,
    ],
    brandingOptions: EMBOSSING_RECOMMENDED,
    optionalExtras: ALL_EXTRAS.filter((extra) => extra !== EXTRAS.information),
  },
  {
    id: 'lewes-diaries',
    type: 'diaries',
    name: 'Lewes',
    skuPrefix: 'SG',
    formats: [
      { size: 'A4', format: DPP, pages: '384', paper: WHITE, coverSize: A4_COVER },
      { size: 'A5', format: DPP, paper: WHITE },
      { size: 'A5', format: WTV, pages: '128', paper: WHITE, coverSize: A5_COVER },
      { size: 'Pocket', format: WTV, pages: '128', paper: WHITE, coverSize: POCKET_COVER },
    ],
    standardFeatures: ['Smooth grain faux leather cover, padded', 'Ribbon marker', ...DIARY_PAGES],
    brandingOptions: ONLINE_BRANDING,
    optionalExtras: ONLINE_EXTRAS,
  },
  {
    id: 'chelsea-diaries',
    type: 'diaries',
    name: 'Chelsea',
    skuPrefix: 'CL',
    formats: [
      { size: 'A4', format: DPP, paper: WHITE },
      { size: 'A5', format: DPP, paper: WHITE },
      { size: 'Quarto', format: WTV, paper: WHITE },
    ],
    standardFeatures: ['Soft grained, real leather cover', 'Ribbon marker', ...DIARY_PAGES],
    brandingOptions: ONLINE_BRANDING,
    optionalExtras: ONLINE_EXTRAS,
  },
  {
    id: 'richmond-notebooks',
    type: 'notebooks',
    name: 'Richmond',
    skuPrefix: 'FG',
    formats: [{ size: 'A5', format: RULED, pages: '128', paper: WHITE, coverSize: A5_COVER }],
    standardFeatures: [
      'Fine grain faux leather cover, unpadded',
      'Colour-matched elastic strap and pen loop',
      'White ribbon marker and square corners',
      'Smyth sewn binding, so pages lie flat when open',
    ],
    brandingOptions: ONLINE_BRANDING,
    optionalExtras: ONLINE_EXTRAS,
  },
  {
    id: 'dorchester-notebooks',
    type: 'notebooks',
    name: 'Dorchester',
    skuPrefix: 'NH',
    image: '/images/internal-layout/dorchester-notebook.webp',
    bespokeImage: '/images/internal-layout/dorchester-notebook-mini.webp',
    formats: [{ size: 'A5', format: RULED, pages: '128 or 144, depending on colour', paper: WHITE, coverSize: A5_COVER }],
    standardFeatures: [
      'Soft feel faux leather cover, unpadded',
      'Elastic strap, pen loop and ribbon marker',
      'Perimeter stitching in colour-matched thread',
      'Colour thermo-changing cover that reveals your debossed logo',
      'Rounded or square corners, depending on colour',
      'Smyth sewn binding, so pages lie flat when open',
    ],
    brandingOptions: EMBOSSING_RECOMMENDED,
    optionalExtras: EXTRAS_WITHOUT_EDGES,
  },
  {
    id: 'harrogate-notebooks',
    type: 'notebooks',
    name: 'Harrogate',
    skuPrefix: 'SH',
    image: '/images/internal-layout/Harrogate-Notebook.webp',
    bespokeImage: '/images/internal-layout/harrogate-notebook-mini.webp',
    formats: [{ size: 'A5', format: RULED, pages: '192', paper: CREAM, coverSize: A5_COVER }],
    standardFeatures: [
      'Soft grained faux leather cover, unpadded',
      'Elastic strap, pen loop and ribbon marker',
      'Gusset pocket inside the back cover',
      'Perimeter stitching and rounded corners',
      'Smyth sewn binding, so pages lie flat when open',
    ],
    brandingOptions: EMBOSSING_RECOMMENDED,
    optionalExtras: ALL_EXTRAS,
  },
  {
    id: 'lewes-notebooks',
    type: 'notebooks',
    name: 'Lewes',
    skuPrefix: 'SG',
    image: '/images/internal-layout/Lewes-Notebook.webp',
    bespokeImage: '/images/internal-layout/dorchester-notebook-mini.webp',
    formats: [
      { size: 'A5', format: RULED, pages: '144', paper: WHITE, coverSize: A5_COVER },
      { size: 'A6', format: RULED, paper: 'White' },
    ],
    standardFeatures: [
      'Smooth grain faux leather cover',
      'Elastic strap and ribbon marker',
      'A5: matching pen loop, front-padded cover and square corners',
      'Smyth sewn binding, so pages lie flat when open',
    ],
    brandingOptions: ['Foiling – 15 different colours available', 'Embossing', ...PRINT_OPTIONS],
    optionalExtras: ALL_EXTRAS,
  },
  {
    id: 'chelsea-notebooks',
    type: 'notebooks',
    name: 'Chelsea',
    skuPrefix: 'CL',
    formats: [{ size: 'A5', format: RULED, paper: WHITE }],
    standardFeatures: [
      'Soft grained, real leather cover',
      'Ribbon marker',
      'Smyth sewn binding, so pages lie flat when open',
    ],
    brandingOptions: ONLINE_BRANDING,
    optionalExtras: ONLINE_EXTRAS,
  },
  {
    id: 'apple-peel-notebooks',
    type: 'notebooks',
    name: 'Apple Peel',
    skuPrefix: 'AJ',
    formats: [{ size: 'A5', format: RULED, pages: '144', paper: WHITE, coverSize: A5_COVER }],
    standardFeatures: [
      'Cover made from apple fibres, a by-product of the food industry',
      'Pen loop and ribbon marker',
      'Square corners and unpadded cover',
      'Smyth sewn binding, so pages lie flat when open',
    ],
    brandingOptions: ONLINE_BRANDING,
    optionalExtras: ONLINE_EXTRAS,
  },
  {
    id: 'ocean-clean-notebooks',
    type: 'notebooks',
    name: 'Ocean Clean',
    skuPrefix: 'OC',
    formats: [{ size: 'A5', format: RULED, pages: '144', paper: WHITE, coverSize: A5_COVER }],
    standardFeatures: [
      'Cover made from reclaimed ocean waste and recycled plastic (rPET)',
      'White ribbon marker',
      'Square corners and unpadded cover',
      'Smyth sewn binding, so pages lie flat when open',
    ],
    brandingOptions: ['Full colour UV (digital) print'],
    optionalExtras: ONLINE_EXTRAS,
  },
];

export const internalPageLayoutsHero = {
  title: 'Internal Page Layouts',
  overline: 'RESOURCE GUIDE',
  backgroundImage: '/images/banners/faqbanner.webp',
};

/** The layouts section for a diary or notebook, or null for anything else (gifts, unknown collections). */
export function getPageLayoutSection(
  product: Pick<StoreProduct, 'sku' | 'categories'>,
): { id: string; label: string } | null {
  const slugs = (product.categories ?? []).map((c) => c.slug.toLowerCase());
  const type = slugs.some((s) => s.includes('diar')) ? 'diaries' : slugs.some((s) => s.includes('notebook')) ? 'notebooks' : null;
  if (!type) return null;

  const prefix = (product.sku ?? '').split('-')[0].toUpperCase();
  const section = pageLayoutSections.find((s) => s.type === type && s.skuPrefix === prefix);
  return section ? { id: section.id, label: `${section.name} ${type === 'diaries' ? 'diary' : 'notebook'}` } : null;
}
