/**
 * Diary sizes shown on /corporate-diary-sizes.
 * Dimensions are in millimetres (H × W). `href` is the diary collection for that size.
 */
export interface DiarySize {
  id: string;
  label: string;
  tagline: string;
  href: string;
  cover: { h: number; w: number };
  pages: { h: number; w: number };
}

export const DIARY_SIZES: DiarySize[] = [
  { id: 'a4-diaries', label: 'A4', tagline: 'Full-page planner', href: '/collection/diaries/a4-diaries', cover: { h: 303, w: 216 }, pages: { h: 297, w: 210 } },
  { id: 'quarto-diaries', label: 'Quarto', tagline: 'Generous writing space', href: '/collection/diaries/quarto-diaries', cover: { h: 263, w: 208 }, pages: { h: 257, w: 202 } },
  { id: 'a5-diaries', label: 'A5', tagline: 'Everyday desk diary', href: '/collection/diaries/a5-diaries', cover: { h: 216, w: 154 }, pages: { h: 210, w: 148 } },
  { id: 'pocket-diaries', label: 'Pocket', tagline: 'Slim & portable', href: '/collection/diaries/pocket-diaries', cover: { h: 166, w: 83 }, pages: { h: 160, w: 80 } },
];

export const diarySizesContent = {
  overline: 'Choosing your diary size',
  title: 'Find the Diary Size That Fits Your Day',
  paragraphs: [
    'Every Abbeygate diary is made to the same standard, in four page sizes. Compare them to scale below, then choose the format that suits how you work.',
    'Desk Diaries are typically A4, Quarto and A5 with Pocket Diaries being just that – ideal for your pocket, case or bag.',
    'Each size is available across our collections, in genuine leather or sustainable alternatives, with page edging and bespoke page layouts on request. Check the Specification section on the product pages for exact measurements.',
  ],
};
