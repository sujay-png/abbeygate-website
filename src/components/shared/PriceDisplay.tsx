'use client';

import React from 'react';
import { useVat } from '@/context/VatContext';
import { VAT_RATE, formatGBP } from '@/features/products/utils/pricing';
import { WasPrice } from '@/features/products/components/Outlet';

interface PriceDisplayProps {
  amount: number; // The ex-VAT base amount
  minAmount?: number; // The ex-VAT lowest tiered amount
  /** Outlet only: the standard ex-VAT amounts, shown struck through. */
  standardAmount?: number;
  standardMinAmount?: number;
  className?: string;
  showVatLabel?: boolean;
  showBelowVatLabel?: boolean;
}

export const PriceDisplay = ({
  amount,
  minAmount,
  standardAmount,
  standardMinAmount,
  className = '',
  showVatLabel = false,
  showBelowVatLabel = false,
}: PriceDisplayProps) => {
  const { showPricesIncludingVat } = useVat();

  const finalAmount = showPricesIncludingVat ? amount * (1 + VAT_RATE) : amount;
  const finalMinAmount =
    minAmount !== undefined && minAmount > 0
      ? showPricesIncludingVat
        ? minAmount * (1 + VAT_RATE)
        : minAmount
      : null;

  const label = showPricesIncludingVat ? 'inc VAT' : 'ex VAT';
  const belowVatLabel = showPricesIncludingVat ? 'Inc. VAT' : 'Excl. VAT';

  const hasRange =
    finalMinAmount !== null && finalMinAmount < finalAmount - 0.005;

  const priceText = hasRange
    ? `${formatGBP(finalMinAmount)} – ${formatGBP(finalAmount)}`
    : formatGBP(finalAmount);

  const vatMultiplier = showPricesIncludingVat ? 1 + VAT_RATE : 1;
  const wasText =
    standardAmount === undefined
      ? null
      : hasRange && standardMinAmount !== undefined
        ? `${formatGBP(standardMinAmount * vatMultiplier)} – ${formatGBP(standardAmount * vatMultiplier)}`
        : formatGBP(standardAmount * vatMultiplier);

  if (showBelowVatLabel) {
    return (
      <div className={`flex flex-col ${className}`}>
        <span className={`text-[15px] font-bold leading-snug ${wasText ? 'text-brand-outlet' : 'text-brand-body'}`}>
          {priceText}
        </span>
        {wasText && <WasPrice className="text-[13px] leading-snug">{wasText}</WasPrice>}
        <span className="text-[12px] font-normal text-gray-500 leading-tight mt-0.5">
          {belowVatLabel}
        </span>
      </div>
    );
  }

  return (
    <span className={className}>
      {priceText}
      {wasText && <> <WasPrice>{wasText}</WasPrice></>}
      {showVatLabel && <span className="ml-1 text-[0.8em] font-normal text-gray-500">({label})</span>}
    </span>
  );
};
