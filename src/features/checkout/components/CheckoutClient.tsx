'use client';

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ChevronDown, CreditCard, Landmark, LockKeyhole, PackageCheck, User, ShoppingBag } from 'lucide-react';
import { useCart } from '@/features/cart/context/CartContext';
import type { CheckoutQuote } from '@/features/checkout/types/quote';
import type { CartItem, PricedItem } from '@/features/cart/context/CartContext';
import {
  loadStripe,
  Stripe,
  type StripeExpressCheckoutElementClickEvent,
  type StripeExpressCheckoutElementConfirmEvent,
} from '@stripe/stripe-js';
import { Elements, PaymentElement, ExpressCheckoutElement, useStripe, useElements } from '@stripe/react-stripe-js';
import { ImagePreviewModal } from '@/components/ui/ImagePreviewModal';
import { PolicyModal, type PolicyType } from './PolicyModal';
import { VAT_RATE } from '@/features/products/utils/pricing';
import { OUTLET_OFFER } from '@/features/products/utils/outlet';
import { sanitizeUserError } from '@/lib/error-sanitizer';

const formatPrice = (value: number) => new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(value);
const inputClass = 'h-12 w-full border border-[var(--brand-border)] bg-white px-4 text-sm outline-none transition focus:border-brand-primary focus:ring-1 focus:ring-brand-primary';

function CheckoutHeader() {
  const { itemCount, openCart } = useCart();
  return (
    <header className="border-b border-[var(--brand-border)] bg-white">
      <div className="mx-auto grid h-20 max-w-[1440px] grid-cols-3 items-center px-5 sm:px-8 lg:px-12">
        <div></div>
        <div className="flex justify-center">
          <Link href="/" aria-label="Abbeygate Business home">
            <Image src="/images/logo/abbeygate-business-logo.png" alt="Abbeygate Business" width={200} height={62} priority className="h-11 sm:h-12 w-auto object-contain" />
          </Link>
        </div>
        <div className="flex items-center justify-end gap-6 text-brand-primary-dark">
          <Link href="/account" aria-label="Account" className="hover:text-brand-primary flex items-center justify-center">
            <User className="w-[18px] h-[18px]" strokeWidth={2.2} />
          </Link>
          <button type="button" onClick={openCart} aria-label="Open shopping bag" className="relative flex items-center justify-center hover:text-brand-primary">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 448 512" className="w-[15px] h-[17px] fill-current">
              <path d="M352 160v-32C352 57.42 294.579 0 224 0 153.42 0 96 57.42 96 128v32H0v272c0 44.183 35.817 80 80 80h288c44.183 0 80-35.817 80-80V160h-96zm-192-32c0-35.29 28.71-64 64-64s64 28.71 64 64v32H160v-32zm160 120c-13.255 0-24-10.745-24-24s10.745-24 24-24 24 10.745 24 24-10.745 24-24 24zm-192 0c-13.255 0-24-10.745-24-24s10.745-24 24-24 24 10.745 24 24-10.745 24-24 24z" />
            </svg>
            {itemCount > 0 && <span className="absolute -right-2.5 -top-2.5 flex h-4 w-4 items-center justify-center rounded-full bg-brand-gold text-[10px] font-bold text-brand-primary-dark">{itemCount}</span>}
          </button>
        </div>
      </div>
    </header>
  );
}

function CheckoutFooter({ onPolicyClick }: { onPolicyClick: (policy: PolicyType) => void }) {
  return (
    <footer className="border-t border-[var(--brand-border)] bg-white">
      <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-4 px-5 py-7 text-center text-[13px] text-brand-grey sm:flex-row sm:px-8 sm:text-left lg:px-12">
        <p>Abbeygate Business © 2026</p>
        <div className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-brand-primary-dark">
          <button type="button" onClick={() => onPolicyClick('returns')} className="hover:underline">Refund &amp; Returns</button>
          <button type="button" onClick={() => onPolicyClick('privacy')} className="hover:underline">Privacy</button>
          <button type="button" onClick={() => onPolicyClick('terms')} className="hover:underline">Terms</button>
          <Link href="/contact" className="hover:underline" target="_blank">Contact</Link>
        </div>
      </div>
    </footer>
  );
}

