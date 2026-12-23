'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Container } from '@/components/ui/Container';
import { Breadcrumb } from '@/components/content/Breadcrumb';
import { useCart, type CartItem } from '@/features/cart/context/CartContext';
import { Minus, Plus, X, Loader2 } from 'lucide-react';
import { ImagePreviewModal } from '@/components/ui/ImagePreviewModal';
import { ColourPickerRow } from '@/features/cart/components/ColourPickerRow';
import { retryProof } from '@/features/cart/utils/add-colour-variant';
import { validateCustomisationMinimums } from '@/features/cart/utils/colour-group';
import { downloadCartItemProof, canDownloadProof } from '@/features/cart/utils/download-proof';
import { checkAuthStatus } from '@/features/auth/services/login';
import { TrustIndicators } from '@/components/home/TrustIndicators';
import { SaveBasketModal } from '@/features/account/components/SaveBasketModal';
import { useRouter } from 'next/navigation';

import { useVat } from '@/context/VatContext';
import { VAT_RATE } from '@/features/products/utils/pricing';
import { OUTLET_OFFER } from '@/features/products/utils/outlet';
import { WasPrice } from '@/features/products/components/Outlet';

const formatPrice = (value: number) =>
  new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(value);

export default function CartPage() {
  const router = useRouter();
  const { showPricesIncludingVat } = useVat();
  const { items: rawItems, pricedItems: items, isLoading, removeItem, updateQuantity, subtotal, shippingCost, vatCost, total, shippingLabel, updateItem, clearCart } = useCart();
  const [isSyncing, setIsSyncing] = useState(false);
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<any | null>(null);
  const [previewImage, setPreviewImage] = useState<{ url: string; title: string } | null>(null);
  const [isLoggedIn, setIsLoggedIn] = useState<boolean | null>(null);
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);

  useEffect(() => {
    checkAuthStatus().then(setIsLoggedIn);
  }, []);

  const amendLine = (item: CartItem) => {
    if (!item.customization?.enabled) return;
    sessionStorage.setItem(`abbeygate-amend-${item.key}`, JSON.stringify({
      ...item.customization,
      quantity: item.quantity,
      logoFile: undefined, // Don't try to stringify the File
      fullPreviewUrl: undefined, // Don't stringify large base64 images
      logoPreviewUrl: undefined,
    }));
    router.push(`/product/${item.slug || item.productId}?amend=${item.key}`);
  };

  const shortfalls = validateCustomisationMinimums(rawItems);
  const hasShortfalls = shortfalls.length > 0;


  const handleCheckout = async () => {
    if (hasShortfalls) {
      alert("Please resolve the minimum quantity requirements before checking out.");
      return;
    }
    router.push('/checkout');
  };


  return (
    <div className="py-10">
      <Container>
        <Breadcrumb paths={[{ label: 'Home', href: '/' }, { label: 'Cart' }]} />
        <h1 className="text-3xl font-extrabold mt-6 mb-8">Your Cart</h1>

        {items.length === 0 ? (
          <div className="text-center py-20">
            <p className="text-gray-500 text-lg mb-6">Your cart is empty.</p>
            <Link href="/notebooks" className="inline-block bg-brand-primary text-white px-8 py-3 rounded-md font-medium hover:bg-brand-primary-dark transition-colors">
              Continue Shopping
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[2.4fr_1fr] gap-8 lg:gap-10">
            <div className="flex flex-col space-y-0">
              {/* Header for Desktop */}
              <div className="hidden lg:grid grid-cols-[1.5fr_1.5fr_0.8fr_0.8fr_0.8fr] gap-4 pb-3 border-b border-[var(--brand-border)] text-[11px] font-bold tracking-widest text-gray-500 uppercase">
                <div>Item</div>
                <div>Customisation summary</div>
                <div>Unit price</div>
                <div>Quantity</div>
                <div className="text-right pr-2">Total</div>
              </div>

              {/* Rows */}
              <div className="flex flex-col w-full">
                {items.map((item) => {
                  const groupSize = rawItems.filter(i => (i.colourGroupId ?? i.key) === (item.colourGroupId ?? item.key)).length;
                  const isGrouped = groupSize > 1;
                  const shortfallData = shortfalls.find(s => s.groupId === (item.colourGroupId ?? item.key));
                  // Outlet lines show the same unit price as the product page; the set-up fee is listed separately.
                  const unitPrice = item.standardUnitPrice !== undefined ? item.unitPrice : item.lineTotal / item.quantity;
                  
                  return (
                  <div key={item.key} className={`py-6 border-b border-[var(--brand-border)] flex flex-col lg:grid lg:grid-cols-[1.5fr_1.5fr_0.8fr_0.8fr_0.8fr] gap-6 lg:gap-4 lg:items-start ${isGrouped ? 'border-l-4 border-l-gray-200 pl-4 lg:pl-0 lg:border-l-0' : ''}`}>
                    
                    {/* 1. Item */}
                    <div className="flex gap-4">
                      <div className="w-[84px] h-[116px] relative shrink-0 overflow-hidden">
                        <Image src={item.customization?.fullPreviewUrl || item.image || '/images/logo/abbeygate-business-logo.png'} alt={item.name} fill sizes="84px" className="object-cover mix-blend-multiply" />
                      </div>
                      <div className="flex-1 flex flex-col">
                        <Link href={`/product/${item.slug || item.productId}`} className="font-josefin font-bold text-[18px] text-brand-primary-dark leading-tight hover:underline">
                          {item.name}
                        </Link>
                        <div className="text-[12px] text-gray-500 mt-1.5 space-y-0.5">
                          {item.attributes?.filter(attr => !['Custom Logo', 'Blocking', 'Foil Colour', 'Logo Scale', 'Logo', 'Corner Edges'].includes(attr.name)).map((attr) => (
                            <p key={attr.name}>{attr.value}</p>
                          ))}
                          <p className="pt-1 uppercase">SKU: {item.sku || item.productId}</p>
                        </div>

                        <div className="flex flex-col gap-1 mt-4 text-[12px] font-semibold text-brand-primary-dark tracking-wide">
                          {item.customization?.enabled && (
                            <button type="button" onClick={() => amendLine(item)} className="text-left hover:underline w-fit">
                              Amend customisation
                            </button>
                          )}
                          {canDownloadProof(item) && (
                            <button type="button" onClick={() => downloadCartItemProof(item)} className="text-left hover:underline w-fit">
                              Download proof
                            </button>
                          )}
                          {(item.colourOptions?.length ?? 0) > 1 && (
                            <button type="button" onClick={() => setPickerFor(pickerFor === item.key ? null : item.key)} className="text-left hover:underline w-fit">
                              + Order in another colour
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                    
                    {/* 2. Customisation */}
                    <div className="text-[13px] text-brand-body leading-relaxed">
                      {item.customization?.enabled ? (
                        <>
                          <div className="grid grid-cols-[90px_1fr] gap-x-2 gap-y-1 items-start">
                            <span className="font-bold text-gray-900">Branding</span>
                            <span>{item.customization.choice === 'Embossed' ? 'Blind debossed' : item.customization.choice.replace(' blocked', ' blocking')}</span>
                            
                            {item.customization.foilColor && (
                              <>
                                <span className="font-bold text-gray-900">Foil colour</span>
                                <span>{item.customization.foilColor}</span>
                              </>
                            )}
                            
                            <span className="font-bold text-gray-900">Position</span>
                            <span>{item.customization.position}</span>
                            
                            {item.customization.cornerEdges && item.customization.cornerEdges !== 'None' && (
                              <>
                                <span className="font-bold text-gray-900">Corner edges</span>
                                <span>{item.customization.cornerEdges}</span>
                              </>
                            )}
                            
                            {item.customization.fileName && (
                              <>
                                <span className="font-bold text-gray-900">Logo</span>
                                <span className="break-all pr-4">
                                  {item.customization.fileName}
                                  {(item.customization?.logoFile || item.customization?.logoPreviewUrl) && (
                                    <>
                                      {' — '}
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const url = item.customization?.logoFile
                                            ? URL.createObjectURL(item.customization.logoFile as Blob)
                                            : item.customization?.logoPreviewUrl || '';
                                          if (url) {
                                            setPreviewImage({ url, title: `Uploaded Logo: ${item.customization?.fileName || ''}` });
                                          }
                                        }}
                                        className="text-brand-primary-dark underline hover:text-gray-600 font-semibold inline-block cursor-pointer"
                                      >
                                        View file
                                      </button>
                                    </>
                                  )}
                                </span>
                              </>
                            )}
                            
                            {(item.proofStatus || 'ready') === 'pending' ? (
                              <>
                                <span className="font-bold text-gray-900">Preview</span>
                                <span className="flex items-center gap-1.5"><Loader2 className="w-3 h-3 animate-spin" /> Generating...</span>
                              </>
                            ) : item.proofStatus === 'failed' ? (
                              <>
                                <span className="font-bold text-red-600">Preview</span>
                                <span className="text-red-600">Failed <button type="button" className="underline ml-1" onClick={() => retryProof(item, updateItem)}>Retry</button></span>
                              </>
                            ) : (item.customization.fullPreviewUrl || item.customization.logoPreviewUrl) ? (
                              <>
                                <span className="font-bold text-gray-900">Preview</span>
                                <button type="button" onClick={() => setPreviewItem(item)} className="text-brand-primary-dark underline hover:text-gray-600 w-fit text-left">View preview</button>
                              </>
                            ) : null}
                          </div>
                          <p className="mt-5 text-[11px] text-gray-500 max-w-[200px]">
                            Includes branding set-up ({formatPrice(showPricesIncludingVat ? item.setupFee * (1 + VAT_RATE) : item.setupFee)}){(item.customization as any)?.cornerEdgesPrice ? ` and extras (${formatPrice(((item.customization as any).cornerEdgesPrice * item.quantity) * (showPricesIncludingVat ? 1 + VAT_RATE : 1))})` : ''}
                          </p>
                        </>
                      ) : (
                        <span className="text-gray-400 italic">No customisation</span>
                      )}
                    </div>
                    
                    {/* Price, Quantity, Total Wrapper for Mobile */}
                    <div className="flex flex-col gap-4 lg:contents pt-2 lg:pt-0 border-t border-dashed border-[var(--brand-border)] lg:border-none mt-2 lg:mt-0">
                      {/* 3. Unit Price */}
                      <div className="flex justify-between lg:block">
                        <span className="lg:hidden font-bold text-[13px]">Unit Price</span>
                        <div>
                          <div className={`font-bold text-[14px] ${item.standardUnitPrice !== undefined ? 'text-brand-outlet' : 'text-gray-900'}`}>{showPricesIncludingVat ? formatPrice(unitPrice * (1 + VAT_RATE)) : formatPrice(unitPrice)}</div>
                          {item.standardUnitPrice !== undefined && (
                            <div className="text-[12px]"><WasPrice>{formatPrice(item.standardUnitPrice * (showPricesIncludingVat ? 1 + VAT_RATE : 1))}</WasPrice></div>
                          )}
                          <div className="text-[11px] text-gray-500">{showPricesIncludingVat ? 'inc VAT' : 'ex VAT'}</div>
                          {item.standardUnitPrice !== undefined && (
                            <div className="text-[11px] font-semibold text-brand-outlet">Outlet: {OUTLET_OFFER}</div>
                          )}
                        </div>
                      </div>
                      
                      {/* 4. Quantity */}
                      <div className="flex justify-between lg:block">
                        <span className="lg:hidden font-bold text-[13px]">Quantity</span>
                        <div className="flex flex-col items-end lg:items-center w-fit">
                          <div className="flex items-center border border-[var(--brand-border)] rounded overflow-hidden">
                            <button type="button" onClick={() => updateQuantity(item.key, item.quantity - 1)} className="w-[26px] h-[26px] flex items-center justify-center bg-[var(--brand-cream)] hover:bg-gray-100 transition-colors border-r border-[var(--brand-border)] shrink-0">
                              <Minus className="w-3 h-3" strokeWidth={3} />
                            </button>
                            <input 
                              type="number" 
                              value={item.quantity}
                              onChange={(e) => {
                                const val = parseInt(e.target.value);
                                if (!isNaN(val)) updateQuantity(item.key, val);
                              }}
                              onBlur={(e) => {
                                const val = parseInt(e.target.value);
                                if (isNaN(val) || val < 1) updateQuantity(item.key, 1);
                              }}
                              className="w-12 text-center text-[13px] font-bold bg-transparent outline-none focus:ring-1 focus:ring-brand-primary p-0 h-[26px]"
                            />
                            <button type="button" onClick={() => updateQuantity(item.key, item.quantity + 1)} className="w-[26px] h-[26px] flex items-center justify-center bg-[var(--brand-cream)] hover:bg-gray-100 transition-colors border-l border-[var(--brand-border)] shrink-0">
                              <Plus className="w-3 h-3" strokeWidth={3} />
                            </button>
                          </div>
                          <button type="button" onClick={() => removeItem(item.key)} className="text-[12px] text-brand-primary-dark font-semibold hover:underline mt-2 w-full text-center">
                            Remove
                          </button>
                        </div>
                      </div>
                      
                      {/* 5. Total */}
                      <div className="flex justify-between lg:block lg:text-right pr-2">
                        <span className="lg:hidden font-bold text-[13px]">Total</span>
                        <div className="text-right">
                          <div className="font-bold text-[14px] text-gray-900">{showPricesIncludingVat ? formatPrice(item.lineTotal * (1 + VAT_RATE)) : formatPrice(item.lineTotal)}</div>
                          {item.customization?.enabled && (
                            <div className="text-[11px] text-gray-500 whitespace-nowrap">incl. branding &<br/>extras</div>
                          )}
                          {item.groupQuantity > item.quantity && (
                            <div className="text-[10px] text-gray-400 mt-2 max-w-[120px] ml-auto leading-tight">
                              Priced at your {item.groupQuantity}-unit total across {groupSize} colours
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {shortfallData && (
                      <div className="lg:col-span-5 mt-3 text-[13px] text-red-600 font-medium bg-red-50 px-3 py-2 rounded">
                        This group needs {shortfallData.shortfall} more units to meet the minimum for customisation.
                      </div>
                    )}
                    
                    {pickerFor === item.key && (
                      <div className="lg:col-span-5 mt-4">
                        <ColourPickerRow item={item} onPick={() => setPickerFor(null)} />
                      </div>
                    )}
                  </div>
                )})}
              </div>
              
              {/* Table Footer Actions */}
              {items.length > 0 && (
                <div className="flex justify-between items-center pt-8">
                  <button type="button" onClick={clearCart} className="px-5 py-2.5 rounded-md border border-[var(--brand-border)] bg-white text-brand-primary-dark font-semibold text-[14px] tracking-wide hover:bg-gray-50 transition-colors">
                    Clear basket
                  </button>
                  <button type="button" onClick={() => {
                    if (isLoggedIn === false) {
                      window.location.href = '/account?redirect=/cart';
                    } else if (isLoggedIn === true) {
                      setIsSaveModalOpen(true);
                    }
                  }} className="px-5 py-2.5 rounded-md border border-[var(--brand-border)] bg-white text-brand-primary-dark font-semibold text-[14px] tracking-wide hover:bg-gray-50 transition-colors">
                    Save basket
                  </button>
                </div>
              )}
              
              <SaveBasketModal 
                isOpen={isSaveModalOpen} 
                onClose={() => setIsSaveModalOpen(false)}
                items={items.map(i => ({
                  productId: parseInt(i.productId),
                  productName: i.name,
                  sku: i.sku || i.productId,
                  price: i.lineTotal / i.quantity,
                  qty: i.quantity,
                  image: i.image,
                  customization: i.customization,
                  attributes: i.attributes,
                  variationId: i.variationId,
                  slug: i.slug
                }))}
              />
              
              {/* Trust Indicators */}
              <div className="pt-6 mt-8 border-t border-[var(--brand-border)]">
                <TrustIndicators compact noBorders />
              </div>
            </div>

            <div className="border border-[var(--brand-border)] rounded-xl p-6 bg-white h-fit sticky top-[200px]">
              <h3 className="text-[15px] text-brand-primary-dark uppercase tracking-wide font-josefin font-semibold mb-4">
                Order Summary
              </h3>
              
              <div className="flex flex-col mb-5">
                {items.map((item) => (
                  <div key={item.key} className="flex justify-between items-start py-2.5 border-b border-[var(--brand-border)] text-[14px] text-gray-500">
                    <span className="flex-1 pr-4">
                      {item.name}
                      {item.customization?.enabled && (
                        <span className="block text-[11px] mt-0.5">(incl. branding & extras)</span>
                      )}
                    </span>
                    <span className="font-medium shrink-0">{formatPrice(item.lineTotal)}</span>
                  </div>
                ))}
                
                <div className="flex justify-between font-medium text-gray-900 pt-4 pb-2 text-[14px]">
                  <span>Subtotal (ex VAT)</span>
                  <span>{formatPrice(subtotal)}</span>
                </div>

                <div className="flex items-center justify-between py-2 text-[14px]">
                  <span className="text-gray-600">Delivery (ex VAT)</span>
                  <span className="font-medium text-gray-900">{formatPrice(shippingCost)}</span>
                </div>
                
                <div className="flex items-center justify-between pb-4 border-b border-[var(--brand-border)] text-[14px]">
                  <span className="text-gray-600">VAT</span>
                  <span className="font-medium text-gray-900">{formatPrice(vatCost)}</span>
                </div>
                
                <div className="flex justify-between font-bold text-brand-primary-dark px-3.5 py-3 rounded-md mt-4 text-[14px]">
                  <span>Total (inc VAT)</span>
                  <span>{formatPrice(total)}</span>
                </div>

                <div className="flex justify-between font-medium text-gray-900 px-3.5 py-3 rounded-md text-[14px]">
                  <span>Total (ex VAT)</span>
                  <span>{formatPrice(total - vatCost)}</span>
                </div>
              </div>

              <button
                onClick={handleCheckout}
                onMouseEnter={() => {
                  // Prefetch the WP checkout page the moment the user hovers —
                  // by the time the cart sync finishes, the page is already in the browser cache.
                  const link = document.createElement('link');
                  link.rel = 'prefetch';
                  link.href = 'https://dashboard.abbeygate-business.com/checkout/';
                  link.as = 'document';
                  if (!document.head.querySelector('link[href*="abbeygate-business.com/checkout"]')) {
                    document.head.appendChild(link);
                  }
                }}
                disabled={isSyncing || hasShortfalls}
                className="w-full flex items-center justify-center bg-brand-primary text-white py-3 rounded font-medium hover:bg-brand-primary-dark transition-colors disabled:bg-gray-400 text-[15px]"
              >
                {isSyncing ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin mr-2" />
                    Syncing Cart...
                  </>
                ) : hasShortfalls ? (
                  'Minimum requirement not met'
                ) : (
                  'Proceed to checkout'
                )}
              </button>
              
              <Link
                href="/notebooks"
                className="w-full flex items-center justify-center border border-gray-300 text-gray-700 bg-white py-3 rounded font-medium mt-3 hover:bg-gray-50 transition-colors text-[15px]"
              >
                Continue shopping
              </Link>
            </div>
          </div>
        )}
      </Container>
      <ImagePreviewModal 
        isOpen={!!previewItem || !!previewImage} 
        onClose={() => {
          setPreviewItem(null);
          setPreviewImage(null);
        }} 
        item={previewItem} 
        imageUrl={previewImage?.url}
        title={previewImage?.title || "Customization Preview"} 
      />
    </div>
  );
}
