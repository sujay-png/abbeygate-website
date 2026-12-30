'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useLenis } from 'lenis/react';
import Image from 'next/image';
import type { StoreProduct, PriceTier } from '../types/store-product';
import dynamic from 'next/dynamic';
import type { CustomizationState } from './ProductCustomizer';
import { useCart } from '@/features/cart/context/CartContext';
import { useVat } from '@/context/VatContext';
import { getPageLayoutSection } from '@/data/internal-page-layouts';
import { findPriceTier, getBrandingSetupFee, CORNER_PAIRS_PER_PRODUCT, CUSTOMIZATION_MIN_QTY, formatGBP, getCornerEdgesPricing, isGiftsProduct, isUvOnlyProduct, LOGO_BLOCKING_PRICES, LOGO_CUSTOMIZATION_FEE, VAT_RATE, calculateProductPrice } from '../utils/pricing';
import { getLogoAnchors, getImageBoundingBox, getProductPhysicalDimensionsMm, sanitizeImageUrl, stripHtml, isBicolourProduct, isHorizonProduct } from '../utils/product-helpers';
import { parseCornerSizeMm, type ProductImageBounds } from '../utils/corner-clips';
import { getColorBackground } from '../utils/color-helpers';
import { getBaseName, getNameColour } from '../utils/product-name';
import { finalUnitPrice, isOutletCategory, roundToPence, standardUnitPrice } from '../utils/outlet';
import { OutletBadge, OutletPriceBreakdown, WasPrice } from './Outlet';
import { TrustIndicators } from '@/components/home/TrustIndicators';
import { Send, X, ChevronLeft, ChevronRight, ZoomIn, Check } from 'lucide-react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import * as idb from '@/lib/idb';
import { RelatedProductsClient } from './RelatedProductsClient';

import type { CustomTab } from '@/features/products/services/store-products';

// The customiser is only shown after "Start customising", so keep it out of the initial bundle.
const loadCustomizer = () => import('./ProductCustomizer');
const ProductCustomizer = dynamic(() => loadCustomizer().then((m) => m.ProductCustomizer), { ssr: false });
const ProductCustomizationOverlay = dynamic(
  () => import('./ProductCustomizationOverlay').then((m) => m.ProductCustomizationOverlay),
  { ssr: false },
);

const ImageWithFallback = ({ src, fallbackSrc = '/images/logo/abbeygate-business-logo.png', quality = 95, ...rest }: any) => {
  const safeSrc = sanitizeImageUrl(src);
  const [imgSrc, setImgSrc] = useState(safeSrc);

  useEffect(() => {
    setImgSrc(sanitizeImageUrl(src));
  }, [src]);

  return (
    <Image
      quality={quality}
      {...rest}
      src={imgSrc || fallbackSrc}
      {...(!rest.fill && !rest.width ? { width: 0, height: 0, sizes: "100vw" } : {})}
      style={{
        ...rest.style,
        ...(!rest.fill ? { width: '100%', height: 'auto' } : {})
      }}
      onError={() => {
        if (imgSrc !== fallbackSrc) {
          setImgSrc(fallbackSrc);
        }
      }}
    />
  );
};

export type ColorVariant = {
  productId: string;
  productName: string;
  name: string;
  slug: string;
  hex: string;
  imageSrc?: string;
  fullProduct?: StoreProduct;
};

/** Every product opens on the 25-49 price break. */
const DEFAULT_QUANTITY = 25;

type ProductDetailClientProps = {
  product: StoreProduct;
  tiers: PriceTier[];
  basePrice: number;
  colorVariants?: ColorVariant[];
  customTabs?: CustomTab[];
  amendKey?: string;
  relatedProducts?: React.ReactNode;
};

import { trackViewItem } from '@/lib/analytics';