function CheckoutFormContent({
  items,
  pricedItems,
  itemCount,
  displaySubtotal,
  displayShipping,
  displayShippingLabel,
  displayVat,
  displayTotal,
  displayDiscount,
  quoteData,
  isQuoteLoading,
  isApplyingCoupon,
  setIsApplyingCoupon,
  setQuoteNonce,
  quoteError,
  setQuoteError,
  ensureArtworkUploaded,
  couponInput,
  setCouponInput,
  setAppliedCoupon,
  initialDetails,
  setPreviewItem,
  setPreviewImage,
  isLoggedIn,
  setActivePolicy
}: any) {
  const stripe = useStripe();
  const elements = useElements();
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'bacs'>('card');
  const [postcode, setPostcode] = useState(initialDetails?.shipping?.postcode || '');
  const [city, setCity] = useState(initialDetails?.shipping?.city || '');
  const [postcodeStatus, setPostcodeStatus] = useState<'idle' | 'loading' | 'valid' | 'invalid'>('idle');
  const [deliveryEstimate, setDeliveryEstimate] = useState<string | null>(null);
  const [isExpressAvailable, setIsExpressAvailable] = useState<boolean>(false);
  const [isMobileSummaryOpen, setIsMobileSummaryOpen] = useState(false);
  const [billingSameAsDelivery, setBillingSameAsDelivery] = useState(true);
  const [isDiscountVisible, setIsDiscountVisible] = useState(false);

  useEffect(() => {
    if (items && items.length > 0) {
      import('@/lib/analytics').then(({ trackBeginCheckout }) => trackBeginCheckout(items, displayTotal));
    }
  }, []); // Only run once on mount

  const getCustomDelivery = (pc: string) => {
    const clean = pc.toUpperCase().replace(/\s+/g, '');
    const match = clean.match(/^([A-Z]{1,2})(\d{1,2})/);
    if (!match) return null;
    
    const prefix = match[1];
    const num = parseInt(match[2]);
    
    const rules = [
      { p: "BT", r: [[1,49],[51,57],[60,71],[74,82],[92,94]], days: "Next Day" },
      { p: "IM", r: [[1,9],[86,87]], exact: [99], days: "2–5 Days" },
      { p: "PO", r: [[30,41]], days: "Next Day" },
      { p: "HS", r: [[1,9]], days: "2–5 Days" },
      { p: "GY", r: [[1,10]], days: "Next Day" },
      { p: "JE", r: [[1,5]], days: "Next Day" }
    ];
    
    for (const rule of rules) {
      if (prefix === rule.p) {
        if (rule.exact && rule.exact.includes(num)) return rule.days;
        if (rule.r) {
          for (const range of rule.r) {
            if (num >= range[0] && num <= range[1]) return rule.days;
          }
        }
      }
    }
    return null;
  };

  const handlePostcodeBlur = async (e: React.FocusEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (!val.trim()) {
      setPostcodeStatus('idle');
      setDeliveryEstimate(null);
      return;
    }
    
    const cleanPostcode = val.replace(/\s+/g, '');
    
    // Check regex first
    if (!/^[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2}$/i.test(cleanPostcode)) {
      setPostcodeStatus('invalid');
      setDeliveryEstimate(null);
      return;
    }

    // It is regex-valid, so we immediately calculate the delivery estimate
    const customDays = getCustomDelivery(val);
    setDeliveryEstimate(customDays || 'Next Day');
    setPostcodeStatus('loading');
    
    try {
      const res = await fetch(`https://api.postcodes.io/postcodes/${cleanPostcode}`);
      const data = await res.json();
      
      if (data.status === 200) {
        setCity(data.result.admin_district || data.result.parliamentary_constituency || data.result.primary_care_trust || '');
      }
      // Regardless of API result, if it passed the regex, we consider it valid for checkout
      setPostcodeStatus('valid');
    } catch (err) {
      // If API fails, it's still a valid postcode by regex
      setPostcodeStatus('valid');
    }
  };

  useEffect(() => {
    if (initialDetails?.shipping?.postcode && postcodeStatus === 'idle') {
      const cleanPostcode = initialDetails.shipping.postcode.replace(/\s+/g, '');
      if (/^[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2}$/i.test(cleanPostcode)) {
        setPostcodeStatus('valid');
        const customDays = getCustomDelivery(initialDetails.shipping.postcode);
        setDeliveryEstimate(customDays || 'Next Day');
      }
    }
  }, [initialDetails?.shipping?.postcode, postcodeStatus]);

  const isFreeOrder = displayTotal <= 0;

  useEffect(() => {
    if (quoteData?.id) {
      setClientSecret(null);
      if (displayTotal <= 0) {
        return;
      }
      fetch('/api/checkout/payment-intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: quoteData.id })
      })
      .then(res => res.json())
      .then(data => {
        if (data.clientSecret) setClientSecret(data.clientSecret);
      })
      .catch(err => console.error('Failed to get payment intent', err));
    }
  }, [quoteData?.id, displayTotal <= 0]);

  // Apple Pay, Google Pay and PayPal skip the form, so their own window has to collect the delivery address.
  const handleExpressClick = (event: StripeExpressCheckoutElementClickEvent) => {
    const shipping = quoteData?.quote.shipping;
    const shippingIncVat = Math.round((shipping?.cost ?? 0) * (1 + VAT_RATE) * 100);
    event.resolve({
      shippingRates: [
        {
          id: 'quoted-delivery',
          displayName: shipping?.label || 'Delivery',
          amount: Math.min(shippingIncVat, Math.round(displayTotal * 100)),
        },
      ],
    });
  };

  const handleExpressConfirm = async (event: StripeExpressCheckoutElementConfirmEvent) => {
    if (isFreeOrder) {
      setIsProcessing(false);
      setPaymentError('This order is completely free (£0.00). No card or Google Pay payment is required. Please use the "Place Order" button below.');
      return;
    }
    if (!stripe || !elements) return;
    setIsProcessing(true);
    setPaymentError(null);

    // Never take a payment we could not contact the customer about or deliver.
    const email = event.billingDetails?.email;
    const delivery = event.shippingAddress;
    if (!email || !delivery?.address?.line1) {
      event.paymentFailed({ reason: 'fail' });
      setPaymentError('We need your email and delivery address to place this order. Please try again, or use the form below.');
      setIsProcessing(false);
      return;
    }

    let activeClientSecret = clientSecret;
    if (!activeClientSecret && quoteData?.id) {
      try {
        const res = await fetch('/api/checkout/payment-intent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId: quoteData.id })
        });
        const data = await res.json();
        if (data.clientSecret) {
          activeClientSecret = data.clientSecret;
          setClientSecret(data.clientSecret);
        }
      } catch (err) {
        console.error('Failed to retrieve client secret for express checkout', err);
      }
    }

    if (!activeClientSecret) {
      setPaymentError('Unable to initiate express checkout. Please try again or use card checkout below.');
      setIsProcessing(false);
      return;
    }

    const { error: submitError } = await elements.submit();
    if (submitError) {
      setPaymentError(sanitizeUserError(submitError, 'Payment validation failed. Please check your details.'));
      setIsProcessing(false);
      return;
    }

    try {
      await ensureArtworkUploaded(quoteData?.id);
      const { error } = await stripe.confirmPayment({
        elements,
        clientSecret: activeClientSecret,
        confirmParams: {
          return_url: `${window.location.origin}/checkout/success${quoteData?.id ? `?sessionId=${quoteData.id}` : ''}`,
          receipt_email: email,
          shipping: {
            name: delivery.name,
            address: {
              line1: delivery.address.line1,
              line2: delivery.address.line2 || undefined,
              city: delivery.address.city,
              state: delivery.address.state || undefined,
              postal_code: delivery.address.postal_code,
              country: delivery.address.country,
            },
          },
        }
      });

      if (error) {
        setPaymentError(sanitizeUserError(error, 'Payment failed. Please check your details and try again.'));
        setIsProcessing(false);
      }
    } catch (err) {
      setPaymentError('An unexpected error occurred.');
      setIsProcessing(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isFreeOrder && paymentMethod === 'card' && (!stripe || !elements || !clientSecret)) return;
    
    setIsProcessing(true);
    setPaymentError(null);

    const formData = new FormData(event.currentTarget);
    const billingName = billingSameAsDelivery ? `${formData.get('firstName')} ${formData.get('lastName')}` : `${formData.get('billing_firstName')} ${formData.get('billing_lastName')}`;
    const billingAddress = billingSameAsDelivery ? {
      line1: formData.get('address1') as string,
      line2: formData.get('address2') as string,
      city: formData.get('city') as string,
      postal_code: formData.get('postcode') as string,
      country: formData.get('country') as string,
    } : {
      line1: formData.get('billing_address1') as string,
      line2: formData.get('billing_address2') as string,
      city: formData.get('billing_city') as string,
      postal_code: formData.get('billing_postcode') as string,
      country: formData.get('billing_country') as string,
    };

    const vatNumber = formData.get('vat_number') as string;
    // Format it cleanly if they provided one
    const fullVatNumber = vatNumber ? vatNumber.toUpperCase().replace(/\s+/g, '').replace(/^GB-?/, 'GB') : undefined;

    if (isFreeOrder) {
      if (!quoteData?.id) {
        setPaymentError('Please wait a moment while your order calculation completes.');
        setIsProcessing(false);
        return;
      }

      const billingDetails = {
        name: billingName,
        email: formData.get('email') as string,
        address: billingAddress
      };
      
      const shippingDetails = {
        name: `${formData.get('firstName')} ${formData.get('lastName')}`,
        email: formData.get('email') as string,
        address: {
          line1: formData.get('address1') as string,
          line2: formData.get('address2') as string,
          city: formData.get('city') as string,
          postal_code: formData.get('postcode') as string,
          country: formData.get('country') as string,
        }
      };

      try {
        await ensureArtworkUploaded(quoteData.id);
        const res = await fetch('/api/checkout/free', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId: quoteData.id,
            billingDetails,
            shippingDetails,
            vatNumber: fullVatNumber
          })
        });

        if (!res.ok) {
          const errorData = await res.json().catch(() => ({}));
          setPaymentError(sanitizeUserError(errorData, 'Failed to place order. Please try again.'));
          setIsProcessing(false);
        } else {
          const data = await res.json();
          window.location.href = `/checkout/success?orderId=${data.orderId}&key=${data.orderKey}`;
        }
      } catch (err: any) {
        console.error('Free order submission error:', err);
        setPaymentError('An unexpected error occurred while placing the order.');
        setIsProcessing(false);
      }
      return;
    }

    if (!isFreeOrder && paymentMethod === 'card' && stripe && elements && clientSecret) {
      if (fullVatNumber && quoteData?.id) {
        try {
          await fetch('/api/checkout/vat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sessionId: quoteData.id, vatNumber: fullVatNumber })
          });
        } catch (e) {
          console.error("Failed to save VAT number", e);
        }
      }

      try {
        await ensureArtworkUploaded(quoteData?.id);
        const { error: submitError } = await elements.submit();
        if (submitError) {
          setPaymentError(sanitizeUserError(submitError, 'Payment validation failed. Please check your details.'));
          setIsProcessing(false);
          return;
        }

        const { error } = await stripe.confirmPayment({
          elements,
          clientSecret,
          confirmParams: {
            return_url: `${window.location.origin}/checkout/success${quoteData?.id ? `?sessionId=${quoteData.id}` : ''}`,
            receipt_email: formData.get('email') as string,
            payment_method_data: {
              billing_details: {
                name: billingName,
                email: formData.get('email') as string,
                address: billingAddress
              }
            },
            shipping: {
              name: `${formData.get('firstName')} ${formData.get('lastName')}`,
              address: {
                line1: formData.get('address1') as string,
                line2: formData.get('address2') as string,
                city: formData.get('city') as string,
                postal_code: formData.get('postcode') as string,
                country: formData.get('country') as string,
              }
            }
          }
        });

        if (error) {
          setPaymentError(sanitizeUserError(error, 'Payment failed. Please check your card details and try again.'));
          setIsProcessing(false);
        }
      } catch (err: any) {
        console.error("Payment confirmation error:", err);
        setPaymentError(sanitizeUserError(err, 'An unexpected error occurred during payment. Please try again.'));
        setIsProcessing(false);
      }
    } else if (paymentMethod === 'bacs' && quoteData?.id) {
      const billingDetails = {
        name: billingName,
        email: formData.get('email') as string,
        address: billingAddress
      };
      
      const shippingDetails = {
        name: `${formData.get('firstName')} ${formData.get('lastName')}`,
        email: formData.get('email') as string,
        address: {
          line1: formData.get('address1') as string,
          line2: formData.get('address2') as string,
          city: formData.get('city') as string,
          postal_code: formData.get('postcode') as string,
          country: formData.get('country') as string,
        }
      };

      try {
        await ensureArtworkUploaded(quoteData.id);
        const res = await fetch('/api/checkout/bacs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId: quoteData.id,
            billingDetails,
            shippingDetails,
            vatNumber: fullVatNumber
          })
        });

        if (!res.ok) {
          setPaymentError('Failed to process BACS order');
          setIsProcessing(false);
        } else {
          const data = await res.json();
          window.location.href = `/checkout/bacs-success?orderId=${data.orderId}&key=${data.orderKey}`;
        }
      } catch (err) {
        console.error('BACS submission error:', err);
        setPaymentError('Failed to upload artwork or process BACS order. Please try again.');
        setIsProcessing(false);
      }
    }
  };

  const isSubmitDisabled = isQuoteLoading || isProcessing || !quoteData?.id || (!isFreeOrder && paymentMethod === 'card' && !clientSecret);

  return (
    <div className="mx-auto grid max-w-[1440px] grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(380px,0.78fr)] flex-col-reverse lg:flex-row">
      <form className="order-2 lg:order-1 bg-white px-5 py-10 sm:px-8 lg:px-12 lg:py-14" onSubmit={handleSubmit}>
        <div className="mx-auto max-w-[640px] space-y-10">
          {!isFreeOrder && (
            <section className={isExpressAvailable ? "mb-6" : "h-0 overflow-hidden opacity-0"}>
              {isExpressAvailable && <h2 className="mb-4 text-center text-sm font-semibold text-brand-grey">Express checkout</h2>}
              <div className={`overflow-hidden rounded ${isExpressAvailable ? 'min-h-[44px]' : 'h-0'}`}>
                <ExpressCheckoutElement 
                  onClick={handleExpressClick}
                  onConfirm={handleExpressConfirm}
                  onAvailablePaymentMethodsChange={(event) => {
                    if (event.paymentMethods) {
                      console.log('[Stripe Express Checkout] Available methods:', event.paymentMethods);
                      const isApple = (event.paymentMethods.applePay as any) === true || Boolean(event.paymentMethods.applePay?.available);
                      const isGoogle = (event.paymentMethods.googlePay as any) === true || Boolean(event.paymentMethods.googlePay?.available);
                      const isPaypal = (event.paymentMethods.paypal as any) === true || Boolean(event.paymentMethods.paypal?.available);
                      setIsExpressAvailable(isApple || isGoogle || isPaypal);
                    } else {
                      setIsExpressAvailable(false);
                    }
                  }}
                  onLoadError={(err) => {
                    console.error('[Stripe Express Checkout] Load Error:', err);
                    setIsExpressAvailable(false);
                  }}
                  options={{
                    buttonHeight: 48,
                    emailRequired: true,
                    billingAddressRequired: true,
                    shippingAddressRequired: true,
                    allowedShippingCountries: ['GB'],
                    paymentMethods: {
                      applePay: 'always',
                      googlePay: 'always',
                      paypal: 'auto',
                      link: 'never',
                      amazonPay: 'never'
                    }
                  }}
                />
              </div>
              {isExpressAvailable && (
                <div className="relative mt-8 mb-4">
                  <div className="absolute inset-0 flex items-center" aria-hidden="true">
                    <div className="w-full border-t border-[var(--brand-border)]"></div>
                  </div>
                  <div className="relative flex justify-center text-sm">
                    <span className="bg-white px-4 text-brand-grey">or</span>
                  </div>
                </div>
              )}
            </section>
          )}

          <section>
            <div className="mb-5 flex items-baseline justify-between gap-4">
              <h2 className="text-xl">Contact</h2>
              {!isLoggedIn && (
                <Link href="/account" className="text-sm font-semibold text-brand-primary hover:underline">Sign in</Link>
              )}
            </div>
            <label className="block text-sm font-medium" htmlFor="email">Email address</label>
            <input id="email" name="email" type="email" autoComplete="email" required placeholder="you@company.com" defaultValue={initialDetails?.email} className={`mt-2 ${inputClass}`} />
          </section>

          <section>
            <h2 className="mb-5 text-xl">Delivery</h2>
            <label className="block text-sm font-medium" htmlFor="country">Country / region</label>
            <div className="relative mt-2">
              <select id="country" name="country" defaultValue="GB" className={`${inputClass} appearance-none pr-10`}>
                <option value="GB">United Kingdom</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-grey" />
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <input name="firstName" required autoComplete="given-name" placeholder="First name" defaultValue={initialDetails?.shipping?.firstName} className={inputClass} />
              <input name="lastName" required autoComplete="family-name" placeholder="Last name" defaultValue={initialDetails?.shipping?.lastName} className={inputClass} />
            </div>
            <input name="company" autoComplete="organization" placeholder="Company (optional)" defaultValue={initialDetails?.shipping?.company} className={`mt-4 ${inputClass}`} />
            <input name="address1" required autoComplete="address-line1" placeholder="Address" defaultValue={initialDetails?.shipping?.address1} className={`mt-4 ${inputClass}`} />
            <input name="address2" autoComplete="address-line2" placeholder="Apartment, suite, etc. (optional)" defaultValue={initialDetails?.shipping?.address2} className={`mt-4 ${inputClass}`} />
            <div className="mt-4 grid gap-4 sm:grid-cols-2 items-start">
              <input name="city" value={city} onChange={(e) => setCity(e.target.value)} required autoComplete="address-level2" placeholder="Town / City" className={inputClass} />
              <div>
                <div className="relative">
                  <input name="postcode" value={postcode} onChange={(e) => setPostcode(e.target.value)} onBlur={handlePostcodeBlur} required autoComplete="postal-code" placeholder="Postcode" className={inputClass} />
                  {postcodeStatus === 'loading' && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-brand-grey">Checking...</span>}
                </div>
                {postcodeStatus === 'invalid' && <p className="mt-1 text-xs text-red-500">Invalid postcode format.</p>}
              </div>
            </div>
            <input name="phone" required autoComplete="tel" placeholder="Phone number" defaultValue={initialDetails?.shipping?.phone} className={`mt-4 ${inputClass}`} />
          </section>

          <section>
            <h2 className="mb-2 text-xl">Delivery method</h2>
            <div className="flex items-start gap-3 border border-brand-soft bg-brand-tint/60 p-4 text-sm">
              <PackageCheck className="mt-0.5 h-5 w-5 shrink-0 text-brand-accent" />
              <p>
                <span className="font-semibold">{displayShippingLabel}</span><br />
                {deliveryEstimate ? (
                  <span className="text-brand-primary-dark font-medium">Estimated Delivery: {deliveryEstimate}</span>
                ) : (
                  <span className="text-brand-grey">Enter a valid postcode to see your estimated delivery time.</span>
                )}
              </p>
            </div>
          </section>

          <section>
            <h2 className="mb-2 text-xl">Billing address</h2>
            <div className="overflow-hidden border border-[var(--brand-border)]">
              <label className={`flex items-center gap-3 border-b border-[var(--brand-border)] px-4 py-4 text-sm cursor-pointer ${billingSameAsDelivery ? 'bg-brand-tint/60' : 'bg-white'}`}>
                <input checked={billingSameAsDelivery} onChange={() => setBillingSameAsDelivery(true)} type="radio" className="accent-brand-primary" /> Same as delivery address
              </label>
              <label className={`flex items-center gap-3 px-4 py-4 text-sm cursor-pointer ${!billingSameAsDelivery ? 'bg-brand-tint/60' : 'bg-white'}`}>
                <input checked={!billingSameAsDelivery} onChange={() => setBillingSameAsDelivery(false)} type="radio" className="accent-brand-primary" /> Use a different billing address
              </label>
              {!billingSameAsDelivery && (
                <div className="bg-brand-tint/30 p-4 border-t border-[var(--brand-border)]">
                  <label className="block text-sm font-medium" htmlFor="billing_country">Country / region</label>
                  <div className="relative mt-2">
                    <select id="billing_country" name="billing_country" defaultValue="GB" className={`${inputClass} appearance-none pr-10`}>
                      <option value="GB">United Kingdom</option>
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-grey" />
                  </div>
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <input name="billing_firstName" required={!billingSameAsDelivery} placeholder="First name" defaultValue={initialDetails?.billing?.firstName} className={inputClass} />
                    <input name="billing_lastName" required={!billingSameAsDelivery} placeholder="Last name" defaultValue={initialDetails?.billing?.lastName} className={inputClass} />
                  </div>
                  <input name="billing_company" placeholder="Company (optional)" defaultValue={initialDetails?.billing?.company} className={`mt-4 ${inputClass}`} />
                  <input name="billing_address1" required={!billingSameAsDelivery} placeholder="Address" defaultValue={initialDetails?.billing?.address1} className={`mt-4 ${inputClass}`} />
                  <input name="billing_address2" placeholder="Apartment, suite, etc. (optional)" defaultValue={initialDetails?.billing?.address2} className={`mt-4 ${inputClass}`} />
                  <div className="mt-4 grid gap-4 sm:grid-cols-2 items-start">
                    <input name="billing_city" required={!billingSameAsDelivery} placeholder="Town / City" defaultValue={initialDetails?.billing?.city} className={inputClass} />
                    <input name="billing_postcode" required={!billingSameAsDelivery} placeholder="Postcode" defaultValue={initialDetails?.billing?.postcode} className={inputClass} />
                  </div>
                  <input name="billing_phone" required={!billingSameAsDelivery} placeholder="Phone number" defaultValue={initialDetails?.billing?.phone} className={`mt-4 ${inputClass}`} />
                </div>
              )}
            </div>
          </section>

          <section>
            <h2 className="mb-2 text-xl">VAT Number <span className="text-sm font-normal text-brand-grey">(Optional)</span></h2>
            <div className="max-w-sm">
              <input 
                name="vat_number"
                placeholder="GB123456789" 
                className={inputClass} 
                maxLength={14}
                pattern="^(GB|gb)?[- ]?[0-9]{9,12}$"
                title="Please enter a valid UK VAT number (e.g. GB123456789)"
              />
            </div>
            <p className="mt-2 text-xs text-brand-grey">For UK business customers.</p>
          </section>

          <section>
            <h2 className="mb-2 text-xl">Payment</h2>
            {isFreeOrder ? (
              <div className="rounded border border-brand-primary/20 bg-brand-tint/60 p-4 text-sm text-brand-primary-dark font-medium">
                No payment required. A 100% discount has been applied to your order.
              </div>
            ) : (
              <>
                <p className="mb-4 text-sm text-brand-grey">All transactions will be secure and encrypted.</p>
                <div className="overflow-hidden border border-[var(--brand-border)]">
                  <label className={`flex items-center justify-between gap-4 border-b border-[var(--brand-border)] px-4 py-4 text-sm font-semibold cursor-pointer ${paymentMethod === 'card' ? 'bg-brand-tint/60' : 'bg-white'}`}>
                    <span className="flex items-center gap-3">
                      <input checked={paymentMethod === 'card'} onChange={() => setPaymentMethod('card')} name="payment" type="radio" value="card" className="accent-brand-primary" /> Credit or debit card
                    </span>
                    <CreditCard className="h-5 w-5 text-brand-primary" />
                  </label>
                  {paymentMethod === 'card' && (
                    <div className="bg-white px-4 py-4">
                      {stripe ? (
                        <PaymentElement options={{ layout: 'tabs' }} />
                      ) : (
                        <p className="text-sm text-brand-grey">Loading secure payment...</p>
                      )}
                      {paymentError && <p className="mt-4 text-sm text-red-600">{paymentError}</p>}
                    </div>
                  )}
                </div>
              </>
            )}
          </section>

          <section>
            <label className="flex items-start gap-3 text-sm leading-6">
              <input required type="checkbox" className="mt-1 h-4 w-4 accent-brand-primary" />
              <span>
                I agree to the <button type="button" onClick={() => setActivePolicy('terms')} className="underline">Terms &amp; Conditions</button>, <button type="button" onClick={() => setActivePolicy('privacy')} className="underline">Privacy Policy</button>, and <button type="button" onClick={() => setActivePolicy('returns')} className="underline">Refund &amp; Returns policy</button>.
              </span>
            </label>
            {paymentError && (
              <div className="mt-4 rounded border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                {paymentError}
              </div>
            )}
            <button type="submit" disabled={isSubmitDisabled} className="mt-6 w-full bg-brand-primary px-6 py-4 text-sm font-bold tracking-wide text-white hover:bg-brand-primary-dark disabled:opacity-75 disabled:cursor-not-allowed">
              {isProcessing ? 'Processing order...' : (isQuoteLoading ? 'Calculating total...' : (isFreeOrder ? 'Place Order' : `Pay ${formatPrice(displayTotal)}`))}
            </button>
            <p className="mt-3 text-center text-xs text-brand-grey">Order placement is encrypted and secure.</p>
          </section>
        </div>
      </form>
      
      <aside className="order-1 lg:order-2 border-t border-b lg:border-b-0 border-[var(--brand-border)] bg-brand-cream px-5 py-6 lg:py-14 sm:px-8 lg:sticky lg:top-0 lg:self-start lg:border-l lg:border-t-0 lg:px-10">
        <div className="mx-auto max-w-[500px]">
          {/* Mobile Accordion Header */}
          <div 
            className="flex items-center justify-between lg:hidden cursor-pointer" 
            onClick={() => setIsMobileSummaryOpen(!isMobileSummaryOpen)}
          >
            <h2 className="text-[15px] font-semibold flex items-center gap-1.5 text-brand-primary-dark hover:text-brand-primary transition-colors">
              Order summary <ChevronDown className={`w-4 h-4 transition-transform duration-300 ${isMobileSummaryOpen ? 'rotate-180' : ''}`} />
            </h2>
            <span className="font-bold text-[17px] text-brand-primary-dark">{isApplyingCoupon ? '...' : formatPrice(displayTotal)}</span>
          </div>

          {/* Desktop Header */}
          <div className="hidden lg:flex mb-7 items-baseline justify-between">
            <h2 className="text-xl">Order summary</h2>
            <span className="text-sm text-brand-grey">{itemCount} item{itemCount === 1 ? '' : 's'}</span>
          </div>

          <div className={`overflow-hidden transition-all duration-500 ${isMobileSummaryOpen ? 'max-h-[2000px] opacity-100 mt-6' : 'max-h-0 opacity-0'} lg:max-h-[none] lg:opacity-100 lg:mt-0`}>
          <div className="space-y-5 border-b border-[var(--brand-border)] pb-6 max-h-[40vh] overflow-y-auto pr-2 custom-scrollbar overscroll-contain" data-lenis-prevent>
            {pricedItems.map((item: PricedItem, idx: number) => {
              const quoteLine = quoteData?.quote.lines[idx];
              const matchesLine =
                quoteLine &&
                quoteLine.productId === item.productId &&
                (quoteLine.variationId || undefined) === (item.variationId || undefined) &&
                Boolean(quoteLine.customization?.enabled) === Boolean(item.customization?.enabled);
              const displayedLineTotal = matchesLine ? quoteLine.lineTotal : item.lineTotal;

              return (
              <div key={item.key} className="flex gap-4">
                <div className="relative h-20 w-16 shrink-0 overflow-hidden rounded">
                  <Image src={item.customization?.fullPreviewUrl || item.image || '/images/logo/abbeygate-business-logo.png'} alt="" fill sizes="64px" className="object-cover mix-blend-multiply" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold leading-5 text-brand-primary-dark">{item.name}</p>
                  <p className="mt-1 text-xs text-brand-grey">Qty {item.quantity}</p>
                  {item.standardUnitPrice !== undefined && (
                    <p className="mt-1 text-xs font-semibold text-brand-outlet">Outlet: {OUTLET_OFFER}</p>
                  )}
                  {item.customization?.enabled && (
                    <div className="mt-2 text-[12px] space-y-1">
                      <p className="font-semibold text-brand-primary-dark mb-1">Custom Logo</p>
                      {item.customization.choice && <p className="text-brand-grey"><span className="font-medium text-brand-body">Blocking:</span> {item.customization.choice.replace(' blocked', '')}</p>}
                      {item.customization.foilColor && <p className="text-brand-grey"><span className="font-medium text-brand-body">Foil Colour:</span> {item.customization.foilColor}</p>}
                      {item.customization.fileName && (
                        <p className="text-brand-grey break-all sm:break-words">
                          <span className="font-medium text-brand-body shrink-0">Logo:</span> {item.customization.fileName}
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
                                className="text-brand-primary-dark underline hover:text-gray-600 shrink-0 cursor-pointer"
                              >
                                View file
                              </button>
                            </>
                          )}
                        </p>
                      )}
                      {(item.customization.fullPreviewUrl || item.customization.logoPreviewUrl) && (
                        <p className="text-brand-grey mt-1">
                          <span className="font-medium text-brand-body">Preview:</span>{' '}
                          <button type="button" onClick={() => setPreviewItem(item)} className="text-brand-primary-dark underline hover:text-gray-600">View preview</button>
                        </p>
                      )}
                      {item.customization.cornerEdges && item.customization.cornerEdges !== 'None' && (
                        <p className="text-brand-grey mt-1 pt-1"><span className="font-medium text-brand-body">Corner Edges:</span> {item.customization.cornerEdges}</p>
                      )}
                    </div>
                  )}
                </div>
                <strong className="shrink-0 text-sm">
                  {formatPrice(displayedLineTotal)}
                </strong>
              </div>
              );
            })}
          </div>
          <div className="mt-6">
            {isDiscountVisible || couponInput || displayDiscount > 0 ? (
              <div className="flex gap-2">
                <input 
                  placeholder={isApplyingCoupon ? "Applying code..." : "Discount code"} 
                  aria-label="Discount code" 
                  className="min-w-0 flex-1 border border-[var(--brand-border)] bg-white px-3 py-2 text-sm outline-none focus:border-brand-primary transition-colors disabled:bg-gray-100 disabled:opacity-75" 
                  value={couponInput} 
                  disabled={isApplyingCoupon || isProcessing}
                  onChange={(e) => setCouponInput(e.target.value)} 
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (couponInput.trim() && !isApplyingCoupon && !isProcessing) {
                        setIsApplyingCoupon(true);
                        setQuoteError(null);
                        setAppliedCoupon(couponInput.trim());
                        setQuoteNonce((n: number) => n + 1);
                      }
                    }
                  }}
                  autoFocus 
                />
                <button 
                  type="button" 
                  className="border border-brand-primary px-4 py-2 text-sm font-semibold text-brand-primary hover:bg-brand-primary hover:text-white transition-colors disabled:opacity-50 min-w-[90px] text-center" 
                  onClick={() => {
                    if (couponInput.trim() && !isApplyingCoupon && !isProcessing) {
                      setIsApplyingCoupon(true);
                      setQuoteError(null);
                      setAppliedCoupon(couponInput.trim());
                      setQuoteNonce((n: number) => n + 1);
                    }
                  }} 
                  disabled={!couponInput.trim() || isApplyingCoupon || isProcessing}
                >
                  {isApplyingCoupon ? 'Applying...' : 'Apply'}
                </button>
              </div>
            ) : (
              <button type="button" className="text-sm font-semibold text-brand-primary hover:text-brand-primary-dark underline transition-colors" onClick={() => setIsDiscountVisible(true)}>
                Apply discount code
              </button>
            )}
          </div>
          {quoteError && <p className="mt-2 text-sm text-red-600">{quoteError}</p>}
          {displayDiscount > 0 && (
            <div className="mt-2 flex items-center justify-between text-sm text-brand-accent font-semibold">
              <span>Discount applied ({quoteData?.quote.couponCode})</span>
              <button 
                type="button" 
                className="text-xs underline hover:text-brand-primary-dark" 
                onClick={() => { 
                  setIsApplyingCoupon(true);
                  setQuoteError(null);
                  setAppliedCoupon(undefined); 
                  setCouponInput('');
                  setQuoteNonce((n: number) => n + 1);
                }}
              >
                Remove
              </button>
            </div>
          )}
          <dl className="mt-7 space-y-3 text-sm">
            <div className="flex justify-between gap-5">
              <dt>Subtotal (ex VAT)</dt>
              <dd className="font-semibold">{formatPrice(displaySubtotal)}</dd>
            </div>
            <div className="flex justify-between gap-5">
              <dt>Delivery (ex VAT)</dt>
              <dd className="font-semibold">{formatPrice(displayShipping)}</dd>
            </div>
            {displayDiscount > 0 && (
              <div className="flex justify-between gap-5 text-brand-accent">
                <dt>Discount {quoteData?.quote.couponCode ? `(${quoteData.quote.couponCode.toUpperCase()})` : ''}</dt>
                <dd className="font-semibold">-{formatPrice(displayDiscount)}</dd>
              </div>
            )}
            <div className="flex justify-between gap-5 text-brand-grey">
              <dt>VAT</dt>
              <dd>{formatPrice(displayVat)}</dd>
            </div>
            <div className="mt-5 flex justify-between gap-5 border-t border-[var(--brand-border)] pt-5 text-xl font-bold text-brand-primary-dark">
              <dt>Total (inc VAT)</dt>
              <dd>{isApplyingCoupon ? '...' : formatPrice(displayTotal)}</dd>
            </div>
            <div className="flex justify-between gap-5 text-md font-bold text-brand-primary-dark border-t border-[var(--brand-border)] pt-2 mt-2">
              <dt>Total (ex VAT)</dt>
              <dd>{isApplyingCoupon ? '...' : formatPrice(displayTotal - displayVat)}</dd>
            </div>
          </dl>
          <div className="mt-7 flex items-center gap-3 border-t border-[var(--brand-border)] pt-6 text-xs text-brand-grey">
            <LockKeyhole className="h-4 w-4 shrink-0 text-brand-accent" /> Your payment details are encrypted and processed securely.
          </div>
          </div>
        </div>
      </aside>
    </div>
  );
}

