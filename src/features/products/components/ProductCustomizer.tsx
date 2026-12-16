'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useLenis } from 'lenis/react';
import type { StoreProduct, PriceTier } from '../types/store-product';
import {
  calculateProductPrice,
  getBrandingSetupFee,
  CUSTOMIZATION_MIN_QTY,
  formatGBP,
  isFoilBlockedProduct,
  isGiftsProduct,
  isUvOnlyProduct,
  LOGO_BLOCKING_PRICES,
  LOGO_CUSTOMIZATION_FEE,
  CORNER_PAIRS_PER_PRODUCT,
  getCornerEdgesPricing,
  VAT_RATE,
} from '../utils/pricing';
import { processLogo } from '../utils/image-processing';
import { useStampMaskUrl } from '../utils/logo-stamp-mask';
import { getColorBackground } from '../utils/color-helpers';
import { isBicolourProduct, isHorizonProduct } from '../utils/product-helpers';
import { useVat } from '@/context/VatContext';

export type CustomizationState = {
  enabled: boolean;
  blockingType: string;
  foilColor?: string;
  logoFile?: File;
  fileName?: string;
  logoPreviewUrl?: string;
  logoScale: number;
  logoPosition: { x: number; y: number; label?: string; leftPercent?: number; topPercent?: number };
  cornerEdges: 'None' | 'Gold' | 'Silver';
  fullPreviewUrl?: string;
  leftPercent?: number;
  topPercent?: number;
  widthPercent?: number;
  imageBounds?: any;
};

function useEvent<T extends (...args: any[]) => any>(handler: T) {
  const handlerRef = useRef(handler);
  useEffect(() => {
    handlerRef.current = handler;
  });
  return useCallback((...args: Parameters<T>) => {
    const fn = handlerRef.current;
    return fn(...args);
  }, []);
}

type ProductCustomizerProps = {
  product: StoreProduct;
  tiers: PriceTier[];
  basePrice: number;
  quantity: number;
  customization: CustomizationState;
  onQuantityChange: (qty: number) => void;
  onCustomizationChange: (state: CustomizationState) => void;
  onPriceChange: (result: ReturnType<typeof calculateProductPrice>) => void;
  activeColorHex?: string;
  activeColorName?: string;
  activeImageUrl?: string;
  onGenerateProof?: () => Promise<Partial<CustomizationState> | null>;
  onAddToCart?: () => void;
  isAdding?: boolean;
  amendKey?: string | null;
  step: 1 | 2 | 3 | 4;
  onStepChange: (step: 1 | 2 | 3 | 4) => void;
};

