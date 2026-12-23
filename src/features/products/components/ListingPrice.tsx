'use client';

import { useVat } from '@/context/VatContext';
import type { StoreProduct } from '../types/store-product';
import { formatGBP, VAT_RATE } from '../utils/pricing';
import { getListingPrices } from '../utils/product-helpers';
import { WasPrice } from './Outlet';

/**
 * Price block for product listing cards: the bulk price leads, then the single unit price.
 * The card around it links to the product page, where every price break is listed.
 */
export const ListingPrice = ({ product }: { product: StoreProduct }) => {
  const { showPricesIncludingVat } = useVat();
  const { amount, minAmount, minAmountQuantity, standardAmount, standardMinAmount } = getListingPrices(product);
  if (amount <= 0) return null;

  const price = (exVat: number) => formatGBP(showPricesIncludingVat ? exVat * (1 + VAT_RATE) : exVat);
  const hasBreaks = minAmount !== undefined && minAmountQuantity !== undefined && minAmount < amount - 0.005;
  const isOutlet = standardAmount !== undefined;
  const wasPrice = hasBreaks ? standardMinAmount : standardAmount;

  return (
    <div>
      {hasBreaks && <div className="text-[11px] uppercase tracking-[0.08em] text-[#6b5b6e]">From</div>}
      <div className={`text-[22px] font-bold leading-[1.15] ${isOutlet ? 'text-brand-outlet' : 'text-brand-body'}`}>
        {price(hasBreaks ? minAmount : amount)}{' '}
        {wasPrice !== undefined && <><WasPrice className="text-[15px]">{price(wasPrice)}</WasPrice>{' '}</>}
        <small className="text-[13px] font-normal text-[#6b5b6e]">each</small>
      </div>
      {hasBreaks && (
        <>
          <div className="mt-px text-[13px] text-[#6b5b6e]">
            when you order {minAmountQuantity.toLocaleString('en-GB')}+
          </div>
          <div className="mt-1.5 text-[13px] text-[#6b5b6e]">Single unit price {price(amount)}
            {isOutlet && <> <WasPrice>{price(standardAmount)}</WasPrice></>}
          </div>
        </>
      )}
      {isOutlet && <div className="mt-1 text-[13px] font-semibold text-brand-outlet">Save 50% on the product price</div>}
      <div className="mt-1 text-[12px] text-gray-500">
        {showPricesIncludingVat ? 'Inc. VAT' : 'Excl. VAT'} · excl. personalisation
      </div>
      {hasBreaks && (
        <span className="mt-2 inline-block text-[13px] font-semibold text-brand-body underline underline-offset-[3px] group-hover:text-brand-primary group-hover:decoration-2">
          See all price breaks
        </span>
      )}
    </div>
  );
};
