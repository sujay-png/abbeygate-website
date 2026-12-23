import { describe, expect, it } from 'vitest';
import { getProductBreadcrumbs } from '@/features/products/utils/breadcrumb';
import type { StoreProduct } from '@/features/products/types/store-product';
import { getCategoryRoute, getFilterConfigForPath } from './category-routes';
import { NAV_ITEMS } from './navigation';

describe('Outlet navigation and route', () => {
  it('sits between Our Collections and Bespoke', () => {
    const labels = NAV_ITEMS.map((item) => item.label);
    expect(labels.slice(-3)).toEqual(['OUR COLLECTIONS', 'OUTLET', 'BESPOKE']);
    expect(NAV_ITEMS.find((item) => item.id === 'outlet')?.href).toBe('/outlet');
  });

  it('finds the WooCommerce category by slug and offers the Product Type filter', () => {
    expect(getCategoryRoute('/outlet')?.categorySlug).toBe('outlet');
    expect(getFilterConfigForPath('/outlet').disableProductType).toBe(false);
  });

  it("keeps the product page breadcrumb on the product's original category", () => {
    const product = {
      name: 'Lewes A5 Notebook',
      categories: [{ id: 999, name: 'Outlet', slug: 'outlet' }, { id: 19, name: 'A5 Notebooks', slug: 'a5-notebooks' }, { id: 17, name: 'Notebooks', slug: 'notebooks' }],
    } as unknown as StoreProduct;
    expect(getProductBreadcrumbs(product).map((b) => b.label)).toEqual(['Home', 'Notebooks', 'A5 Notebooks', 'Lewes A5 Notebook']);
  });
});