export function CheckoutClient({ initialDetails, isLoggedIn }: { initialDetails?: any, isLoggedIn?: boolean }) {
  const [activePolicy, setActivePolicy] = useState<PolicyType | null>(null);
  const { items, pricedItems, itemCount, subtotal, shippingCost, shippingLabel, vatCost, total } = useCart();
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<string | undefined>();
  const [quoteNonce, setQuoteNonce] = useState(0);
  const [quoteData, setQuoteData] = useState<{ id: string; quote: CheckoutQuote } | null>(null);
  const [previewItem, setPreviewItem] = useState<any | null>(null);
  const [previewImage, setPreviewImage] = useState<{ url: string; title: string } | null>(null);
  const [isQuoteLoading, setIsQuoteLoading] = useState(false);
  const [isApplyingCoupon, setIsApplyingCoupon] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [stripePromise, setStripePromise] = useState<Promise<Stripe | null> | null>(null);
  const uploadedUrlsCache = useRef<Record<string, string>>({});
  const latestSessionIdRef = useRef<string | null>(null);
  const patchedArtworkSigRef = useRef<Record<string, string>>({});
  const artworkUploadPromiseRef = useRef<Promise<Record<string, string>> | null>(null);

  useEffect(() => {
    latestSessionIdRef.current = quoteData?.id ?? null;
  }, [quoteData?.id]);

  const patchSessionArtwork = useCallback(async (sessionId: string, files: Record<string, string>) => {
    const relevantFiles = Object.fromEntries(
      Object.entries(files).filter(([, value]) => typeof value === 'string' && value.length > 0)
    );
    if (Object.keys(relevantFiles).length === 0) return;

    const sig = JSON.stringify(relevantFiles);
    if (patchedArtworkSigRef.current[sessionId] === sig) return;

    const patchRes = await fetch('/api/checkout/session', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, files: relevantFiles })
    });
    if (patchRes.ok) {
      patchedArtworkSigRef.current[sessionId] = sig;
    }
  }, []);

  const uploadMissingArtwork = useCallback(async () => {
    const formData = new FormData();
    const pendingPreviewFetches: Array<Promise<void>> = [];
    let hasFilesToUpload = false;

    for (let index = 0; index < items.length; index++) {
      const item = items[index];
      if (!item.customization?.enabled) continue;

      const logoKey = `logo_${index}`;
      const previewKey = `preview_${index}`;

      if (item.customization.logoFile && !uploadedUrlsCache.current[logoKey]) {
        try {
          formData.append(logoKey, item.customization.logoFile as Blob, item.customization.fileName || 'logo.png');
          hasFilesToUpload = true;
        } catch (e) {
          console.warn('Failed to append logoFile', e);
        }
      }
      if (item.customization.fullPreviewUrl && !uploadedUrlsCache.current[previewKey]) {
        const previewUrl = item.customization.fullPreviewUrl;
        pendingPreviewFetches.push(
          fetch(previewUrl)
            .then((res) => res.blob())
            .then((blob) => {
              formData.append(previewKey, blob, 'preview.png');
              hasFilesToUpload = true;
            })
            .catch((e) => {
              console.warn('Failed to convert preview to blob', e);
            })
        );
      }
    }

    await Promise.all(pendingPreviewFetches);

    if (hasFilesToUpload) {
      const uploadRes = await fetch('/api/checkout/upload', {
        method: 'POST',
        body: formData
      });
      if (!uploadRes.ok) {
        const errorText = await uploadRes.text();
        throw new Error('Failed to upload logo files to WordPress: ' + errorText);
      }
      const uploadData = await uploadRes.json();
      Object.assign(uploadedUrlsCache.current, uploadData.files || {});
    }

    return uploadedUrlsCache.current;
  }, [items]);

  const ensureArtworkUploaded = useCallback(async (sessionId?: string | null) => {
    let files: Record<string, string> = uploadedUrlsCache.current;
    if (artworkUploadPromiseRef.current) {
      try {
        files = await artworkUploadPromiseRef.current;
      } catch {
        // Retry once cleanly before completing payment/order submission
        files = await uploadMissingArtwork();
      }
    } else {
      files = await uploadMissingArtwork();
    }

    const targetSessionId = sessionId || latestSessionIdRef.current;
    if (targetSessionId && Object.keys(files).length > 0) {
      await patchSessionArtwork(targetSessionId, files);
    }
  }, [patchSessionArtwork, uploadMissingArtwork]);

  useEffect(() => {
    fetch('/api/checkout/payment-config')
      .then(res => res.json())
      .then(data => {
        if (data.publishableKey) {
          setStripePromise(loadStripe(data.publishableKey, {
            developerTools: { assistant: { enabled: false } }
          }));
        }
      })
      .catch(err => console.error('Failed to load Stripe config', err));
  }, []);

  useEffect(() => {
    if (items.length === 0) {
      setQuoteData(null);
      setIsQuoteLoading(false);
      setIsApplyingCoupon(false);
      return;
    }

    const controller = new AbortController();

    // Start artwork uploads in parallel without blocking quote totals or coupon input
    const uploadPromise = uploadMissingArtwork()
      .then(async (files) => {
        if (!controller.signal.aborted && latestSessionIdRef.current && Object.keys(files).length > 0) {
          await patchSessionArtwork(latestSessionIdRef.current, files).catch((err) => {
            console.warn('Background artwork session attach failed:', err);
          });
        }
        return files;
      });
    artworkUploadPromiseRef.current = uploadPromise;
    uploadPromise.catch((err) => {
      console.warn('Background artwork upload failed:', err);
    });

    const fetchQuote = async () => {
      setIsQuoteLoading(true);
      setQuoteError(null);
      try {
        const payload = {
          items: items.map((item, index) => ({
            productId: item.productId,
            variationId: item.variationId,
            quantity: item.quantity,
            colourGroupId: item.colourGroupId,
            customization: item.customization ? {
              enabled: item.customization.enabled,
              choice: item.customization.choice,
              cornerEdges: item.customization.cornerEdges,
              foilColor: item.customization.foilColor,
              fileName: item.customization.fileName,
              fullPreviewUrl: item.customization.fullPreviewUrl,
              logoUrl: uploadedUrlsCache.current[`logo_${index}`],
              previewUrl: uploadedUrlsCache.current[`preview_${index}`]
            } : undefined
          })),
          couponCode: appliedCoupon
        };
        
        const res = await fetch('/api/checkout/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal
        });
        
        if (!res.ok) {
          const errorData = await res.json().catch(() => ({}));
          throw new Error(errorData.error || 'Failed to create checkout session');
        }
        
        const data = await res.json();
        latestSessionIdRef.current = data.id;
        setQuoteData(data);

        if (Object.keys(uploadedUrlsCache.current).length > 0) {
          void patchSessionArtwork(data.id, uploadedUrlsCache.current).catch(() => {});
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        setQuoteError(
          sanitizeUserError(
            error,
            'Unable to prepare checkout right now. Please try again.'
          )
        );
      } finally {
        if (!controller.signal.aborted) {
          setIsQuoteLoading(false);
          setIsApplyingCoupon(false);
        }
      }
    };

    void fetchQuote();
    return () => controller.abort();
  }, [items, appliedCoupon, quoteNonce, patchSessionArtwork, uploadMissingArtwork]);

  const displaySubtotal = quoteData?.quote.subtotal ?? subtotal;
  const displayShipping = quoteData ? quoteData.quote.shipping.cost : shippingCost;
  const displayShippingLabel = quoteData ? quoteData.quote.shipping.label : shippingLabel;
  const displayVat = quoteData?.quote.vat ?? vatCost;
  const displayTotal = quoteData?.quote.total ?? total;
  const displayDiscount = quoteData?.quote.discount ?? 0;

  const elementsOptions = useMemo(() => ({ 
    mode: 'payment' as const, 
    amount: Math.max(50, Math.round(displayTotal * 100)), 
    currency: 'gbp',
    appearance: { theme: 'stripe' as const }
  }), [Math.round(displayTotal * 100)]);

  if (!pricedItems.length) {
    return (
      <div className="min-h-screen bg-brand-cream flex flex-col">
        <CheckoutHeader />
        <main className="flex-1 flex flex-col justify-center">
          <section className="mx-auto max-w-[760px] px-5 py-24 text-center sm:px-8">
            <ShoppingBag className="mx-auto mb-5 h-8 w-8 text-brand-primary" />
            <h1 className="text-2xl">Your bag is empty</h1>
            <p className="mt-3 text-brand-grey">Add a product before proceeding to checkout.</p>
            <Link href="/notebooks" className="mt-8 inline-flex bg-brand-primary px-7 py-3 text-sm font-semibold text-white hover:bg-brand-primary-dark">Explore notebooks</Link>
          </section>
        </main>
        <CheckoutFooter onPolicyClick={setActivePolicy} />
      </div>
    );
  }

  const formProps = {
    items,
    pricedItems,
    itemCount,
    displaySubtotal,
    displayShipping,
    displayShippingLabel,
    displayVat,
    displayTotal,
    displayDiscount,
    quoteData,
    isQuoteLoading,
    isApplyingCoupon,
    setIsApplyingCoupon,
    setQuoteNonce,
    quoteError,
    setQuoteError,
    ensureArtworkUploaded,
    couponInput,
    setCouponInput,
    setAppliedCoupon,
    initialDetails,
    setPreviewItem,
    setPreviewImage,
    isLoggedIn,
    setActivePolicy
  };

  return (
    <div className="min-h-screen bg-brand-cream text-brand-body">
      <CheckoutHeader />
      <section className="border-b border-[var(--brand-border)] bg-brand-cream">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-5 py-7 sm:px-8 lg:px-12">
          <h1 className="text-3xl sm:text-4xl">Checkout</h1>
        </div>
      </section>
      
      <Elements 
        stripe={stripePromise} 
        options={elementsOptions}
      >
        <CheckoutFormContent {...formProps} />
      </Elements>
      
      <CheckoutFooter onPolicyClick={setActivePolicy} />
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
      <PolicyModal
        type={activePolicy || 'terms'}
        isOpen={activePolicy !== null}
        onClose={() => setActivePolicy(null)}
      />
    </div>
  );
}