export const ProductCustomizer = ({
  product,
  tiers,
  basePrice,
  quantity,
  customization,
  onCustomizationChange,
  onPriceChange,
  activeColorHex,
  activeColorName,
  activeImageUrl,
  onGenerateProof,
  onAddToCart,
  isAdding,
  amendKey,
  step,
  onStepChange,
}: ProductCustomizerProps) => {
  const isGifts = isGiftsProduct(product);
  const isFoil = isFoilBlockedProduct(product);
  const isUvOnly = isUvOnlyProduct(product);
  const isBicolour = isBicolourProduct(product);
  const isHorizon = isHorizonProduct(product);
  const cornerEdgesPricing = getCornerEdgesPricing(product);
  const stampMaskUrl = useStampMaskUrl(customization.logoPreviewUrl);
  const { showPricesIncludingVat } = useVat();
  const cornerPriceLabel = cornerEdgesPricing.pricePerPair > 0
    ? `+${formatGBP(cornerEdgesPricing.pricePerPair * (showPricesIncludingVat ? (1 + VAT_RATE) : 1))} per unit`
    : 'Price set for this product';

  // Automatically reset disallowed positions for bi-colour and horizon diaries
  useEffect(() => {
    const curPos = customization.logoPosition?.label || 'center';
    if (isBicolour && (curPos === 'top-left' || curPos === 'bottom-left')) {
      onCustomizationChange({
        ...customization,
        logoPosition: { x: 0, y: 0, label: 'center' },
      });
    } else if (isHorizon && (curPos === 'top-left' || curPos === 'top-center' || curPos === 'top-right')) {
      onCustomizationChange({
        ...customization,
        logoPosition: { x: 0, y: 0, label: 'center' },
      });
    }
  }, [isBicolour, isHorizon, customization.logoPosition?.label]);

  // The branding preview and corner edges must ONLY be applied to the lead image (front cover) of the product
  const leadCoverImage = product.images?.[0];
  const coverImageSrc = leadCoverImage?.src || leadCoverImage?.thumbnail || activeImageUrl || '';
  // NB-BK bicolour covers have a black spine on the left. The branding cards
  // should preview the material that will actually be branded: the coloured
  // right-hand cover panel, without the stitch line.
  const isNbBkBicolour = isBicolour && product.sku?.toUpperCase().startsWith('NB-BK');
  const brandingPreviewStyle = {
    backgroundColor: getColorBackground(activeColorHex, '#f3f4f6'),
    backgroundImage: coverImageSrc ? `url(${coverImageSrc})` : undefined,
    // The coloured panel is narrower than the normal tile crop, so zoom it
    // independently to prevent either the spine or studio backdrop leaking in.
    backgroundSize: coverImageSrc ? (isNbBkBicolour ? '400%' : '310%') : undefined,
    backgroundPosition: isNbBkBicolour ? '59% center' : 'center',
    backgroundRepeat: 'no-repeat',
  };

  const [collapseOpen, setCollapseOpen] = useState(true);
  const [showLogoInfo, setShowLogoInfo] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isGeneratingProof, setIsGeneratingProof] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const handleProceedToReview = async () => {
    onStepChange(4);
    if (onGenerateProof) {
      setIsGeneratingProof(true);
      try {
        const result = await onGenerateProof();
        if (result) {
          onCustomizationChange({ ...customization, ...result });
        }
      } finally {
        setIsGeneratingProof(false);
      }
    }
  };

  const getExtraCostLabel = (type: string) => {
    if (type === 'UV Print') {
      let minExtra = Infinity;
      for (const tier of tiers) {
        if (tier.uvPrice !== undefined && tier.price !== undefined) {
          const extra = tier.uvPrice - tier.price;
          if (extra < minExtra) minExtra = extra;
        }
      }
      if (minExtra === Infinity) return `From £0.00`;
      return `From ${formatGBP(Math.max(0, minExtra))}`;
    }
    const price = LOGO_BLOCKING_PRICES[type.toLowerCase()] ?? LOGO_CUSTOMIZATION_FEE;
    const extra = price - LOGO_CUSTOMIZATION_FEE;
    return `From ${formatGBP(extra)}`;
  };

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const lenis = useLenis();
  const isFirstRender = useRef(true);
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    
    // Use a short timeout to ensure React has fully rendered the new step's DOM
    setTimeout(() => {
      const gallery = document.getElementById('product-gallery-container');
      if (gallery) {
        if (lenis) {
          lenis.scrollTo(gallery, { offset: -120 });
        } else {
          gallery.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    }, 100);
  }, [step, lenis]);

  useEffect(() => {
    if (isUvOnly && (customization.blockingType !== 'UV Print' || customization.foilColor)) {
      onCustomizationChange({
        ...customization,
        blockingType: 'UV Print',
        foilColor: undefined,
      });
    }
  }, [isUvOnly, customization, onCustomizationChange]);

  const [priceResult, setPriceResult] = useState(() =>
    calculateProductPrice({
      quantity,
      basePrice,
      tiers,
      customizationEnabled: !isGifts,
      blockingType: isUvOnly ? 'UV Print' : (isFoil ? 'Foil blocked' : 'Embossed'),
      isGifts,
      cornerEdges: customization.cornerEdges,
    }),
  );

  const fileInputRef = useRef<HTMLInputElement>(null);

  const syncToParent = useEvent(
    (result: ReturnType<typeof calculateProductPrice>) => {
      onPriceChange(result);
    },
  );

  useEffect(() => {
    const effectiveEnabled =
      !isGifts && quantity >= CUSTOMIZATION_MIN_QTY && customization.enabled;

    const result = calculateProductPrice({
      quantity,
      basePrice,
      tiers,
      customizationEnabled: effectiveEnabled,
      blockingType: customization.blockingType,
      isGifts,
      cornerEdges: customization.cornerEdges,
    });

    setPriceResult(result);
    syncToParent(result);
  }, [quantity, customization.enabled, customization.blockingType, customization.cornerEdges, basePrice, tiers, isGifts, syncToParent]);

  const showCustomization = !isGifts && quantity >= CUSTOMIZATION_MIN_QTY;

  if (!showCustomization) {
    return null;
  }

  const isFoilSelected = customization.blockingType === 'Foil blocked';

  return (
    <div className="mt-0 mb-6 animate-in fade-in slide-in-from-top-2 duration-300">
      {step === 1 && (
        <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-300">
          <div>
            <div id="upload-logo" className="text-xl font-bold text-brand-body mb-2">Upload Logo</div>
            <p className="text-[13px] text-gray-500 mb-3">
              For best results, please upload a high-contrast image (black on white) or a PNG with a transparent background.{' '}
              <button
                type="button"
                onClick={() => setShowLogoInfo((prev) => !prev)}
                className="font-medium text-brand-primary underline hover:text-brand-primary-dark transition-colors inline-flex items-center gap-0.5 cursor-pointer"
                aria-expanded={showLogoInfo}
              >
                <span>{showLogoInfo ? 'Less Info' : 'More Info'}</span>
                <svg
                  className={`w-3.5 h-3.5 transition-transform duration-200 ${showLogoInfo ? 'rotate-180' : ''}`}
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
            </p>

            {showLogoInfo && (
              <div className="my-4 text-[13px] text-brand-body space-y-4 animate-in fade-in duration-200">
                <div>
                  <div className="font-bold text-brand-body text-[14px] mb-1">About Your Preview</div>
                  <p className="text-gray-600 leading-relaxed">
                    Your online preview is a guide to help you visualise the size and positioning of your logo. It may not be an exact representation of your finished product, but don&apos;t worry &ndash; our artwork team will ensure your logo is accurately reproduced.
                  </p>
                </div>

                <div>
                  <div className="font-bold text-brand-body text-[14px] mb-1">Artwork Approval</div>
                  <p className="text-gray-600 leading-relaxed mb-2">
                    Once you&apos;ve placed your order, our artwork team will prepare a digital proof of your logo, showing its size and positioning, for you to review and approve before production begins.
                  </p>
                  <p className="text-gray-600 leading-relaxed">
                    If you&apos;ve selected foil blocking or debossing, we&apos;ll then create a bespoke blocking die to accurately reproduce your approved logo on your chosen product.
                  </p>
                </div>

                <div>
                  <div className="font-bold text-brand-body text-[14px] mb-1">Ordered With Us Before?</div>
                  <p className="text-gray-600 leading-relaxed">
                    If you&apos;ve previously ordered with us and would like to reuse the same logo at the same size, please{' '}
                    <Link
                      href="/contact"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-brand-primary underline hover:text-brand-primary-dark font-medium"
                    >
                      contact our team
                    </Link>{' '}
                    before placing your order. We&apos;ll be happy to provide a discount code to remove the blocking die setup fee, provided your existing die can be reused.
                  </p>
                </div>
              </div>
            )}
            <div className="relative group">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  
                  if (file.size > 1.5 * 1024 * 1024) {
                    alert("Logo file is too large! Please upload a file smaller than 1.5MB.");
                    return;
                  }

                  try {
                    const processedUrl = await processLogo(file);
                    onCustomizationChange({
                      ...customization,
                      logoFile: file,
                      fileName: file.name,
                      logoPreviewUrl: processedUrl,
                    });
                    // Auto-scroll up to see the logo applied to the product image
                    setTimeout(() => {
                      document.getElementById('product-gallery-container')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }, 150);
                  } catch (error) {
                    console.error('Failed to process logo:', error);
                    // fallback
                    const reader = new FileReader();
                    reader.onload = (ev) => {
                      onCustomizationChange({
                        ...customization,
                        logoFile: file,
                        fileName: file.name,
                        logoPreviewUrl: ev.target?.result as string,
                      });
                      setTimeout(() => {
                        document.getElementById('product-gallery-container')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }, 150);
                    };
                    reader.readAsDataURL(file);
                  }
                }}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
              />
              <div className="flex items-center gap-4 p-1 border border-[var(--brand-border)] group-hover:border-gray-400 rounded-lg bg-transparent transition-colors relative z-0">
                <div className="px-5 py-2.5 bg-brand-primary/10 text-brand-primary font-semibold text-sm rounded-md">
                  Choose File
                </div>
                <div className="text-[14px] text-brand-body truncate flex-1">
                  {customization.logoFile?.name || (customization as any).fileName || 'No file chosen'}
                </div>
              </div>
            </div>
          </div>

          <div>
            <div className="text-xl font-bold text-brand-body mb-4">Choose Branding Type</div>
            <div className={`grid grid-cols-1 ${isUvOnly ? 'max-w-sm' : 'sm:grid-cols-3'} gap-4`}>
              {/* UV Print Card */}
              <div 
                onClick={() => onCustomizationChange({ ...customization, blockingType: 'UV Print', foilColor: undefined })}
                className={`cursor-pointer rounded-xl border-2 transition-all p-3 ${customization.blockingType === 'UV Print' ? 'border-brand-primary bg-brand-tint' : 'border-[var(--brand-border)] hover:border-gray-400 bg-transparent'}`}
              >
                  <div 
                    className="aspect-[3/2] rounded-lg mb-3 flex items-center justify-center overflow-hidden relative"
                    style={brandingPreviewStyle}
                 >
                    {customization.logoPreviewUrl ? (
                       <div 
                         className="absolute inset-0 m-6 pointer-events-none"
                         style={{
                           backgroundImage: `url(${customization.logoPreviewUrl})`,
                           backgroundSize: 'contain',
                           backgroundRepeat: 'no-repeat',
                           backgroundPosition: 'center',
                           filter: 'drop-shadow(0px 1px 2px rgba(0,0,0,0.15))'
                         }}
                       />
                    ) : (
                       <div className="text-gray-400 text-sm font-medium">Logo Preview</div>
                    )}
                 </div>
                 <div className="font-bold text-brand-body">UV Print</div>
                 <div className="text-[12px] text-gray-500 mt-1 mb-2 leading-relaxed">Full colour digital printing directly onto the product surface.</div>
                 <div className="text-[12px] font-bold text-brand-primary mb-1">{getExtraCostLabel('UV Print')} per unit</div>
                 <div className="text-[12px] font-bold text-brand-primary mb-2">+ {formatGBP(getBrandingSetupFee('UV Print'))} one-off set-up (ex VAT)</div>

              </div>

              {!isUvOnly && (
                <>
              {/* Foil Blocked Card */}
              <div 
                onClick={() => {
                  const newFoil = customization.foilColor || 'Gold';
                  const newCustomization = { ...customization, blockingType: 'Foil blocked', foilColor: newFoil };
                  if (customization.cornerEdges === 'Gold' || customization.cornerEdges === 'Silver') {
                    newCustomization.cornerEdges = newFoil as 'Gold' | 'Silver';
                  }
                  onCustomizationChange(newCustomization);
                }}
                className={`cursor-pointer rounded-xl border-2 transition-all p-3 ${customization.blockingType === 'Foil blocked' ? 'border-brand-primary bg-brand-tint' : 'border-[var(--brand-border)] hover:border-gray-400 bg-transparent'}`}
              >
                  <div 
                    className="aspect-[3/2] rounded-lg mb-3 flex items-center justify-center overflow-hidden relative"
                    style={brandingPreviewStyle}
                 >
                    {customization.logoPreviewUrl ? (
                      <div 
                        className="absolute inset-0 m-6 pointer-events-none"
                        style={{
                          maskImage: `url(${stampMaskUrl})`,
                          WebkitMaskImage: `url(${stampMaskUrl})`,
                          maskSize: 'contain',
                          WebkitMaskSize: 'contain',
                          maskRepeat: 'no-repeat',
                          WebkitMaskRepeat: 'no-repeat',
                          maskPosition: 'center',
                          WebkitMaskPosition: 'center',
                          backgroundImage: customization.foilColor === 'Gold' ? 'url(/images/foil/gold.avif)' : 'url(/images/foil/silver.avif)',
                          backgroundSize: 'cover',
                          backgroundPosition: 'center',
                          opacity: 0.95,
                          filter: 'drop-shadow(0px 1px 3px rgba(0,0,0,0.3))'
                        }}
                      />
                    ) : (
                       <div className="text-gray-400 text-sm font-medium">Logo Preview</div>
                    )}
                 </div>
                 <div className="font-bold text-brand-body">Foil blocked</div>
                 <div className="text-[12px] text-gray-500 mt-1 mb-2 leading-relaxed">Metallic foil stamped into the cover for a premium finish.</div>
                 <div className="text-[12px] font-bold text-brand-primary mb-2">+ {formatGBP(getBrandingSetupFee('Foil blocked'))} one-off set-up (ex VAT)</div>

                 
                 {customization.blockingType === 'Foil blocked' && (
                    <div className="mt-auto pt-3 border-t border-gray-200/60" onClick={e => e.stopPropagation()}>
                       <div className="text-xs font-semibold text-gray-600 mb-2 uppercase tracking-wide">Foil colour</div>
                       <div className="flex gap-3">
                         {['Gold', 'Silver'].map(color => (
                            <button
                              key={color}
                              type="button"
                              onClick={() => {
                                const newCustomization = { ...customization, foilColor: color };
                                if (customization.cornerEdges === 'Gold' || customization.cornerEdges === 'Silver') {
                                  newCustomization.cornerEdges = color as 'Gold' | 'Silver';
                                }
                                onCustomizationChange(newCustomization);
                              }}
                              title={color}
                              className={`w-7 h-7 rounded-full border-2 transition-transform hover:scale-110 ${customization.foilColor === color ? 'border-gray-800 scale-110 shadow-md' : 'border-transparent shadow-sm'}`}
                              style={{ background: color === 'Gold' ? 'linear-gradient(135deg, #F3E5AB, #D4AF37, #AA7C11)' : 'linear-gradient(135deg, #F5F5F5, #C0C0C0, #808080)' }}
                            />
                         ))}
                       </div>
                    </div>
                 )}
              </div>

              {/* Blind Debossed Card */}
              <div 
                onClick={() => onCustomizationChange({ ...customization, blockingType: 'Embossed', foilColor: undefined })}
                className={`cursor-pointer rounded-xl border-2 transition-all p-3 ${customization.blockingType === 'Embossed' ? 'border-brand-primary bg-brand-tint' : 'border-[var(--brand-border)] hover:border-gray-400 bg-transparent'}`}
              >
                  <div 
                    className="aspect-[3/2] rounded-lg mb-3 flex items-center justify-center overflow-hidden relative"
                    style={brandingPreviewStyle}
                 >
                    {customization.logoPreviewUrl ? (
                      <>
                        {/* Debossed Shadow Edge (Top-Left Inner Edge) */}
                        <div
                          className="absolute inset-0 pointer-events-none m-6"
                          style={{
                            maskImage: `url(${stampMaskUrl}), url(${stampMaskUrl})`,
                            WebkitMaskImage: `url(${stampMaskUrl}), url(${stampMaskUrl})`,
                            maskPosition: 'center, calc(50% + 1.5px) calc(50% + 1.5px)',
                            WebkitMaskPosition: 'center, calc(50% + 1.5px) calc(50% + 1.5px)',
                            maskSize: 'contain, contain',
                            WebkitMaskSize: 'contain, contain',
                            maskRepeat: 'no-repeat, no-repeat',
                            WebkitMaskRepeat: 'no-repeat, no-repeat',
                            maskComposite: 'subtract',
                            WebkitMaskComposite: 'source-out',
                            backgroundColor: 'rgba(0, 0, 0, 0.65)',
                            mixBlendMode: 'multiply',
                            filter: 'blur(0.5px)',
                          }}
                        />
                        {/* Debossed Highlight Edge (Bottom-Right Inner Edge) */}
                        <div
                          className="absolute inset-0 pointer-events-none m-6"
                          style={{
                            maskImage: `url(${stampMaskUrl}), url(${stampMaskUrl})`,
                            WebkitMaskImage: `url(${stampMaskUrl}), url(${stampMaskUrl})`,
                            maskPosition: 'center, calc(50% - 1.5px) calc(50% - 1.5px)',
                            WebkitMaskPosition: 'center, calc(50% - 1.5px) calc(50% - 1.5px)',
                            maskSize: 'contain, contain',
                            WebkitMaskSize: 'contain, contain',
                            maskRepeat: 'no-repeat, no-repeat',
                            WebkitMaskRepeat: 'no-repeat, no-repeat',
                            maskComposite: 'subtract',
                            WebkitMaskComposite: 'source-out',
                            backgroundColor: 'rgba(255, 255, 255, 0.5)',
                            mixBlendMode: 'screen',
                            filter: 'blur(0.5px)',
                          }}
                        />
                        {/* Debossed Base Fill (slight darkening of the pressed area) */}
                        <div
                          className="absolute inset-0 pointer-events-none m-6"
                          style={{
                            maskImage: `url(${stampMaskUrl})`,
                            WebkitMaskImage: `url(${stampMaskUrl})`,
                            maskPosition: 'center',
                            WebkitMaskPosition: 'center',
                            maskSize: 'contain',
                            WebkitMaskSize: 'contain',
                            maskRepeat: 'no-repeat',
                            WebkitMaskRepeat: 'no-repeat',
                            backgroundColor: 'rgba(0, 0, 0, 0.08)',
                            mixBlendMode: 'multiply',
                          }}
                        />
                      </>
                    ) : (
                       <div className="absolute inset-0 flex items-center justify-center text-gray-500 text-sm font-medium">Logo Preview</div>
                    )}
                 </div>
                 <div className="font-bold text-brand-body">Blind debossed</div>
                 <div className="text-[12px] text-gray-500 mt-1 mb-2 leading-relaxed">Logo is pressed directly into the material for a subtle effect.</div>
                 <div className="text-[12px] font-bold text-brand-primary mb-2">+ {formatGBP(getBrandingSetupFee('Embossed'))} one-off set-up (ex VAT)</div>

              </div>
                </>
              )}

            </div>
          </div>

          <div className="pt-6 border-t border-gray-100 flex flex-col sm:flex-row justify-end mt-4">
            <button
              id="customizer-btn-step-1"
              type="button"
              onClick={() => onStepChange(2)}
              disabled={!customization.logoPreviewUrl}
              className="w-full sm:w-auto px-4 sm:px-8 py-3 bg-brand-primary text-white font-bold rounded-lg hover:bg-brand-primary-dark transition-colors disabled:opacity-50 whitespace-nowrap text-center"
            >
              Proceed to Position &rarr;
            </button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-300">
          <div>
            <div className="text-xl font-bold text-brand-body mb-4">Placement</div>
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'top-left', label: 'Top left' },
                { id: 'top-center', label: 'Top centre' },
                { id: 'top-right', label: 'Top right' },
                { id: 'center', label: 'Centre' },
                { id: 'bottom-left', label: 'Bottom left' },
                { id: 'bottom-center', label: 'Bottom centre' },
                { id: 'bottom-right', label: 'Bottom right' },
              ].filter((pos) => {
                // Bi-colour diaries (NB-BK): exclude top-left and bottom-left due to spine stitch
                if (isBicolour && (pos.id === 'top-left' || pos.id === 'bottom-left')) return false;
                // Horizon diaries (HZ-BK): exclude all top positions due to top header banner
                if (isHorizon && (pos.id === 'top-left' || pos.id === 'top-center' || pos.id === 'top-right')) return false;
                return true;
              }).map((pos) => {
                const isSelected = (customization.logoPosition?.label || 'center') === pos.id;
                
                return (
                  <button
                    key={pos.id}
                    type="button"
                    onClick={() => {
                      onCustomizationChange({
                        ...customization,
                        // Reset x and y to 0, and set the label so the overlay can anchor it
                        logoPosition: { x: 0, y: 0, label: pos.id }
                      });
                    }}
                    className={`px-4 py-3 rounded-lg border-2 text-[13px] font-bold transition-all flex flex-col items-center justify-center gap-1 min-w-[100px] flex-1 ${isSelected ? 'border-brand-primary bg-brand-tint text-brand-primary' : 'border-[var(--brand-border)] bg-[#f8f7f5] text-brand-body hover:border-gray-400'}`}
                  >
                    <div className={`relative w-[22px] h-[30px] border-[1.5px] rounded-[3px] mb-1.5 transition-colors overflow-hidden ${isSelected ? 'border-brand-primary bg-white' : 'border-gray-400 bg-white'}`}>
                      {isBicolour && (
                        <div className="absolute top-0 bottom-0 left-0 w-[30%] bg-gray-200 border-r border-gray-300" />
                      )}
                      <div className={`absolute w-[4px] h-[4px] rounded-full transition-colors ${isSelected ? 'bg-brand-primary' : 'bg-gray-400'} ${
                        pos.id === 'top-left' ? 'top-[3px] left-[3px]' :
                        pos.id === 'top-center' ? (isBicolour ? 'top-[3px] left-[65%] -translate-x-1/2' : 'top-[3px] left-1/2 -translate-x-1/2') :
                        pos.id === 'top-right' ? 'top-[3px] right-[3px]' :
                        pos.id === 'center' ? (isBicolour ? 'top-1/2 left-[65%] -translate-x-1/2 -translate-y-1/2' : 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2') :
                        pos.id === 'bottom-left' ? 'bottom-[3px] left-[3px]' :
                        pos.id === 'bottom-center' ? (isBicolour ? 'bottom-[3px] left-[65%] -translate-x-1/2' : 'bottom-[3px] left-1/2 -translate-x-1/2') :
                        'bottom-[3px] right-[3px]'
                      }`} />
                    </div>
                    {pos.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-xl font-bold text-brand-body mb-4">Logo Scale</div>
            <div className="flex items-center gap-4 max-w-md bg-gray-50 p-4 rounded-lg border border-gray-100">
              <span className="text-[13px] text-brand-body font-bold w-10">{Math.round(customization.logoScale * 100)}%</span>
              <input
                type="range"
                min="0.5"
                max="1.5"
                step="0.1"
                value={customization.logoScale}
                onChange={(e) => onCustomizationChange({ ...customization, logoScale: parseFloat(e.target.value) })}
                className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-brand-primary"
              />
              <span className="text-[13px] text-gray-500 font-medium w-10 text-right">150%</span>
            </div>
          </div>

          <div className="pt-6 border-t border-gray-100 flex flex-col sm:flex-row justify-between gap-3 mt-4">
             <button
                type="button"
                onClick={() => onStepChange(1)}
                className="w-full sm:w-auto px-4 sm:px-6 py-3 bg-white border border-gray-300 text-brand-body font-bold rounded-lg hover:bg-gray-50 transition-colors whitespace-nowrap text-center"
             >
                &larr; Back to Branding
             </button>
             <button
                id="customizer-btn-step-2"
                type="button"
                onClick={() => cornerEdgesPricing.size ? onStepChange(3) : handleProceedToReview()}
                disabled={isGeneratingProof}
                className="w-full sm:w-auto px-4 sm:px-8 py-3 bg-brand-primary text-white font-bold rounded-lg hover:bg-brand-primary-dark transition-colors disabled:opacity-50 whitespace-nowrap text-center"
             >
                Proceed to {cornerEdgesPricing.size ? 'Extras' : 'Review'} &rarr;
             </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-300">
          <div>
            <div className="text-xl font-bold text-brand-body mb-2 uppercase tracking-wide text-[13px] text-gray-700">Corner Edges</div>
            <p className="text-[12px] leading-relaxed text-gray-500 mb-4">
              Includes a pair of metal corners, fitted to the front cover only. The rear cover is supplied without corners.
              {cornerEdgesPricing.size && ` ${cornerEdgesPricing.size} corners are used for this product.`}
            </p>
            <div className="grid grid-cols-3 gap-4">
              
              {/* None Card */}
              <div 
                onClick={() => onCustomizationChange({ ...customization, cornerEdges: 'None' })}
                className={`cursor-pointer rounded-xl border-2 transition-all p-4 flex flex-col items-center justify-center min-h-[120px] ${customization.cornerEdges === 'None' ? 'border-brand-primary bg-brand-tint' : 'border-[var(--brand-border)] hover:border-gray-400 bg-transparent'}`}
              >
                 <div 
                   className="w-10 h-10 rounded mb-3 shadow-sm border border-black/10" 
                   style={{ 
                     backgroundColor: getColorBackground(activeColorHex, '#f3f4f6'),
                     backgroundImage: coverImageSrc ? `url(${coverImageSrc})` : undefined,
                     backgroundSize: coverImageSrc ? '310%' : undefined,
                     backgroundPosition: 'center',
                     backgroundRepeat: 'no-repeat'
                   }} 
                 />
                 <div className="font-bold text-brand-body">None</div>
                 <div className="text-[12px] text-gray-500 mt-1">Included</div>
              </div>

              {/* Gold Card */}
              <div 
                onClick={() => onCustomizationChange({ ...customization, cornerEdges: 'Gold' })}
                className={`cursor-pointer rounded-xl border-2 transition-all p-4 flex flex-col items-center justify-center min-h-[120px] ${customization.cornerEdges === 'Gold' ? 'border-brand-primary bg-brand-tint' : 'border-[var(--brand-border)] hover:border-gray-400 bg-transparent'}`}
              >
                 <div 
                   className="w-10 h-10 rounded mb-3 relative shadow-sm border border-black/10"
                   style={{ 
                     backgroundColor: getColorBackground(activeColorHex, '#f3f4f6'),
                     backgroundImage: coverImageSrc ? `url(${coverImageSrc})` : undefined,
                     backgroundSize: coverImageSrc ? '310%' : undefined,
                     backgroundPosition: 'center',
                     backgroundRepeat: 'no-repeat'
                   }}
                 >
                    <div className="absolute -top-[1px] -right-[1px] w-[65%] h-[65%]">
                      <svg width="100%" height="100%" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ overflow: 'visible' }}>
                        <defs>
                          <linearGradient id="btnGrad-gold" x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stopColor="#D4AF37" />
                            <stop offset="15%" stopColor="#FFF4D0" />
                            <stop offset="35%" stopColor="#AA7C11" />
                            <stop offset="65%" stopColor="#F9E596" />
                            <stop offset="100%" stopColor="#8A6311" />
                          </linearGradient>
                          <filter id="btnShadow-gold" x="-20%" y="-20%" width="150%" height="150%">
                            <feDropShadow dx="-1" dy="2" stdDeviation="1.5" floodColor="#000000" floodOpacity="0.4" />
                          </filter>
                        </defs>
                        <g filter="url(#btnShadow-gold)">
                          <path d="M 0 0 L 36 0 Q 40 0 40 4 L 40 40 L 34 40 L 34 10 Q 34 6 30 6 L 0 6 Z" fill="url(#btnGrad-gold)" />
                          <path d="M 0 6 L 30 6 Q 34 6 34 10 L 34 40" stroke="rgba(0,0,0,0.6)" strokeWidth="0.75" fill="none" />
                          <path d="M 0 0 L 36 0 Q 40 0 40 4 L 40 40" stroke="rgba(0,0,0,0.3)" strokeWidth="0.5" fill="none" />
                          <path d="M 0 1.5 L 35 1.5 Q 38.5 1.5 38.5 5 L 38.5 40" stroke="rgba(255,255,255,0.9)" strokeWidth="1.2" fill="none" style={{ filter: 'blur(0.5px)' }} />
                          <path d="M 0 3 L 34 3 Q 37 3 37 6 L 37 40" stroke="rgba(255,255,255,0.4)" strokeWidth="2" fill="none" style={{ filter: 'blur(1px)' }} />
                          <path d="M 0 5 L 31 5 Q 35 5 35 9 L 35 40" stroke="rgba(0,0,0,0.3)" strokeWidth="1" fill="none" style={{ filter: 'blur(1px)' }} />
                        </g>
                      </svg>
                    </div>
                 </div>
                 <div className="font-bold text-brand-body">Gold</div>
                 <div className="text-[12px] text-gray-500 mt-1 text-center">{cornerPriceLabel}</div>
              </div>

              {/* Silver Card */}
              <div 
                onClick={() => onCustomizationChange({ ...customization, cornerEdges: 'Silver' })}
                className={`cursor-pointer rounded-xl border-2 transition-all p-4 flex flex-col items-center justify-center min-h-[120px] ${customization.cornerEdges === 'Silver' ? 'border-brand-primary bg-brand-tint' : 'border-[var(--brand-border)] hover:border-gray-400 bg-transparent'}`}
              >
                 <div 
                   className="w-10 h-10 rounded mb-3 relative shadow-sm border border-black/10"
                   style={{ 
                     backgroundColor: getColorBackground(activeColorHex, '#f3f4f6'),
                     backgroundImage: coverImageSrc ? `url(${coverImageSrc})` : undefined,
                     backgroundSize: coverImageSrc ? '310%' : undefined,
                     backgroundPosition: 'center',
                     backgroundRepeat: 'no-repeat'
                   }}
                 >
                    <div className="absolute -top-[1px] -right-[1px] w-[65%] h-[65%]">
                      <svg width="100%" height="100%" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ overflow: 'visible' }}>
                        <defs>
                          <linearGradient id="btnGrad-silver" x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stopColor="#A0A0A0" />
                            <stop offset="15%" stopColor="#FFFFFF" />
                            <stop offset="35%" stopColor="#707070" />
                            <stop offset="65%" stopColor="#E0E0E0" />
                            <stop offset="100%" stopColor="#505050" />
                          </linearGradient>
                          <filter id="btnShadow-silver" x="-20%" y="-20%" width="150%" height="150%">
                            <feDropShadow dx="-1" dy="2" stdDeviation="1.5" floodColor="#000000" floodOpacity="0.4" />
                          </filter>
                        </defs>
                        <g filter="url(#btnShadow-silver)">
                          <path d="M 0 0 L 36 0 Q 40 0 40 4 L 40 40 L 34 40 L 34 10 Q 34 6 30 6 L 0 6 Z" fill="url(#btnGrad-silver)" />
                          <path d="M 0 6 L 30 6 Q 34 6 34 10 L 34 40" stroke="rgba(0,0,0,0.6)" strokeWidth="0.75" fill="none" />
                          <path d="M 0 0 L 36 0 Q 40 0 40 4 L 40 40" stroke="rgba(0,0,0,0.3)" strokeWidth="0.5" fill="none" />
                          <path d="M 0 1.5 L 35 1.5 Q 38.5 1.5 38.5 5 L 38.5 40" stroke="rgba(255,255,255,0.9)" strokeWidth="1.2" fill="none" style={{ filter: 'blur(0.5px)' }} />
                          <path d="M 0 3 L 34 3 Q 37 3 37 6 L 37 40" stroke="rgba(255,255,255,0.4)" strokeWidth="2" fill="none" style={{ filter: 'blur(1px)' }} />
                          <path d="M 0 5 L 31 5 Q 35 5 35 9 L 35 40" stroke="rgba(0,0,0,0.3)" strokeWidth="1" fill="none" style={{ filter: 'blur(1px)' }} />
                        </g>
                      </svg>
                    </div>
                 </div>
                 <div className="font-bold text-brand-body">Silver</div>
                 <div className="text-[12px] text-gray-500 mt-1 text-center">{cornerPriceLabel}</div>
              </div>

            </div>
          </div>

          <div className="pt-6 border-t border-gray-100 flex flex-col sm:flex-row justify-between gap-3 mt-4">
             <button
                type="button"
                onClick={() => onStepChange(2)}
                className="w-full sm:w-auto px-4 sm:px-6 py-3 bg-white border border-gray-300 text-brand-body font-bold rounded-lg hover:bg-gray-50 transition-colors whitespace-nowrap text-center"
             >
                &larr; Back to Position
             </button>
             <button
                id="customizer-btn-step-3"
                type="button"
                onClick={async () => {
                  onStepChange(4);
                  if (onGenerateProof) {
                    setIsGeneratingProof(true);
                    try {
                      const result = await onGenerateProof();
                      if (result) {
                        onCustomizationChange({ ...customization, ...result });
                      }
                    } finally {
                      setIsGeneratingProof(false);
                    }
                  }
                }}
                disabled={isGeneratingProof}
                className="w-full sm:w-auto px-4 sm:px-8 py-3 bg-brand-primary text-white font-bold rounded-lg hover:bg-brand-primary-dark transition-colors disabled:opacity-50 whitespace-nowrap text-center"
             >
                Proceed to Review &rarr;
             </button>
          </div>
        </div>
      )}      {step === 4 && (
        <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-300">
          <div>
            <div className="space-y-4 mb-8">
               <div className="flex justify-between items-center py-2 border-b border-gray-100">
                  <div className="text-brand-body font-medium">Branding</div>
                  <div className="text-brand-body font-bold">
                     {customization.blockingType}
                     {customization.blockingType === 'Foil blocked' && customization.foilColor ? ' · ' + customization.foilColor : ''}
                  </div>
               </div>
               <div className="flex justify-between items-center py-2 border-b border-gray-100">
                  <div className="text-brand-body font-medium">Position</div>
                  <div className="text-brand-body font-bold">
                     {customization.logoPosition?.label ? 
                        customization.logoPosition.label.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') : 'Center'}
                  </div>
               </div>
               {cornerEdgesPricing.size && (
                 <div className="flex justify-between items-center py-2 border-b border-gray-100">
                    <div className="text-brand-body font-medium">Corner edges</div>
                    <div className="text-brand-body font-bold">{customization.cornerEdges}</div>
                 </div>
               )}
            </div>
            
            <div className="flex flex-col sm:flex-row gap-6 items-center p-6 bg-white rounded-xl border border-gray-200 min-h-[160px] shadow-sm">
              {isGeneratingProof ? (
                 <div className="flex w-full items-center justify-center gap-4 py-8">
                   <div className="w-8 h-8 border-4 border-brand-primary/30 border-t-brand-primary rounded-full animate-spin" />
                   <div className="text-sm font-medium text-gray-600 animate-pulse">Generating your digital proof...</div>
                 </div>
              ) : customization.fullPreviewUrl ? (
                 <>
                   <div className="w-32 sm:w-36 h-auto shrink-0 bg-white rounded overflow-hidden">
                     <img 
                       src={customization.fullPreviewUrl} 
                       alt="Digital Proof" 
                       className="w-full h-auto mix-blend-multiply" 
                     />
                   </div>
                   <div className="flex-1 text-center sm:text-left">
                     <div className="font-bold text-brand-body mb-1">Digital proof included</div>
                     <p className="text-[13px] text-gray-500 mb-4 max-w-sm">
                       We'll send a final digital proof via email for your approval before production.
                     </p>
                     <button
                       type="button"
                       onClick={async () => {
                         if (!onGenerateProof) return;
                         setIsGeneratingProof(true);
                         try {
                            const { generateDigitalProof } = await import('../utils/generate-pdf');
                            const { calculateProductPrice, getBrandingSetupFee } = await import('../utils/pricing');
                            const priceDetails = calculateProductPrice({
                                quantity,
                                basePrice,
                                tiers,
                                customizationEnabled: customization.enabled,
                                blockingType: customization.blockingType,
                                isGifts: false,
                                cornerEdges: customization.cornerEdges,
                            });
                            const finalUnitPrice = priceDetails.unitPrice + (customization.cornerEdges !== 'None' ? getCornerEdgesPricing(product).pricePerPair : 0);
                            const setupFee = customization.enabled ? getBrandingSetupFee(customization.blockingType) : 0;
                            const pdfBuffer = await generateDigitalProof(product, customization, quantity, finalUnitPrice, activeColorName, setupFee);
                            const blob = new Blob([pdfBuffer], { type: 'application/pdf' });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = 'proof-' + product.slug + '.pdf';
                            document.body.appendChild(a);
                            a.click();
                            document.body.removeChild(a);
                            URL.revokeObjectURL(url);
                         } catch (err) {
                            console.error(err);
                            alert("Failed to generate PDF. Please try again.");
                         } finally {
                            setIsGeneratingProof(false);
                         }
                       }}
                       disabled={isGeneratingProof}
                       className="text-brand-primary font-bold text-[14px] hover:underline disabled:opacity-50"
                     >
                       Download proof (PDF) &darr;
                     </button>
                   </div>
                 </>
              ) : (
                 <div className="w-full text-center text-red-500 text-sm font-medium">Failed to generate proof. Please go back and try again.</div>
              )}
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row justify-between items-center gap-3 mt-4">
             <button
                type="button"
                onClick={() => onStepChange(cornerEdgesPricing.size ? 3 : 2)}
                className="w-full sm:w-auto px-4 sm:px-6 py-3 bg-white border border-gray-300 text-brand-body font-bold rounded-lg hover:bg-gray-50 transition-colors whitespace-nowrap text-center"
             >
                &larr; Back to {cornerEdgesPricing.size ? 'Extras' : 'Position'}
             </button>
             {onAddToCart && (
               <button
                  type="button"
                  onClick={onAddToCart}
                  disabled={isAdding || isGeneratingProof || !customization.fullPreviewUrl}
                  className="w-full flex-1 py-3 bg-brand-primary text-white font-bold rounded-lg hover:bg-brand-primary-dark transition-colors disabled:opacity-50 whitespace-nowrap text-center"
               >
                  {isAdding ? 'Processing...' : (amendKey ? 'Update Basket' : 'Add to Basket')}
               </button>
             )}
          </div>
          
          <button
             type="button"
             onClick={() => window.location.href = '/diaries'}
             className="w-full py-3 bg-white text-brand-primary border border-brand-primary font-bold rounded-lg hover:bg-gray-50 transition-colors cursor-pointer"
          >
             Continue Shopping
          </button>
        </div>
      )}
    </div>
  );
};
