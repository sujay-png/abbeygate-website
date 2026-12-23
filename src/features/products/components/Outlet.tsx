import { formatGBP } from '../utils/pricing';
import { OUTLET_OFFER, roundToPence } from '../utils/outlet';

export const OutletBadge = ({ className = '' }: { className?: string }) => (
  <span className={`inline-block w-fit rounded bg-brand-outlet px-2.5 py-1 text-[12px] font-bold leading-tight text-white ${className}`}>
    Outlet · {OUTLET_OFFER}
  </span>
);

/** Struck-through standard price. Pass text already formatted for the VAT setting in use. */
export const WasPrice = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => (
  <s className={`font-normal text-gray-500 ${className}`}>
    <span className="sr-only">Was </span>
    {children}
  </s>
);

/** Shows that the discount is on the product only. Ex VAT throughout, so the lines always add up. */
export const OutletPriceBreakdown = ({
  unitPrice,
  standardUnitPrice,
  customisationPrice,
}: {
  unitPrice: number;
  standardUnitPrice: number;
  customisationPrice: number;
}) => (
  <dl className="rounded-lg border border-[#f0c4c4] bg-[#fbeaea] px-4 py-3 text-[13px] text-brand-body">
    <div className="flex justify-between gap-4">
      <dt>
        Product price <span className="text-brand-outlet">({OUTLET_OFFER})</span>
      </dt>
      <dd className="whitespace-nowrap font-bold text-brand-outlet">
        {formatGBP(roundToPence(unitPrice - customisationPrice))}{' '}
        <WasPrice>{formatGBP(roundToPence(standardUnitPrice - customisationPrice))}</WasPrice>
      </dd>
    </div>
    {customisationPrice > 0 && (
      <div className="mt-1.5 flex justify-between gap-4">
        <dt>
          Logo customisation <span className="text-gray-500">(standard price, no discount)</span>
        </dt>
        <dd className="font-bold">{formatGBP(customisationPrice)}</dd>
      </div>
    )}
    <div className="mt-2 flex justify-between gap-4 border-t border-[#f0c4c4] pt-2 font-bold">
      <dt>Price per unit (ex VAT)</dt>
      <dd>{formatGBP(unitPrice)}</dd>
    </div>
  </dl>
);
