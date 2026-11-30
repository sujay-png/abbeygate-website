'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { ChatWidget } from '@/features/chat/components/ChatWidget';
import { useCart } from '@/features/cart/context/CartContext';

const loadCartDrawer = () => import('@/features/cart/components/CartDrawer');
// Not needed for first paint: loaded on idle, mounted the first time the cart opens.
const CartDrawer = dynamic(() => loadCartDrawer().then((m) => m.CartDrawer), { ssr: false });

function LazyCartDrawer() {
  const { isOpen } = useCart();
  const [hasOpened, setHasOpened] = useState(false);
  if (isOpen && !hasOpened) setHasOpened(true);

  // Warm the chunk once the page is idle so the first open has no delay.
  useEffect(() => {
    const ric = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 2000));
    ric(() => { void loadCartDrawer(); });
  }, []);

  return hasOpened ? <CartDrawer /> : null;
}

export function SiteChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isCheckout = pathname === '/checkout' || pathname.startsWith('/checkout/');

  return (
    <>
      {!isCheckout && <Navbar />}
      <main className="flex-1 bg-brand-cream min-h-[80vh]">{children}</main>
      {!isCheckout && <Footer />}
      <LazyCartDrawer />
      {!isCheckout && <ChatWidget />}
    </>
  );
}
