import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import * as VatContext from '@/context/VatContext';
import type { StoreProduct } from '../types/store-product';
import { ListingPrice } from './ListingPrice';

const vat = (showPricesIncludingVat: boolean) =>
  vi.spyOn(VatContext, 'useVat').mockReturnValue({ showPricesIncludingVat, setShowPricesIncludingVat: vi.fn() });
const show = (product: Partial<StoreProduct>) => render(<ListingPrice product={product as StoreProduct} />).container.textContent;

afterEach(() => vi.restoreAllMocks());

describe('ListingPrice', () => {
  // Same product as the first card in the client's "PLP Price Layout" reference.
  const bicolour = { base_price_range: { bulk: 2.11, bulkQuantity: 1000, single: 9.99 / 1.2 } };

  it('matches the reference layout with VAT', () => {
    vat(true);
    expect(show(bicolour)).toBe(
      'From£2.53 eachwhen you order 1,000+Single unit price £9.99Inc. VAT · excl. personalisationSee all price breaks',
    );
  });

  it('matches the reference layout without VAT', () => {
    vat(false);
    expect(show(bicolour)).toContain('From£2.11 eachwhen you order 1,000+Single unit price £8.33Excl. VAT');
  });

  it('shows one price when a product has no quantity breaks', () => {
    vat(false);
    expect(show({ base_price_range: { bulk: 5, bulkQuantity: 1, single: 5 } })).toBe('£5.00 eachExcl. VAT · excl. personalisation');
  });
});
