import Link from "next/link";
import Image from "next/image";
import { PriceDisplay } from "@/components/shared/PriceDisplay";
import { OutletBadge } from "@/features/products/components/Outlet";

interface ProductCardProps {
  title: string;
  description: string;
  baseAmount?: number;
  minAmount?: number;
  /** Outlet only: the standard prices, shown as "was" alongside the Outlet badge. */
  standardAmount?: number;
  standardMinAmount?: number;

  imageUrl?: string;
  fallbackColor?: string;
  href?: string;
  compact?: boolean;
  showBelowVatLabel?: boolean;
  /** Price block to show instead of the default price range. */
  price?: React.ReactNode;
}

export const ProductCard = ({
  title,
  description,
  baseAmount,
  minAmount,
  standardAmount,
  standardMinAmount,
  imageUrl,
  fallbackColor = "bg-gray-300",
  href = "#",
  compact = false,
  showBelowVatLabel = true,
  price,
}: ProductCardProps) => {
  return (
    <Link href={href} className="group flex flex-col bg-[var(--brand-cream)] rounded-xl border border-gray-100 shadow-[0_2px_10px_rgba(0,0,0,0.02)] overflow-hidden transition-all duration-300 hover:shadow-lg hover:-translate-y-1">
      <div className={`${compact ? 'h-[200px] p-4' : 'h-[280px] p-6 md:p-10'} w-full relative overflow-hidden bg-[var(--brand-cream)]`}>
        {standardAmount !== undefined && <OutletBadge className="absolute left-3 top-3 z-10" />}
        {imageUrl ? (
          <div className="relative w-full h-full">
            <Image
              src={imageUrl}
              alt={title}
              fill
              quality={95}
              sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
              className="object-contain transition-transform duration-500 group-hover:scale-110 mix-blend-multiply"
            />
          </div>
        ) : (
          <div
            className={`w-[140px] h-[190px] ${fallbackColor} rounded-r-md shadow-md relative transition-transform duration-500 group-hover:scale-105`}
          >
            {/* Notebook spine detail */}
            <div className="absolute left-0 top-0 bottom-0 w-3 bg-black/10 rounded-l-sm border-r border-black/5" />
            {/* Notebook elastic band (optional, for some styles) */}
            {(fallbackColor.includes("red") || fallbackColor.includes("green")) && (
              <div className="absolute right-4 top-0 bottom-0 w-1.5 bg-black/10" />
            )}
          </div>
        )}
      </div>

      <div className={`${compact ? 'p-4' : 'p-6'} flex flex-col flex-grow`}>
        <h3 className={`${compact ? 'text-[14px]' : 'text-base'} font-bold text-gray-900 leading-snug mb-2 group-hover:text-brand-primary-dark transition-colors duration-300`}>
          {title}
        </h3>
        <p className={`${compact ? 'text-[12px] mb-4' : 'text-sm mb-6'} text-gray-500 leading-relaxed line-clamp-3 flex-grow`}>
          {description}
        </p>
        <div className="mt-auto">
          {price ?? (baseAmount !== undefined && baseAmount > 0 && (
            <PriceDisplay
              amount={baseAmount}
              minAmount={minAmount}
              standardAmount={standardAmount}
              standardMinAmount={standardMinAmount}
              showBelowVatLabel={showBelowVatLabel}
            />
          ))}
        </div>
      </div>
    </Link>
  );
};