export const ProductDetailClient = ({
  product: initialProduct,
  tiers,
  basePrice,
  colorVariants = [],
  customTabs = [],
  amendKey: propAmendKey,
  relatedProducts,
}: ProductDetailClientProps) => {
  const router = useRouter();
  const [product, setProduct] = useState(initialProduct);
  const [amendKey, setAmendKey] = useState<string | undefined>(propAmendKey);

  useEffect(() => {
    if (propAmendKey !== undefined) {
      setAmendKey(propAmendKey);
    } else if (typeof window !== 'undefined') {
      const param = new URLSearchParams(window.location.search).get('amend');
      if (param) setAmendKey(param);
    }
  }, [propAmendKey]);

  useEffect(() => {
    setProduct(initialProduct);
    trackViewItem(initialProduct);
  }, [initialProduct.slug, initialProduct]);

  // Variant images are optimized and cached on demand when hovered/selected rather than preloading all 1080w images upfront.

  const { addItem, updateItem, items } = useCart();
  const isGifts = isGiftsProduct(product);
  const isUvOnly = isUvOnlyProduct(product);
  const pageLayoutSection = getPageLayoutSection(product);
  const defaultBlockingType = isUvOnly ? 'UV Print' : 'Embossed';
  const cornerEdgesPricing = getCornerEdgesPricing(product);
  const activeColorHex = colorVariants.find(c => c.slug === product.slug)?.hex;
  const activeColorName = colorVariants.find(c => c.slug === product.slug)?.name;

  const previewContainerRef = useRef<HTMLDivElement>(null);
  const imageElementRef = useRef<HTMLDivElement>(null);
  const customizerSectionRef = useRef<HTMLDivElement>(null);
  const [quantity, setQuantity] = useState(DEFAULT_QUANTITY);
  const [priceDetails, setPriceDetails] = useState({
    unitPrice: basePrice,
    standardUnitPrice: undefined as number | undefined,
    totalPrice: basePrice * DEFAULT_QUANTITY,
    statusText: '',
    statusColor: '',
    discountRate: 0,
    discountLabel: ''
  });
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isZooming, setIsZooming] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState('center center');

  useEffect(() => {
    setActiveImageIndex(0);
  }, [product.slug]);

  const [activeTab, setActiveTab] = useState('Description');
  const [isCustomizingStarted, setIsCustomizingStarted] = useState(false);
  const [customizerStep, setCustomizerStep] = useState<1 | 2 | 3 | 4>(1);

  // Warm the customiser chunk after first paint so "Start customising" opens instantly.
  useEffect(() => {
    const ric = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 2000));
    ric(() => { void loadCustomizer(); });
  }, []);

  // If extras are disabled for this product, bypass step 3 (Extras)
  useEffect(() => {
    if (!cornerEdgesPricing.size && customizerStep === 3) {
      setCustomizerStep(4);
    }
  }, [cornerEdgesPricing.size, customizerStep]);
  const prevCustomizingStarted = useRef(false);
  const prevCustomizerStep = useRef(customizerStep);

  // Track customiser steps precisely whenever the user proceeds, and track exits
  useEffect(() => {
    // If they just started or moved to a new step
    if (isCustomizingStarted) {
      import('@/lib/analytics').then(({ trackCustomiserStep }) => {
        let stepName = '';
        if (customizerStep === 1) stepName = 'start_customising';
        if (customizerStep === 2) stepName = 'proceed_to_position';
        if (customizerStep === 3) stepName = 'proceed_to_extras';
        if (customizerStep === 4) stepName = 'proceed_to_review';
        
        if (stepName) trackCustomiserStep(stepName, product.name);
      });
    } 
    // If they canceled customisation (it changed from true to false)
    else if (prevCustomizingStarted.current === true && !isCustomizingStarted) {
      // CAPTURE SYNCHRONOUSLY before the async import runs!
      const stepToTrack = prevCustomizerStep.current;
      import('@/lib/analytics').then(({ trackCustomiserStep }) => {
        let stepName = '';
        if (stepToTrack === 1) stepName = 'exit_branding';
        if (stepToTrack === 2) stepName = 'exit_position';
        if (stepToTrack === 3) stepName = 'exit_extras';
        if (stepToTrack === 4) stepName = 'exit_review';
        
        if (stepName) trackCustomiserStep(stepName, product.name);
      });
    }

    prevCustomizingStarted.current = isCustomizingStarted;
    prevCustomizerStep.current = customizerStep;
  }, [customizerStep, isCustomizingStarted, product.name]);

  const { showPricesIncludingVat } = useVat();
  const isCustomizationSurface = activeImageIndex === 0;
  const [customization, setCustomization] = useState<CustomizationState>({
    enabled: !isGifts,
    blockingType: defaultBlockingType,
    logoScale: 1.0,
    logoPosition: { x: 0, y: 0 },
    cornerEdges: 'None',
  });

  // Hydrate the full branding spec (choice, position, foil, corner edges,
  // logoPreviewUrl, fullPreviewUrl, quantity) stashed by the cart before
  // navigating here to amend. Without this the Review step opens with an
  // empty customization -> no proof ("Failed to generate proof") and a
  // disabled Update Basket button. logoFile is rehydrated separately below.
  useEffect(() => {
    if (amendKey) {
      const sessionData = sessionStorage.getItem(`abbeygate-amend-${amendKey}`);
      if (sessionData) {
        try {
          const parsed = JSON.parse(sessionData);
          setCustomization(prev => ({
            ...prev,
            ...parsed,
            blockingType: isUvOnly ? 'UV Print' : (parsed.choice || prev.blockingType),
            foilColor: isUvOnly ? undefined : parsed.foilColor,
            logoPosition: {
              ...prev.logoPosition,
              label: parsed.positionLabel || prev.logoPosition?.label,
              leftPercent: parsed.leftPercent !== undefined ? parsed.leftPercent : prev.logoPosition?.leftPercent,
              topPercent: parsed.topPercent !== undefined ? parsed.topPercent : prev.logoPosition?.topPercent,
            },
            logoFile: undefined, // Will be hydrated from CartContext once loaded
          }));
          if (parsed.quantity) setQuantity(parsed.quantity);
          setIsCustomizingStarted(true);
          // Scroll to the customizer section just like when clicking "Start Customising"
          setTimeout(() => {
            document.getElementById('customizer-section')?.scrollIntoView({ behavior: 'smooth' });
          }, 300);
        } catch (e) {
          console.error('Failed to parse amend data from sessionStorage', e);
        }
      }
    }
  }, [amendKey]);

  // Rehydrate logoFile from cart if amending
  useEffect(() => {
    if (amendKey && items.length > 0) {
      const cartItem = items.find(i => i.key === amendKey);
      if (cartItem?.customization) {
        if (cartItem.customization.logoFile) {
          setCustomization(prev => ({ 
            ...prev, 
            logoFile: cartItem.customization!.logoFile,
            logoPreviewUrl: cartItem.customization!.logoPreviewUrl,
            fullPreviewUrl: cartItem.customization!.fullPreviewUrl
          }));
        } else if (cartItem.customization.logoPreviewUrl && cartItem.customization.logoPreviewUrl.startsWith('data:image')) {
          // Rehydrate from base64 string (often happens when restoring from a saved basket where File objects can't be serialized)
          fetch(cartItem.customization.logoPreviewUrl)
            .then(res => res.blob())
            .then(blob => {
              const file = new File([blob], cartItem.customization?.fileName || 'restored-logo.png', { type: blob.type });
              setCustomization(prev => ({ 
                ...prev, 
                logoFile: file,
                logoPreviewUrl: cartItem.customization!.logoPreviewUrl,
                fullPreviewUrl: cartItem.customization!.fullPreviewUrl
              }));
            })
            .catch(e => console.error("Failed to restore logo file from base64 during amend", e));
        } else {
          setCustomization(prev => ({
            ...prev,
            logoPreviewUrl: cartItem.customization!.logoPreviewUrl,
            fullPreviewUrl: cartItem.customization!.fullPreviewUrl
          }));
        }
        setIsCustomizingStarted(true);
      }
    }
  }, [amendKey, items]);

  // Rehydrate customization state from IDB on mount
  useEffect(() => {
    if (!product || !product.slug || isGifts || amendKey) return;
    idb.get(`customization_draft_${product.slug}`).then((draftStr: any) => {
      if (draftStr) {
        let draft: any = draftStr;
        if (typeof draftStr === 'string') {
          try {
            draft = JSON.parse(draftStr);
          } catch (e) {
            draft = null;
          }
        }
        if (draft) {
          // If the draft contains a base64 logoPreviewUrl, convert it back to a File object for checkout
          const normalizedDraft = {
            ...draft,
            blockingType: isUvOnly ? 'UV Print' : draft.blockingType,
            foilColor: isUvOnly ? undefined : draft.foilColor,
          };
          if (normalizedDraft.logoPreviewUrl && normalizedDraft.logoPreviewUrl.startsWith('data:image')) {
            fetch(normalizedDraft.logoPreviewUrl)
              .then(res => res.blob())
              .then(blob => {
                const originalName = normalizedDraft.fileName || 'restored-logo.png';
                const file = new File([blob], originalName, { type: blob.type });
                setCustomization({ ...normalizedDraft, logoFile: file });
              })
              .catch(e => {
                console.error("Failed to restore logo file from base64", e);
                setCustomization(normalizedDraft);
              });
          } else {
            setCustomization(normalizedDraft);
          }
        }
      }
    }).catch(e => {
      console.error("Failed to rehydrate customization draft", e);
    });
  }, [product, isGifts, isUvOnly, amendKey]);

  // Persist customization state to localStorage on change
  useEffect(() => {
    if (!product || !product.slug || isGifts || !isCustomizingStarted || amendKey) return;

    const isDefault =
      customization.blockingType === defaultBlockingType &&
      customization.logoScale === 1.0 &&
      customization.cornerEdges === 'None' &&
      !customization.logoPreviewUrl;

    if (!isDefault) {
      const timeoutId = setTimeout(() => {
        const draftState = {
          ...customization,
          logoFile: undefined, // Cannot serialize File objects
        };
        idb.set(`customization_draft_${product.slug}`, JSON.stringify(draftState)).catch(e => {
          console.error("IDB storage failed, cannot save customization state.", e);
        });
      }, 500); // 500ms debounce
      return () => clearTimeout(timeoutId);
    }
  }, [customization, product, isGifts, isCustomizingStarted, amendKey]);

  const [isAdding, setIsAdding] = useState(false);
  const [pendingPropagate, setPendingPropagate] = useState<{ amendKey: string; customization: any; siblingsCount: number } | null>(null);
  const [isPropagating, setIsPropagating] = useState(false);
  const [boundsResult, setBoundsResult] = useState<{ src: string; bounds: ProductImageBounds | null } | null>(null);
  const [calculatingSrc, setCalculatingSrc] = useState<string | null>(null);
  const [imageAspectRatio, setImageAspectRatio] = useState<number>(1);
  const boundsCalculatedSrcRef = useRef<string | null>(null);
  const mainImageSrc = product.images[0]?.src || product.images[0]?.thumbnail || '';
  const imageBounds = boundsResult?.src === mainImageSrc ? boundsResult.bounds : null;
  const isCalculatingBounds = calculatingSrc === mainImageSrc;

  const handlePriceChange = useCallback((result: any) => {
    setPriceDetails({
      unitPrice: result.unitPrice,
      standardUnitPrice: result.standardUnitPrice,
      totalPrice: result.totalPrice,
      statusText: result.statusText || '',
      statusColor: result.statusColor || '',
      discountRate: result.discountRate || 0,
      discountLabel: result.discountLabel || ''
    });
  }, []);

  const handleCustomizationChange = useCallback((state: CustomizationState) => {
    if (state.enabled) {
      setActiveImageIndex(0);
    }
    setCustomization((prev) => {
      const visualPropsChanged =
        state.blockingType !== prev.blockingType ||
        state.cornerEdges !== prev.cornerEdges ||
        state.foilColor !== prev.foilColor ||
        state.logoPosition?.label !== prev.logoPosition?.label ||
        state.logoFile !== prev.logoFile ||
        state.logoScale !== prev.logoScale;

      if (visualPropsChanged && state.fullPreviewUrl) {
        return { ...state, fullPreviewUrl: undefined };
      }
      return state;
    });
  }, []);

  const customizationAllowed = !isGifts && quantity >= CUSTOMIZATION_MIN_QTY;
  const customizationActive = customizationAllowed && customization.enabled;
  const hasCornerEdges = customizationActive && customization.cornerEdges !== 'None';
  const cornerEdgesTotal = hasCornerEdges
    ? cornerEdgesPricing.pricePerPair * CORNER_PAIRS_PER_PRODUCT * quantity
    : 0;
  /** Ex-VAT unit price for a price break with the branding chosen, before corner edges. */
  const getBrandedTierPrice = (tier: PriceTier) => {
    if (customization.blockingType === 'UV Print' && tier.uvPrice !== undefined) return tier.uvPrice;
    const selectedPrice = LOGO_BLOCKING_PRICES[customization.blockingType.toLowerCase()] ?? LOGO_CUSTOMIZATION_FEE;
    return tier.price + Math.max(0, selectedPrice - LOGO_CUSTOMIZATION_FEE);
  };
  const selectedTier = findPriceTier(quantity, tiers);
  const isOutlet = selectedTier?.outletReduction !== undefined;
  const brandingApplicationTotal = (() => {
    if (!customizationActive) return 0;
    // Outlet shows exactly what the branding costs at this price break, as only the product is reduced.
    if (isOutlet && selectedTier.noCustomisationPrice !== undefined) {
      return roundToPence(getBrandedTierPrice(selectedTier) - selectedTier.noCustomisationPrice) * quantity;
    }
    if (customization.blockingType === 'UV Print') {
      if (selectedTier?.uvPrice) {
        const unbrandedBasePrice = Math.max(0, selectedTier.price - LOGO_CUSTOMIZATION_FEE);
        return Math.max(0, selectedTier.uvPrice - unbrandedBasePrice) * quantity;
      }
      return 0;
    }
    const selectedPrice = LOGO_BLOCKING_PRICES[customization.blockingType.toLowerCase()] ?? LOGO_CUSTOMIZATION_FEE;
    return selectedPrice * quantity;
  })();
  // `priceDetails` already includes a paid branding method (for example UV).
  // Split that premium back out so the summary matches the client-approved
  // Products / Branding / Extras breakdown without charging it twice.
  const productsTotal = Math.max(0, priceDetails.totalPrice - brandingApplicationTotal);
  const setupFee = getBrandingSetupFee(customization.blockingType);
  const customizationSubtotal = productsTotal + setupFee + brandingApplicationTotal + cornerEdgesTotal;
  const outletSaving =
    priceDetails.standardUnitPrice !== undefined
      ? (priceDetails.standardUnitPrice - priceDetails.unitPrice) * quantity
      : 0;
  const formatDisplayedPrice = (amount: number) =>
    formatGBP(showPricesIncludingVat ? amount * (1 + VAT_RATE) : amount);
  const displayedVatLabel = showPricesIncludingVat ? 'inc VAT' : 'ex VAT';

  // Customisation is only available at 25+ units — exit the stepper if quantity drops below
  useEffect(() => {
    if (!customizationAllowed && isCustomizingStarted) {
      setIsCustomizingStarted(false);
    }
  }, [customizationAllowed, isCustomizingStarted]);

  useEffect(() => {
    // If we're customizing, ProductCustomizer handles the price updates.
    if (isCustomizingStarted) return;

    const result = calculateProductPrice({
      quantity,
      basePrice,
      tiers,
      customizationEnabled: customization.enabled,
      // For the main PDP view, always show the base initial price without extra inner customisation costs
      blockingType: 'Embossed',
      cornerEdges: 'None',
      cornerEdgePrice: 0,
      isGifts
    });

    setPriceDetails(prev => {
      if (
        prev.unitPrice === result.unitPrice &&
        prev.totalPrice === result.totalPrice &&
        prev.standardUnitPrice === result.standardUnitPrice
      ) return prev;
      return {
        unitPrice: result.unitPrice,
        standardUnitPrice: result.standardUnitPrice,
        totalPrice: result.totalPrice,
        statusText: result.statusText,
        statusColor: result.statusColor,
        discountRate: result.discountRate,
        discountLabel: result.discountLabel
      };
    });
  }, [quantity, basePrice, tiers, isGifts, isCustomizingStarted, customization.enabled, customization.blockingType]);

  const handlePositionChange = useCallback((position: { x: number; y: number }) => {
    setCustomization(prev => ({ ...prev, logoPosition: position }));
  }, []);

  const activeImage = product.images[activeImageIndex] ?? product.images[0];
  const activeSrc = activeImage?.src || activeImage?.thumbnail || '';

  const handlePrevImage = (e: React.MouseEvent) => {
    e.stopPropagation();
    setActiveImageIndex((prev) => (prev === 0 ? product.images.length - 1 : prev - 1));
  };

  const handleNextImage = (e: React.MouseEvent) => {
    e.stopPropagation();
    setActiveImageIndex((prev) => (prev === product.images.length - 1 ? 0 : prev + 1));
  };

  useEffect(() => {
    if (activeSrc) {
      const activeImage = product.images.find(img => img.src === activeSrc || img.thumbnail === activeSrc);
      if (activeImage && activeImage.width && activeImage.height && activeImage.height > 0) {
        setTimeout(() => {
          setImageAspectRatio(activeImage.width! / activeImage.height!);
        }, 0);
      } else {
        const img = new window.Image();
        img.onload = () => {
          if (img.height > 0) {
            setImageAspectRatio(img.width / img.height);
          }
        };
        img.src = activeSrc;
      }
    }
  }, [activeSrc, product.images]);

  useEffect(() => {
    // Only calculate bounds for the main product image once customisation is active
    // so crawlers and non-customising visitors don't trigger /api/proxy-image on mount.
    if (!mainImageSrc || !isCustomizingStarted || !customizationActive) return;
    if (boundsCalculatedSrcRef.current === mainImageSrc) return;

    let cancelled = false;
    boundsCalculatedSrcRef.current = mainImageSrc;
    Promise.resolve().then(() => {
      if (!cancelled) setCalculatingSrc(mainImageSrc);
    });
    getImageBoundingBox(mainImageSrc).then(bounds => {
      if (cancelled) return;
      setBoundsResult({ src: mainImageSrc, bounds });
      setCalculatingSrc((prev) => (prev === mainImageSrc ? null : prev));
    });
    return () => {
      cancelled = true;
    };
  }, [mainImageSrc, isCustomizingStarted, customizationActive]);

  // Close preview on escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsPreviewOpen(false);
    };
    if (isPreviewOpen) {
      document.addEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'hidden';
      // Reset any zooming state when opening modal
      setTimeout(() => {
        setIsZooming(false);
        setZoomOrigin('center center');
      }, 0);
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [isPreviewOpen]);


  const generateProof = async (): Promise<Partial<CustomizationState> | null> => {
    const mainImageSrc = product.images[0]?.src || product.images[0]?.thumbnail || '';
    if (!mainImageSrc || !customization.enabled || isGifts) return null;

    const { width, height } = getProductPhysicalDimensionsMm(product);
    const isDiary = product.categories?.some(c =>
      c.name.toLowerCase().includes('diar') || c.slug.toLowerCase().includes('diar')
    ) ?? false;
    const isCurved = product.name?.toLowerCase().includes('lewes smoothgrain')
      || product.slug?.toLowerCase().includes('lewes-smoothgrain');
    const isBicolour = isBicolourProduct(product);
    const isHorizon = isHorizonProduct(product);

    const { composeProof } = await import('../utils/generate-proof');
    const result = await composeProof({
      productImageUrl: mainImageSrc,
      branding: {
        blockingType: customization.blockingType || '',
        foilColor: customization.foilColor,
        cornerEdges: customization.cornerEdges,
        positionLabel: customization.logoPosition?.label || 'center',
        logoScale: customization.logoScale ?? 1,
        logoPreviewUrl: customization.logoPreviewUrl,
      },
      geometry: {
        widthMm: width,
        heightMm: height,
        isDiary,
        isCurved,
        isBicolour,
        isHorizon,
        cornerSizeMm: parseCornerSizeMm(getCornerEdgesPricing(product).size) ?? undefined,
      },
    });
    return result; // { fullPreviewUrl, imageBounds, leftPercent, topPercent, widthPercent }
  };
  const lenis = useLenis();
  const handleAddToCart = async () => {
    // If they have customisation enabled but haven't uploaded a logo yet
    if (customizationActive && !customization.logoFile) {
      if (!isCustomizingStarted) {
        setIsCustomizingStarted(true);
        setActiveImageIndex(0);
        setTimeout(() => {
          const customizer = document.getElementById('upload-logo') || document.getElementById('customizer-section');
          if (customizer) {
            lenis?.stop();
            const y = customizer.getBoundingClientRect().top + window.scrollY - 120;
            window.scrollTo({ top: y, behavior: 'smooth' });
            setTimeout(() => {
              lenis?.start();
            }, 1000);
          }
        }, 150);
      } else {
        alert('Please upload a logo to continue with customisation, or disable customisation to proceed without it.');
      }
      return;
    }

    // If they aren't customising but want to start
    if (customizationActive && !isCustomizingStarted) {
      setIsCustomizingStarted(true);
      setActiveImageIndex(0);
      setTimeout(() => {
        const customizer = document.getElementById('upload-logo') || document.getElementById('customizer-section');
        if (customizer) {
          lenis?.stop();
          const y = customizer.getBoundingClientRect().top + window.scrollY - 120;
          window.scrollTo({ top: y, behavior: 'smooth' });
          setTimeout(() => {
            lenis?.start();
          }, 1000);
        }
      }, 150);
      return;
    }

    if (
      customization.enabled &&
      quantity < CUSTOMIZATION_MIN_QTY &&
      !isGifts &&
      isCustomizingStarted
    ) {
      alert(
        `Minimum order quantity for customisable products with logos is ${CUSTOMIZATION_MIN_QTY}. Please increase your quantity or remove the customisation.`
      );
      return;
    }

    setIsAdding(true);
    try {
      const attributes: { name: string; value: string }[] = [];
      let leftPercent = 50;
      let topPercent = 50;
      let widthPercent = 20;
      let fullPreviewUrl: string | undefined = undefined;
      let finalBounds: { top: number, bottom: number, left: number, right: number } | null = null;

      if (customizationActive) {
        attributes.push({ name: 'Custom Logo', value: '' });

        if (customization.blockingType) {
          attributes.push({ name: 'Blocking', value: customization.blockingType.replace(' blocked', '') });
        }
        if (customization.blockingType === 'Foil blocked' && customization.foilColor) {
          attributes.push({ name: 'Foil Colour', value: customization.foilColor });
        }
        if (customization.logoFile) {
          attributes.push({ name: 'Logo', value: customization.logoFile.name });
        }
        if (customization.cornerEdges !== 'None') {
          attributes.push({ name: 'Corner Edges', value: customization.cornerEdges });
        }


        fullPreviewUrl = customization.fullPreviewUrl;
        finalBounds = customization.imageBounds;

        if (!fullPreviewUrl) {
          const result = await generateProof();
          if (result) {
            fullPreviewUrl = result.fullPreviewUrl;
            finalBounds = result.imageBounds;
            if (result.leftPercent !== undefined) leftPercent = result.leftPercent;
            if (result.topPercent !== undefined) topPercent = result.topPercent;
            if (result.widthPercent !== undefined) widthPercent = result.widthPercent;
          }
        } else {
          if (customization.leftPercent !== undefined) leftPercent = customization.leftPercent;
          if (customization.topPercent !== undefined) topPercent = customization.topPercent;
          if (customization.widthPercent !== undefined) widthPercent = customization.widthPercent;
        }
      } // closing the if(customization.enabled) block!

      const cartItemCustomization = customizationActive
        ? {
          enabled: true as const,
          choice: customization.blockingType || '',
          foilColor: customization.blockingType === 'Foil blocked' ? customization.foilColor : undefined,
          cornerEdges: customization.cornerEdges || 'None',
          cornerEdgesPrice: hasCornerEdges ? cornerEdgesPricing.pricePerPair * CORNER_PAIRS_PER_PRODUCT : 0,
          position: (customization.logoPosition?.label || 'center').split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '),
          positionLabel: customization.logoPosition?.label || 'center',
          logoScale: customization.logoScale ?? 1,
          fileName: customization.logoFile?.name,
          logoFile: customization.logoFile,
          logoPreviewUrl: customization.logoPreviewUrl,
          fullPreviewUrl: fullPreviewUrl,
          leftPercent,
          topPercent,
          widthPercent,
          imageBounds: finalBounds || undefined,
        }
        : undefined;

      if (amendKey) {
        await updateItem(amendKey, {
          quantity,
          price: priceDetails.unitPrice,
          sku: product.sku,
          customization: cartItemCustomization,
          attributes,
          proofStatus: 'ready' as const
        });

        sessionStorage.removeItem(`abbeygate-amend-${amendKey}`);
        window.dispatchEvent(new CustomEvent('cart-updated'));
        window.location.href = '/cart';
      } else {
        const activeColour = colorVariants.find(c => c.slug === product.slug);
        await addItem({
          productId: String(product.id),
          sku: product.sku,
          slug: product.slug,
          name: product.name,
          image: product.images[0]?.thumbnail || product.images[0]?.src || '',
          price: priceDetails.unitPrice,
          quantity,
          attributes,
          categorySlugs: product.categories.map((c) => c.slug),
          weight: product.weight,
          customization: cartItemCustomization,
          colour: activeColour
            ? { name: activeColour.name, slug: product.slug, hex: activeColour.hex }
            : undefined,
          colourOptions: colorVariants.length > 1 ? colorVariants : undefined,
          basePrice,
          priceTiers: tiers,
          isGifts,
          proofGeometry: (() => {
            const { width, height } = getProductPhysicalDimensionsMm(product);
            return {
              widthMm: width,
              heightMm: height,
              isDiary: product.categories?.some(c =>
                c.name.toLowerCase().includes('diar') || c.slug.toLowerCase().includes('diar')
              ) ?? false,
              isBicolour: isBicolourProduct(product),
              isHorizon: isHorizonProduct(product),
            };
          })(),
          proofStatus: 'ready',
        });
        
        import('@/lib/analytics').then(({ trackAddToCart }) => {
          trackAddToCart(product, quantity, priceDetails.unitPrice);
        });
      }
    } finally {
      try {
        localStorage.removeItem(`customization_draft_${product.slug}`);
      } catch (e) {
        // ignore
      }
      setIsAdding(false);
    }
  };

  const handleSummaryAction = () => {
    if (!isCustomizingStarted || !customizationActive || isGifts || customizerStep === 4) {
      handleAddToCart();
      return;
    }
    const btn = document.getElementById(`customizer-btn-step-${customizerStep}`);
    if (btn) btn.click();
  };

  const getSummaryButtonText = () => {
    if (isAdding) return 'Processing...';
    if (amendKey && (!isCustomizingStarted || !customizationActive || customizerStep === 4)) return 'Update Basket \u2192';
    if (!isCustomizingStarted && customizationActive && !isGifts) return 'Start customising \u2192';
    if (!isCustomizingStarted || !customizationActive || isGifts) return 'Add to Basket \u2192';

    if (customizerStep === 1) return 'Proceed to Position \u2192';
    if (customizerStep === 2) return cornerEdgesPricing.size ? 'Proceed to Extras \u2192' : 'Proceed to Review \u2192';
    if (customizerStep === 3) return 'Proceed to Review \u2192';
    if (customizerStep === 4) return amendKey ? 'Update Basket \u2192' : 'Add to Basket \u2192';

    return 'Proceed \u2192';
  };

  const isSummaryButtonDisabled = () => {
    if (isAdding) return true;
    if (isCustomizingStarted && customizationActive && customizerStep === 1 && !customization.logoPreviewUrl) return true;
    return false;
  };

  const formatHyphenBullets = (html: string) => {
    if (!html) return html;
    
    let normalized = html.replace(/>\s*-\s+/g, '> - ');
    if (normalized.trim().startsWith('- ')) {
      normalized = ' - ' + normalized.trim().substring(2);
    }
    
    const parts = normalized.split(/(?:<br\s*\/?>\s*-\s*|\s+-\s+)/);
    
    if (parts.length <= 1) return html;

    let result = '';
    const intro = parts[0].trim();
    if (intro && intro !== '<p>' && intro !== '<div>') {
      result += intro;
      if (intro.startsWith('<p>') && !intro.includes('</p>')) {
        result += '</p>';
      }
    }

    result += '<ul class="list-disc pl-5 space-y-1 mt-3 mb-3">';
    for (let i = 1; i < parts.length; i++) {
      let item = parts[i].trim();
      if (i === parts.length - 1) {
        item = item.replace(/<\/p>$/, '').replace(/<\/div>$/, '');
      }
      if (item) {
        result += `<li>${item}</li>`;
      }
    }
    result += '</ul>';

    return result;
  };

  const renderAccordions = (includeDescription: boolean = false) => (
    <>
      {includeDescription && (
        <details className="group border border-gray-200 rounded-lg bg-white overflow-hidden mt-4 description-accordion-element">
          <summary className="flex justify-between items-center font-bold cursor-pointer list-none p-4 text-[14px] text-brand-body">
            <span>Description</span>
            <span className="transition group-open:rotate-45 text-xl leading-none">+</span>
          </summary>
          <div className="p-4 border-t border-gray-200 text-[14px] text-gray-600">
            {(() => {
              const customDesc = customTabs.find(t => t.title.trim().toLowerCase() === 'description');
              const descHtml = customDesc ? customDesc.content : product.description;
              return (
                <>
                  {descHtml ? (
                    <div
                      className="leading-relaxed prose prose-sm max-w-none text-gray-600 prose-headings:text-gray-900 prose-a:text-brand-primary-dark hover:prose-a:text-gray-600"
                      dangerouslySetInnerHTML={{ __html: descHtml }}
                    />
                  ) : (
                    <p className="italic">No description available.</p>
                  )}
                  
                  {product.attributes.length > 0 && (
                    <div className="mt-4">
                      <ul className="list-disc pl-5 space-y-1">
                        {product.attributes.map(attr => (
                          <li key={attr.id}><span className="font-semibold">{attr.name}:</span> {attr.terms.map(t => t.name).join(', ')}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        </details>
      )}

      {pageLayoutSection && (
        <Link
          href={`/internal-page-layouts#${pageLayoutSection.id}`}
          className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-brand-primary bg-brand-tint p-4 text-[14px] font-bold text-brand-primary transition-colors hover:bg-brand-soft"
        >
          <span>
            View {pageLayoutSection.label} page layouts
            <span className="mt-0.5 block text-[12px] font-normal text-brand-body">See what comes as standard and the optional extras</span>
          </span>
          <span aria-hidden="true">→</span>
        </Link>
      )}

      {/* Specifications Accordion (Sourced from Special Features) */}
      {(() => {
        const specialFeaturesTab = customTabs.find(t => {
          const title = t.title.trim().toLowerCase();
          return title === 'special features' || title === 'special feature';
        });
        if (!specialFeaturesTab) return null;
        
        return (
          <details className="group border border-gray-200 rounded-lg bg-white overflow-hidden mt-4">
            <summary className="flex justify-between items-center font-bold cursor-pointer list-none p-4 text-[14px] text-brand-body">
              <span>Specifications</span>
              <span className="transition group-open:rotate-45 text-xl leading-none">+</span>
            </summary>
            <div className="p-4 border-t border-gray-200 text-[14px] text-gray-600">
              <div
                className="leading-relaxed prose prose-sm max-w-none text-gray-600 prose-headings:text-gray-900 prose-a:text-brand-primary-dark hover:prose-a:text-gray-600"
                dangerouslySetInnerHTML={{ __html: formatHyphenBullets(specialFeaturesTab.content) }}
              />
            </div>
          </details>
        );
      })()}

      {/* Delivery Accordion */}
      {(() => {
        const deliveryTab = customTabs.find(t =>
          t.title.trim().toLowerCase() === 'shipping' ||
          t.title.trim().toLowerCase() === 'delivery'
        );

        if (!deliveryTab) return null;

        // Remove speech/quotation marks from the start and end of the text/HTML
        let formattedDeliveryContent = deliveryTab.content
          .replace(/(^|<[^>]+>)\s*["“”']/g, '$1')
          .replace(/["“”']\s*(<\/[^>]+>|$)/g, '$1');

        // Ensure 'Customised products' is on a new line
        formattedDeliveryContent = formattedDeliveryContent.replace(
          /([.?!])\s*(<strong[^>]*>|<b>)?\s*(Customised products)/gi, 
          '$1<br/><br/>$2$3'
        );

        return (
          <details className="group border border-gray-200 rounded-lg bg-white overflow-hidden mt-4">
            <summary className="flex justify-between items-center font-bold cursor-pointer list-none p-4 text-[14px] text-brand-body">
              <span>Delivery</span>
              <span className="transition group-open:rotate-45 text-xl leading-none">+</span>
            </summary>
            <div className="p-4 border-t border-gray-200 text-[14px] text-gray-600">
              <div
                className="leading-relaxed prose prose-sm max-w-none text-gray-600 prose-headings:text-gray-900 prose-a:text-brand-primary-dark hover:prose-a:text-gray-600"
                dangerouslySetInnerHTML={{ __html: formattedDeliveryContent }}
              />
            </div>
          </details>
        );
      })()}

      {/* Other Custom Tabs Accordions */}
      {customTabs.filter(t => {
        const title = t.title.trim().toLowerCase();
        return title !== 'description' && title !== 'shipping' && title !== 'delivery' && title !== 'special features' && title !== 'special feature';
      }).map((tab, idx) => (
        <details key={idx} className="group border border-gray-200 rounded-lg bg-white overflow-hidden mt-4">
          <summary className="flex justify-between items-center font-bold cursor-pointer list-none p-4 text-[14px] text-brand-body">
            <span>{tab.title}</span>
            <span className="transition group-open:rotate-45 text-xl leading-none">+</span>
          </summary>
          <div className="p-4 border-t border-gray-200 text-[14px] text-gray-600">
            <div
              className="leading-relaxed prose prose-sm max-w-none text-gray-600 prose-headings:text-gray-900 prose-a:text-brand-primary-dark hover:prose-a:text-gray-600"
              dangerouslySetInnerHTML={{ 
                __html: tab.title.trim().toLowerCase() === 'quality information' ? formatHyphenBullets(tab.content) : tab.content 
              }}
            />
          </div>
        </details>
      ))}
    </>
  );

  return (
    <div className="flex flex-col gap-12 lg:gap-16">
      {/* Zoom scale removed per user request */}
      <div
        id="customizer-grid"
        className="grid grid-cols-1 lg:grid-cols-[1.3fr_0.7fr] xl:grid-cols-[1.5fr_0.8fr] gap-10 lg:gap-16 lg:items-start transition-all duration-500 text-brand-body"
      >
        {/* Left: gallery and customizer */}
        <div id="product-gallery-container" className={`relative z-10 self-start flex flex-col gap-4 w-full scroll-mt-[120px] ${!isCustomizingStarted ? 'lg:sticky lg:top-[120px]' : ''}`}>

          {/* STEPPER AND HEADING */}
          {!isGifts && isCustomizingStarted && customizationActive && (
            <div className="mb-6 animate-in fade-in duration-500 w-full">
              <button
                type="button"
                onClick={() => {
                  setCustomizerStep(1);
                  setIsCustomizingStarted(false);
                }}
                className="mb-5 inline-flex items-center gap-2 text-[13px] font-bold text-brand-primary hover:text-brand-primary-dark"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                Back to product details
              </button>
              {/* Stepper Navigation */}
              <div className="flex items-center justify-between w-full max-w-2xl mx-auto mb-10">
                {(cornerEdgesPricing.size
                  ? [
                      { num: 1, stepKey: 1 as const, label: 'Branding' },
                      { num: 2, stepKey: 2 as const, label: 'Position' },
                      { num: 3, stepKey: 3 as const, label: 'Extras' },
                      { num: 4, stepKey: 4 as const, label: 'Review' },
                    ]
                  : [
                      { num: 1, stepKey: 1 as const, label: 'Branding' },
                      { num: 2, stepKey: 2 as const, label: 'Position' },
                      { num: 3, stepKey: 4 as const, label: 'Review' },
                    ]
                ).map((s, index, allSteps) => {
                  const isCompleted = customizerStep > s.stepKey || (customizerStep === 4 && s.stepKey < 4);
                  const isCurrent = customizerStep === s.stepKey;
                  const isFuture = !isCompleted && !isCurrent;

                  return (
                    <div key={s.num} className="flex items-center flex-1 last:flex-none">
                      <div
                        className="flex items-center gap-2 lg:gap-3 cursor-pointer"
                        onClick={() => {
                          if (isCompleted || isCurrent) {
                            setCustomizerStep(s.stepKey);
                            setActiveImageIndex(0);
                          }
                        }}
                      >
                        {isCompleted ? (
                          <div className="w-6 h-6 rounded-full bg-brand-primary flex items-center justify-center text-white shrink-0">
                            <Check size={14} strokeWidth={3} />
                          </div>
                        ) : isCurrent ? (
                          <div className="w-6 h-6 rounded-full border border-brand-primary flex items-center justify-center text-brand-body text-[12px] font-bold shrink-0">
                            {s.num}
                          </div>
                        ) : (
                          <div className="w-6 h-6 rounded-full border border-gray-300 flex items-center justify-center text-gray-400 text-[12px] font-bold shrink-0">
                            {s.num}
                          </div>
                        )}
                        <span className={`text-[12px] lg:text-[13px] font-josefin font-semibold hidden sm:inline-block ${isFuture ? 'text-gray-400' : 'text-brand-body'}`}>
                          {s.label}
                        </span>
                      </div>

                      {/* Connecting Line */}
                      {index < allSteps.length - 1 && (
                        <div className="flex-1 mx-2 lg:mx-4">
                          <div className={`border-t ${isCompleted ? 'border-brand-primary border-solid' : 'border-gray-300 border-dashed'} w-full`}></div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {isOutlet && (
                <p className="mb-6 rounded-lg border border-[#f0c4c4] bg-[#fbeaea] px-4 py-3 text-[13px] text-[#7a1c22]">
                  <strong>Outlet · 50% off the product price.</strong> Branding, set-up and extras are charged at our standard prices.
                </p>
              )}

              {/* Step Header */}
              <div className="mb-4">
                <h1 className="text-[22px] lg:text-2xl font-bold font-josefin text-brand-body mb-1">
                  {customizerStep === 1 ? 'Choose your branding' :
                    customizerStep === 2 ? 'Position your logo' :
                      customizerStep === 3 ? 'Add finishing touches' :
                        'Review your customisation'}
                </h1>
                <p className="text-[13px] lg:text-[14px] text-gray-500 font-work">
                  {customizerStep === 1 ? "Upload your logo, then select how you'd like it applied to the cover." :
                    customizerStep === 2 ? "Select the placement and size of your logo on the product." :
                      customizerStep === 3 ? "Select any optional extras like metal corner edges." :
                        "Check the digital proof before adding to your basket."}
                </p>
              </div>
            </div>
          )}

          <div className="flex flex-col md:flex-row items-start gap-4 lg:gap-6 w-full">
            {product.images.length > 1 && (
              <div className="flex md:flex-col gap-4 overflow-x-auto md:overflow-y-auto md:max-h-[600px] pb-2 md:pb-0 scrollbar-hide shrink-0 order-2 md:order-1">
                {product.images.map((img, index) => {
                  const thumb = img.thumbnail || img.src;
                  return (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setActiveImageIndex(index)}
                      aria-label={`View ${product.name} image ${index + 1}`}
                      className={`relative h-20 w-20 lg:h-24 lg:w-24 shrink-0 overflow-hidden rounded-lg border-2 transition-all ${index === activeImageIndex ? 'border-brand-primary' : 'border-gray-200 hover:border-gray-300'
                        }`}
                      style={{ backgroundColor: 'white' }}
                    >
                      <ImageWithFallback
                        src={thumb}
                        alt={img.alt || product.name}
                        fill
                        sizes="96px"
                        className={`object-contain p-2 ${index === 0 ? 'mix-blend-multiply' : ''}`}
                      />
                    </button>
                  );
                })}
              </div>
            )}

            <div
              className="relative w-full max-w-[650px] mx-auto flex-1 overflow-hidden rounded-xl flex items-center justify-center p-4 group order-1 md:order-2 cursor-zoom-in"
              style={{ aspectRatio: imageAspectRatio }}
              onClick={() => setIsPreviewOpen(true)}
            >
              {/* Image Navigation Arrows */}
              {product.images && product.images.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setActiveImageIndex((prev) => (prev > 0 ? prev - 1 : product.images.length - 1));
                    }}
                    className="absolute left-4 top-1/2 -translate-y-1/2 z-[30] w-10 h-10 flex items-center justify-center rounded-full bg-white shadow-sm text-gray-700 hover:text-brand-primary-dark hover:bg-gray-50 transition-colors border border-gray-200"
                    title="Previous Image"
                    aria-label="Previous image"
                  >
                    <ChevronLeft className="w-5 h-5 ml-[-1px]" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setActiveImageIndex((prev) => (prev < product.images.length - 1 ? prev + 1 : 0));
                    }}
                    className="absolute right-4 top-1/2 -translate-y-1/2 z-[30] w-10 h-10 flex items-center justify-center rounded-full bg-white shadow-sm text-gray-700 hover:text-brand-primary-dark hover:bg-gray-50 transition-colors border border-gray-200"
                    title="Next Image"
                    aria-label="Next image"
                  >
                    <ChevronRight className="w-5 h-5 mr-[-1px]" />
                  </button>
                </>
              )}

              {product.images && product.images.length > 0 ? (
                <div
                  className="absolute inset-0 overflow-hidden"
                  ref={previewContainerRef}
                >
                  {/* Main image stays static; zoom is only available in the enlarged preview (click to open). */}
                  <div className="absolute inset-0">
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={product.slug}
                        initial={{ opacity: 0.5 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0.5 }}
                        transition={{ duration: 0.2 }}
                        className="relative w-full h-full bg-[var(--brand-cream)]"
                        ref={imageElementRef}
                      >
                        {product.images.map((img, idx) => {
                          const isActive = img.src === activeSrc;
                          return (
                            <ImageWithFallback
                              key={img.id || idx}
                              src={img.src}
                              alt={img.alt || product.name}
                              fill
                              priority={idx === 0}
                              quality={95}
                              sizes="(max-width: 768px) 100vw, 50vw"
                              className={`transition-all duration-500 object-contain ${idx === 0 ? 'mix-blend-multiply' : ''} ${isActive ? 'opacity-100 z-10' : 'opacity-0 z-0'}`}
                            />
                          );
                        })}
                        {isCustomizingStarted && customizationActive && (
                          <div className={`absolute inset-0 transition-opacity z-20 ${amendKey ? 'duration-0' : 'duration-500'} ${activeImageIndex === 0 && !isCalculatingBounds ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}>
                            <ProductCustomizationOverlay
                              product={product}
                              customization={customization}
                              onPositionChange={handlePositionChange}
                              imageBounds={imageBounds}
                              imageAspect={imageAspectRatio}
                            />
                          </div>
                        )}
                      </motion.div>
                    </AnimatePresence>
                  </div>
                </div>
              ) : (
                <div className="absolute inset-0 flex items-center justify-center text-gray-400">
                  No image
                </div>
              )}
            </div>
          </div>

          {/* Customizer underneath the gallery on the left */}
          {!isGifts && isCustomizingStarted && customizationActive && (
            <div ref={customizerSectionRef} id="customizer-section">
              <ProductCustomizer
                product={product}
                tiers={tiers}
                basePrice={basePrice}
                quantity={quantity}
                customization={customization}
                onQuantityChange={setQuantity}
                onCustomizationChange={handleCustomizationChange}
                onPriceChange={handlePriceChange}
                activeColorHex={activeColorHex}
                activeColorName={activeColorName}
                activeImageUrl={product.images[0]?.src || product.images[0]?.thumbnail || ''}
                onGenerateProof={generateProof}
                onAddToCart={handleAddToCart}
                isAdding={isAdding}
                amendKey={amendKey}
                step={customizerStep}
                onStepChange={(newStep) => {
                  setCustomizerStep(newStep);
                  setActiveImageIndex(0);
                }}
              />
            </div>
          )}
        </div>


        {/* Image Preview Modal */}
        {isPreviewOpen && (
          <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[var(--brand-cream)]">
            <button
              onClick={() => setIsPreviewOpen(false)}
              aria-label="Close image preview"
              className="absolute top-6 right-6 w-10 h-10 flex items-center justify-center rounded-full bg-white shadow-sm border border-gray-200 hover:bg-gray-50 transition-colors z-[110]"
            >
              <X className="w-5 h-5 text-gray-700" />
            </button>

            {product.images.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Previous image"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveImageIndex((prev) => (prev > 0 ? prev - 1 : product.images.length - 1));
                  }}
                  className="absolute left-6 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-full bg-white shadow-sm border border-gray-200 hover:bg-gray-50 transition-colors z-[110]"
                >
                  <ChevronLeft className="w-5 h-5 ml-[-1px] text-gray-700" />
                </button>
                <button
                  type="button"
                  aria-label="Next image"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveImageIndex((prev) => (prev < product.images.length - 1 ? prev + 1 : 0));
                  }}
                  className="absolute right-6 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-full bg-white shadow-sm border border-gray-200 hover:bg-gray-50 transition-colors z-[110]"
                >
                  <ChevronRight className="w-5 h-5 mr-[-1px] text-gray-700" />
                </button>
              </>
            )}

            <div className="relative w-full max-w-[80vw] flex items-center justify-center mb-8">
              <div
                className="relative overflow-hidden"
                onMouseMove={(e) => {
                  if (typeof window !== 'undefined' && window.matchMedia && !window.matchMedia('(hover: hover)').matches) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const x = ((e.clientX - rect.left) / rect.width) * 100;
                  const y = ((e.clientY - rect.top) / rect.height) * 100;
                  setZoomOrigin(`${x}% ${y}%`);
                  if (!isZooming) setIsZooming(true);
                }}
                onMouseLeave={() => {
                  setIsZooming(false);
                  setZoomOrigin('center center');
                }}
                style={{
                  aspectRatio: imageAspectRatio,
                  width: `min(100%, calc(70vh * ${imageAspectRatio}))`,
                  cursor: 'zoom-in'
                }}
              >
                <div
                  className="absolute inset-0 transition-transform duration-300 ease-out bg-[var(--brand-cream)]"
                  style={{
                    transformOrigin: zoomOrigin,
                    transform: isZooming ? 'scale(2.2)' : 'scale(1)'
                  }}
                >
                  <ImageWithFallback
                    src={product.images[activeImageIndex]?.src || activeSrc}
                    alt={product.images[activeImageIndex]?.alt || product.name}
                    fill
                    quality={95}
                    sizes="80vw"
                    className={`object-contain ${activeImageIndex === 0 ? 'mix-blend-multiply' : ''}`}
                  />
                  {activeImageIndex === 0 && isCustomizingStarted && customizationActive && !isCalculatingBounds && (
                    <ProductCustomizationOverlay
                      product={product}
                      customization={customization}
                      onPositionChange={handlePositionChange}
                      imageBounds={imageBounds}
                              imageAspect={imageAspectRatio}
                    />
                  )}
                </div>
              </div>
            </div>

            <div className="text-center flex flex-col gap-2 z-[110]">
              <div className="text-[16px] font-bold text-brand-primary font-josefin">
                {getBaseName(product.name)}
              </div>
              <div className="text-[11px] font-bold text-gray-500 uppercase tracking-[0.15em]">
                {activeColorName ? `${activeColorName} - ` : ''}
                {activeImageIndex === 0 ? 'FRONT COVER' : activeImageIndex === 1 ? 'INSIDE VIEW' : 'ADDITIONAL VIEW'}
              </div>
            </div>
          </div>
        )}

        {isCustomizingStarted && customizationActive && (
          <aside className="relative z-20 flex h-fit flex-col gap-4">

            {/* Quantity */}
            <div className="flex flex-col gap-1 mb-2">
              <div className="flex justify-between items-center w-full">
                <span className="text-[14px] font-bold text-brand-body">Quantity</span>
                <div className="flex h-9 items-center overflow-hidden rounded-md border border-gray-200 bg-white shadow-sm">
                  <button type="button" aria-label="Decrease quantity" className="px-3 text-gray-600 hover:bg-gray-50" onClick={() => setQuantity(Math.max(CUSTOMIZATION_MIN_QTY, quantity - 1))}>−</button>
                  <input
                    type="number"
                    aria-label="Quantity"
                    min={CUSTOMIZATION_MIN_QTY}
                    value={quantity}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      if (!Number.isNaN(val)) setQuantity(val);
                    }}
                    onBlur={(e) => {
                      const val = parseInt(e.target.value, 10);
                      if (Number.isNaN(val) || val < CUSTOMIZATION_MIN_QTY) setQuantity(CUSTOMIZATION_MIN_QTY);
                    }}
                    className="w-14 text-center text-[13px] font-bold text-brand-body focus:outline-none hide-spin-buttons bg-transparent"
                    style={{ MozAppearance: 'textfield' }}
                  />
                  <button type="button" aria-label="Increase quantity" className="px-3 text-gray-600 hover:bg-gray-50" onClick={() => setQuantity(quantity + 1)}>+</button>
                </div>
              </div>
              <div className="text-right text-[12px] font-bold text-gray-500">
                {formatDisplayedPrice(priceDetails.unitPrice)}{' '}
                {priceDetails.standardUnitPrice !== undefined && <><WasPrice>{formatDisplayedPrice(priceDetails.standardUnitPrice)}</WasPrice>{' '}</>}
                per unit ({displayedVatLabel})
              </div>
            </div>

            {/* Order Summary Box */}
            <div className="rounded-lg border border-gray-200 bg-white overflow-hidden shadow-sm">
              <div className="p-4 space-y-3 text-[13px] text-gray-600">
                <div className="flex justify-between gap-4 font-bold text-brand-body"><dt>Products total{isOutlet && <span className="block text-[12px] font-semibold text-brand-outlet">Outlet · 50% off product price</span>}</dt><dd className={isOutlet ? 'text-brand-outlet' : undefined}>{formatGBP(productsTotal)}{isOutlet && <> <WasPrice>{formatGBP(productsTotal + outletSaving)}</WasPrice></>}</dd></div>
                <div className="flex justify-between gap-4 font-bold text-gray-500"><dt>Branding set-up (one-off)</dt><dd>{formatGBP(setupFee)}</dd></div>
                <div className="flex justify-between gap-4 font-bold text-gray-500">
                  <dt>{customization.blockingType === 'Foil blocked' ? 'Foil blocking' : customization.blockingType}</dt>
                  <dd>{formatGBP(brandingApplicationTotal)}</dd>
                </div>
                <div className="flex justify-between gap-4 font-bold text-gray-500">
                  <dt>
                    {hasCornerEdges
                      ? `Extras (${customization.cornerEdges.toLowerCase()} corners)`
                      : 'Extras'}
                  </dt>
                  <dd>{hasCornerEdges ? formatGBP(cornerEdgesTotal) : 'None selected'}</dd>
                </div>
              </div>
              <div className="px-4 py-3 border-t border-gray-200 flex justify-between gap-4 font-bold text-brand-body text-[14px]">
                <dt>Subtotal (ex VAT)</dt><dd>{formatGBP(customizationSubtotal)}</dd>
              </div>
              <div className="px-4 py-3 bg-brand-tint flex justify-between gap-4 font-bold text-brand-body text-[14px]">
                <dt>Including VAT (20%)</dt><dd>{formatGBP(customizationSubtotal * (1 + VAT_RATE))}</dd>
              </div>
              {isOutlet && (
                <div className="px-4 py-3 flex justify-between gap-4 text-[13px] font-bold text-brand-outlet">
                  <dt>Outlet saving on this order (ex VAT)</dt><dd>{formatGBP(outletSaving)}</dd>
                </div>
              )}
            </div>

            {/* Next Tier Savings */}
            {tiers.length > 0 && (() => {
              const activeTierIndex = tiers.findIndex(tier => quantity >= tier.min && (tier.max === null || quantity <= tier.max));
              const nextTier = activeTierIndex >= 0 ? tiers[activeTierIndex + 1] : null;
              if (!nextTier) return null;
              const nextUnitPrice = finalUnitPrice(nextTier.price, nextTier);
              const savings = (priceDetails.unitPrice - nextUnitPrice) * nextTier.min;

              if (savings <= 0) return null;

              return (
                <div className="rounded-lg border border-brand-soft bg-brand-tint px-4 py-4 shadow-sm">
                  <p className="text-[14px] font-bold text-brand-accent mb-1">You could save {formatGBP(savings)}</p>
                  <p className="text-[12px] text-gray-500 font-bold mb-4">by ordering {nextTier.min} units ({formatGBP(nextUnitPrice)} per unit, ex VAT)</p>
                  <button type="button" onClick={() => setQuantity(nextTier.min)} className="w-full rounded-md border border-brand-accent bg-white px-2 py-2 text-[12px] font-bold text-brand-accent transition-colors">
                    Increase to {nextTier.min} units →
                  </button>
                </div>
              );
            })()}

            {/* Proceed Button */}
            <button type="button" onClick={handleSummaryAction} disabled={isSummaryButtonDisabled()} className="flex h-12 w-full items-center justify-center rounded-lg bg-brand-primary text-[15px] font-bold text-white transition-colors hover:bg-brand-primary-dark disabled:opacity-50 shadow-sm">
              {getSummaryButtonText()}
            </button>

            {/* Free digital proof */}
            <div className="rounded-lg border border-gray-200 bg-white px-4 py-4 shadow-sm">
              <p className="text-[14px] font-bold text-brand-body mb-1">Free digital proof</p>
              <p className="text-[12px] text-gray-500 font-medium">Final artwork proof provided via email before production for your approval.</p>
            </div>

            {/* Price Breaks Table */}
            {tiers.length > 0 && (() => {
              const cornerPrice = hasCornerEdges ? cornerEdgesPricing.pricePerPair * CORNER_PAIRS_PER_PRODUCT : 0;
              let brandingColHeader = `Price per unit for ${customization.blockingType}`;
              if (customization.blockingType === 'UV Print') {
                brandingColHeader = 'Price including UV print';
              } else if (customization.blockingType === 'Blind debossed' || customization.blockingType === 'Embossed') {
                brandingColHeader = 'Price per unit for debossed';
              } else if (customization.blockingType === 'Foil blocked') {
                brandingColHeader = 'Price per unit for foil';
              }
              
              return (
                <div className="mt-4">
                  <div className="font-bold text-[13px] tracking-wider text-brand-body uppercase mb-3">
                    PRICE BREAKS (PER UNIT)
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[12px] min-w-[300px]">
                      <thead className="text-brand-grey border-b border-[var(--brand-border)]">
                        <tr>
                          <th className="py-2 font-medium">Quantity</th>
                          <th className="py-2 text-center font-medium">
                            {isOutlet ? `Outlet price, ${brandingColHeader.replace(/^Price /, '')}` : brandingColHeader} ({displayedVatLabel})
                          </th>
                          {isOutlet && <th className="py-2 text-center font-medium">Was</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {tiers.map(tier => {
                          const active = quantity >= tier.min && (tier.max === null || quantity <= tier.max);
                          
                          const customisedPrice = getBrandedTierPrice(tier) + cornerPrice;
                          const wasPrice = standardUnitPrice(customisedPrice, tier);

                          return (
                            <tr key={tier.min} onClick={() => setQuantity(tier.min)} className={`cursor-pointer border-b transition-colors ${active ? 'border-brand-primary bg-brand-primary text-white font-bold' : 'border-[var(--brand-border)] text-brand-body hover:bg-brand-tint'}`}>
                              <td className="py-3 px-2">{tier.min}{tier.max ? ` - ${tier.max}` : '+'}</td>
                              <td className={`py-3 px-2 text-center ${active ? 'text-white' : ''}`}>
                                {formatDisplayedPrice(finalUnitPrice(customisedPrice, tier))}
                              </td>
                              {wasPrice !== undefined && (
                                <td className="py-3 px-2 text-center">
                                  <WasPrice className={active ? 'text-white/80!' : ''}>{formatDisplayedPrice(wasPrice)}</WasPrice>
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {isOutlet && (
                    <p className="mt-2 text-[12px] text-gray-500">
                      Prices include customisation at the standard price. 50% off applies to the product price only.
                    </p>
                  )}
                </div>
              );
            })()}


            {/* Accordions in Customisation Aside */}
            <div className="mt-2">
              {renderAccordions(true)}
            </div>
          </aside>
        )}

        {/* Right: normal product details */}
        <div className={`relative z-20 flex flex-col gap-4 ${isCustomizingStarted && customizationActive ? 'hidden' : ''}`}>

          {/* Collection Name */}
          <div className="text-[13px] font-bold tracking-widest uppercase">
            {(() => {
              const collectionNames = ['richmond', 'dorchester', 'harrogate', 'lewes', 'chelsea', 'windsor', 'conscious'];
              let matchedName: string | null = null;
              
              const collectionCategory = product.categories?.find(c => {
                const match = collectionNames.find(name => c.name.toLowerCase().includes(name) || c.slug.toLowerCase().includes(name));
                if (match) {
                  matchedName = match;
                  return true;
                }
                return false;
              });

              let label = 'COLLECTION';
              let href = '/collection';

              if (collectionCategory) {
                label = `${collectionCategory.name.toUpperCase().replace(' COLLECTION', '')} COLLECTION`;
                href = `/collection/${matchedName}`;
              } else {
                const collections = product.categories?.filter(c => !isOutletCategory(c));
                const fallback = collections?.find(c =>
                  !['diaries', 'notebooks', 'gifts', 'accessories'].some(name => c.name.toLowerCase().includes(name))
                );
                if (fallback) {
                  label = `${fallback.name.toUpperCase().replace(' COLLECTION', '')} COLLECTION`;
                } else if (collections?.[0]?.name) {
                  label = `${collections[0].name.toUpperCase().replace(' COLLECTION', '')} COLLECTION`;
                }
              }

              return (
                <Link href={href} className="text-brand-primary hover:text-brand-primary-dark transition-colors">
                  {label}
                </Link>
              );
            })()}
          </div>

          {/* Title */}
          <h1
            className="text-2xl lg:text-[32px] font-bold leading-tight"
            style={{ color: 'var(--brand-body)' }}
          >
            {product.name}
          </h1>

          {/* Description */}
          {product.short_description && (() => {
            const plainText = stripHtml(product.short_description);
            const shouldTruncate = plainText.length > 250;
            const truncated = shouldTruncate ? plainText.substring(0, 250).trim() + '...' : plainText;

            return (
              <div className="flex flex-col gap-2">
                <p className="text-[15px] text-brand-body leading-relaxed">{truncated}</p>
                <button 
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    const accordions = document.querySelectorAll('.description-accordion-element');
                    accordions.forEach((el) => {
                      if (el instanceof HTMLDetailsElement) {
                        el.open = true;
                        // Only scroll to the visible one
                        if (el.offsetParent !== null) {
                          const y = el.getBoundingClientRect().top + window.scrollY - 200;
                          window.scrollTo({ top: y, behavior: 'smooth' });
                        }
                      }
                    });
                  }}
                  className="text-[14px] font-bold text-brand-primary underline text-left hover:text-brand-primary-dark transition-colors w-fit"
                >
                  See more product information
                </button>
              </div>
            );
          })()}

          {/* PRICE BLOCK */}
          <div className="flex flex-col gap-1">
            {isOutlet && <OutletBadge className="mb-1" />}
            <div className="flex flex-wrap items-center gap-3">
              <div className={`text-[20px] font-bold ${isOutlet ? 'text-brand-outlet' : 'text-brand-body'}`}>
                {formatDisplayedPrice(priceDetails.unitPrice)}{' '}
                {priceDetails.standardUnitPrice !== undefined && <><WasPrice className="text-[16px]">{formatDisplayedPrice(priceDetails.standardUnitPrice)}</WasPrice>{' '}</>}
                <span className="text-[14px] font-normal text-gray-500">({displayedVatLabel})</span>
              </div>
            </div>

            {(() => {
              if (!selectedTier) return null;
              return (
                <div className="text-[13px] font-semibold text-brand-body" aria-live="polite">
                  Price break selected: {selectedTier.max ? `${selectedTier.min}–${selectedTier.max}` : `${selectedTier.min}+`}
                </div>
              );
            })()}

            {priceDetails.statusText ? (
              <p
                className="text-[14px] font-semibold"
                style={{ color: priceDetails.statusColor }}
              >
                {priceDetails.statusText}
              </p>
            ) : isGifts ? null : (
              <div className="text-[13px] text-gray-500">
                {customizationActive
                  ? 'Including logo branding'
                  : 'Excluding logo branding'}
              </div>
            )}
          </div>

          {isOutlet && priceDetails.standardUnitPrice !== undefined && (
            <OutletPriceBreakdown
              unitPrice={priceDetails.unitPrice}
              standardUnitPrice={priceDetails.standardUnitPrice}
              customisationPrice={
                customizationActive && selectedTier.noCustomisationPrice !== undefined
                  ? roundToPence(selectedTier.price - selectedTier.noCustomisationPrice)
                  : 0
              }
            />
          )}

          <div className="text-[13px] text-gray-500">
            SKU: {product.sku}
          </div>


          {/* Available Colours Section */}
          {colorVariants.length > 0 && (
            <div>
              <span className="text-[14px] font-bold text-brand-body block mb-3">Colour: {getNameColour(product.name) || product.name || 'Selected'}</span>
              <div className="flex flex-wrap items-center gap-2">
                {colorVariants.map((color) => {
                  const isActive = product.slug === color.slug;
                  return (
                    <button
                      key={color.slug}
                      title={color.name}
                      aria-label={`Select ${color.name} colour`}
                      onClick={() => {
                        if (color.fullProduct && product.slug !== color.slug) {
                          router.replace(`/product/${color.slug}`, { scroll: false });
                        }
                      }}
                      className={`w-8 h-8 rounded-full shadow-sm transition-transform hover:scale-110 ${isActive ? 'ring-2 ring-offset-2 ring-brand-body scale-110' : 'border border-gray-300'
                        }`}
                      style={{ background: getColorBackground(color.hex) }}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {/* Quantity & Actions (Unwrapped) */}
          <div className="flex flex-col gap-4">
            <div className="flex justify-between items-start">
              <label htmlFor="product-quantity-input" className="text-[14px] font-bold text-brand-body mt-2">Quantity</label>
              <div className="flex flex-col items-end gap-2">
                <div className="flex items-center border border-gray-300 bg-white rounded-md overflow-hidden h-[36px]">
                  <button type="button" aria-label="Decrease quantity" className="px-3 hover:bg-gray-100 text-gray-600 transition" onClick={() => setQuantity(Math.max(1, quantity - 1))}>-</button>
                  <input
                    id="product-quantity-input"
                    aria-label="Quantity"
                    type="number"
                    min={1}
                    value={quantity}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      if (!Number.isNaN(val) && val >= 1) setQuantity(val);
                    }}
                    className="w-[50px] text-center font-bold text-brand-body focus:outline-none"
                  />
                  <button type="button" aria-label="Increase quantity" className="px-3 hover:bg-gray-100 text-gray-600 transition" onClick={() => setQuantity(quantity + 1)}>+</button>
                </div>
                <div className="text-[14px] font-bold text-brand-body mt-1">
                  {formatDisplayedPrice(priceDetails.unitPrice)} <span className="font-normal text-gray-500">per unit ({displayedVatLabel})</span>
                </div>
              </div>
            </div>

            {!isGifts && !customizationAllowed && (
              <p className="text-[13px] text-gray-500">
                Logo customisation is available on orders of {CUSTOMIZATION_MIN_QTY}+ units.
              </p>
            )}

            {!isGifts && customizationAllowed && (
              <label
                className={`flex items-start gap-3 p-4 rounded-lg border cursor-pointer transition-colors bg-white ${!customization.enabled ? 'border-gray-300' : 'border-gray-200'}`}
              >
                <div className="pt-0.5">
                  <input
                    type="checkbox"
                    checked={!customization.enabled}
                    onChange={(e) => {
                      const enabled = !e.target.checked;
                      handleCustomizationChange({ ...customization, enabled });
                      if (!enabled) {
                        setIsCustomizingStarted(false);
                      }
                    }}
                    className="w-4 h-4 rounded border-gray-300 text-brand-primary-dark focus:ring-black"
                  />
                </div>
                <div className="flex-1">
                  <span className="block font-bold text-[14px] text-brand-primary">
                    No customisation required
                  </span>
                  <span className="block text-[13px] text-gray-500 mt-1">
                    I don&apos;t need to add a logo or personalisation. Prices below will update to exclude branding.
                  </span>
                </div>
              </label>
            )}

            {/* Savings Callout */}
            {tiers.length > 0 && (() => {
              const currentTierIndex = tiers.findIndex(t => quantity >= t.min && (t.max === null || quantity <= t.max));
              const nextTier = currentTierIndex >= 0 && currentTierIndex < tiers.length - 1 ? tiers[currentTierIndex + 1] : null;

              if (nextTier) {
                const nextUnitPrice = finalUnitPrice(isGifts || !customization.enabled ? (nextTier.noCustomisationPrice ?? nextTier.price) : nextTier.price, nextTier);
                const potentialSavings = (priceDetails.unitPrice - nextUnitPrice) * nextTier.min;
                if (potentialSavings > 0) {
                  return (
                    <div className="bg-[#e9f2f2] rounded-lg px-5 py-5 border border-[#c2dede]">
                      <div className="font-bold text-[#355a5a] text-[15px] mb-1">You could save {formatGBP(potentialSavings)}</div>
                      <div className="text-[13px] text-gray-500 font-medium mb-4">by ordering {nextTier.min} units ({formatGBP(nextUnitPrice)} per unit, ex VAT)</div>
                      <button
                        type="button"
                        onClick={() => setQuantity(nextTier.min)}
                        className="w-full py-2.5 bg-white rounded-md border border-[#355a5a] text-[#355a5a] text-[13px] font-bold hover:bg-[#e9f2f2] transition"
                      >
                        Increase to {nextTier.min} units &rarr;
                      </button>
                    </div>
                  );
                }
              }
              return null;
            })()}

            {isGifts && (
              <p className="text-[14px] text-brand-body leading-relaxed bg-brand-tint border border-brand-border rounded-lg px-4 py-3">
                Looking to customise this product? Please{' '}
                <Link
                  href="/quote"
                  className="font-bold text-brand-primary underline underline-offset-2 hover:text-brand-primary-dark transition-colors"
                >
                  contact our team
                </Link>{' '}
                to discuss your branding and customisation requirements.
              </p>
            )}

            <button
              type="button"
              onClick={handleSummaryAction}
              disabled={isSummaryButtonDisabled()}
              className="w-full h-[54px] text-[16px] font-bold rounded-lg text-white transition-all disabled:opacity-50 flex items-center justify-center bg-brand-primary hover:bg-brand-primary-dark shadow-sm"
            >
              {getSummaryButtonText()}
            </button>
          </div>

          {/* VOLUME PRICING TABLE */}
          {tiers.length > 0 && (() => {
            const isNoCustomization = isGifts || !customization.enabled;

            return (
              <div className="mt-1 border border-gray-200 rounded-lg bg-transparent overflow-hidden">
                <div className="flex justify-between items-center font-bold px-4 py-3 text-[13px] tracking-widest text-brand-body uppercase bg-transparent border-b border-gray-200">
                  <span>PRICE BREAKS (PER UNIT)</span>
                </div>
                <div>
                  <table className="w-full text-left text-[13px]">
                    <thead className="bg-transparent text-brand-grey border-b border-[var(--brand-border)]">
                      <tr>
                        <th className="py-2.5 px-4 font-medium w-1/3">Quantity</th>
                        <th className="py-2.5 px-4 font-medium w-2/3 text-center">{isOutlet ? 'Outlet price' : 'Price per unit'} ({displayedVatLabel})</th>
                        {isOutlet && <th className="py-2.5 px-4 font-medium text-center">Was</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {tiers.map((tier) => {
                        const isActive = quantity >= tier.min && (tier.max === null || quantity <= tier.max);
                        const tierPrice = isNoCustomization ? (tier.noCustomisationPrice ?? tier.price) : tier.price;
                        const wasPrice = standardUnitPrice(tierPrice, tier);
                        return (
                          <tr
                            key={tier.min}
                            onClick={() => setQuantity(tier.min)}
                            className={`border-b cursor-pointer transition-colors ${isActive ? 'border-brand-primary bg-brand-primary text-white font-bold' : 'border-[var(--brand-border)] hover:bg-brand-tint text-brand-body'
                              }`}
                          >
                            <td className="py-2.5 px-4">
                              {tier.max ? `${tier.min} - ${tier.max}` : `${tier.min}+`}
                            </td>
                            <td className="py-2.5 px-4 text-center">
                              {formatDisplayedPrice(finalUnitPrice(tierPrice, tier))}
                            </td>
                            {wasPrice !== undefined && (
                              <td className="py-2.5 px-4 text-center">
                                <WasPrice className={isActive ? 'text-white/80!' : ''}>{formatDisplayedPrice(wasPrice)}</WasPrice>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {isOutlet && (
                  <p className="px-4 py-3 text-[12px] text-gray-500">
                    {isNoCustomization
                      ? 'Prices exclude branding. 50% off the standard product price.'
                      : 'Prices include logo customisation at the standard price. 50% off applies to the product price only.'}
                  </p>
                )}
              </div>
            );
          })()}


          {/* Accordions in Normal View */}
          <div>
            {renderAccordions(true)}
          </div>

        </div>
      </div>



      {/* Render Related Products conditionally */}
      {!isCustomizingStarted && relatedProducts && (
        <div className="mt-4 md:mt-8 w-[100vw] relative left-1/2 right-1/2 -ml-[50vw] -mr-[50vw]">
          <RelatedProductsClient 
            categoryId={(() => {
              const collectionNames = ['richmond', 'dorchester', 'harrogate', 'lewes', 'chelsea', 'windsor', 'conscious'];
              const collectionCategory = product.categories?.find((c: { name: string; slug: string }) => 
                collectionNames.some(name => c.name.toLowerCase().includes(name) || c.slug.toLowerCase().includes(name))
              );
              return collectionCategory ? collectionCategory.id : product.categories?.[0]?.id;
            })()}
            currentProductId={product.id}
            currentProductName={product.name}
            currentColor={getNameColour(product.name).toLowerCase()}
            initialProductsNode={relatedProducts}
          />
        </div>
      )}
    </div>
  );
};
