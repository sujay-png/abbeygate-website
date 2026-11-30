# Performance Fixes — abbeygate-website

Audit date: 2026-11-30 · Next.js 16.4 (App Router, Turbopack) · React 19.2

## How to use this file (for the AI doing the work)

- Do **one task per session**. Each task is self-contained: read only the files listed under **Files**.
- This is Next.js 16 — before changing caching/rendering APIs, read the matching guide in `node_modules/next/dist/docs/01-app/` (see `AGENTS.md`).
- Do not refactor beyond the task. Do not touch checkout/VAT/pricing logic.
- After each task: `npm run lint`, `npx vitest run`, `npm run build`, then check the **Verify** step.
- Tick the box when done and add a one-line note.

Priority: **P0** = big user-visible / SEO win, **P1** = clear win, **P2** = nice-to-have.

---

## P0-1 · Whole site is client-rendered (empty HTML) — Suspense bailout

- [x] Done — useSearchParams moved into a `SearchQuerySync` island in Navbar; page-wide Suspense removed from layout.

**Evidence:** `.next/server/app/index.html` (and `about.html`, `blog.html`) contains **no `<main>`, no `<h1>`, no nav/footer**. The body is just
`<!--$!--><template data-dgst=""></template><!--/$-->` = client-side-rendering bailout. Users see a blank cream page until all JS downloads and hydrates → very bad LCP/FCP, and crawlers get an empty page.

**Cause:** `src/components/layout/Navbar.tsx:29` calls `useSearchParams()`. The nearest Suspense boundary above it is in `src/app/layout.tsx`:
`<Suspense fallback={null}><SiteChrome>{children}</SiteChrome></Suspense>` — so the bailout swallows Navbar **and every page's content** and the footer.

**Files:** `src/app/layout.tsx`, `src/components/layout/SiteChrome.tsx`, `src/components/layout/Navbar.tsx`

**Fix:**
1. Remove the `<Suspense fallback={null}>` wrapper around `SiteChrome` in `layout.tsx` (keep `SiteChrome` itself).
2. In `Navbar.tsx`, move the `useSearchParams()` usage into a tiny child component (e.g. `NavbarSearchSync`) and wrap only that in `<Suspense fallback={null}>`. If it only pre-fills the search input, read `window.location.search` inside a `useEffect` instead and drop `useSearchParams` entirely.
3. Grep for other `useSearchParams` in components rendered on static pages (`ProductFilters.tsx`, `NavigationTracker.tsx` is already in its own Suspense) and make sure each sits under its **own small** Suspense boundary, not a page-wide one.

**Verify:** `npm run build`, then `grep -c "<h1" .next/server/app/index.html` → ≥1, and `grep -c 'template data-dgst' .next/server/app/index.html` → 0 (or only for tiny islands). View-source of `/`, `/about`, a `/product/...` page shows real content.

---

## P0-2 · Huge source images in `/public`

- [x] Done — 16 images re-encoded in place (same names, max 2400px): public/images 23MB → 9MB. favicon.svg dropped from metadata (file left on disk).

**Evidence:** `public/` is 33 MB. Worst offenders:

| File | Size |
|---|---|
| `public/favicon.svg` | **1.0 MB** (loaded on every page as an icon!) |
| `public/images/resources/resource-guide-grid2.png` | 3.1 MB |
| `public/images/banners/hero-banner-2.png` | 2.6 MB (home hero slide) |
| `public/images/products/featured-notebook-black.png` | 2.2 MB |
| `public/images/icons/cartoonarrow.png` | 1.4 MB (90×90 decorative arrow, `ArrowIcon.tsx`, used on many sections) |
| `public/images/banners/hero-banner.png` | 1.3 MB (home hero LCP image) |
| `public/images/bespoke-pages-images/*.jpg` | 0.4–1.3 MB each |
| `public/images/banners/modern-slavery-grid1.jpg` | 1.1 MB |

`next/image` resizes these, but the very first (uncached) request for each size is slow, `favicon.svg` is served raw, and the repo/deploy is bloated.

**Files:** the images above; `src/components/ui/ArrowIcon.tsx`; `src/app/layout.tsx` (icons).

**Fix:**
1. `favicon.svg`: it is almost certainly an embedded bitmap. Replace with a real vector or drop it from `metadata.icons` and keep `favicon-96x96.png` + `favicon.ico`. Target < 10 KB.
2. Re-encode the large PNG/JPGs to WebP/AVIF (or high-quality JPG) at max ~2400 px wide, target < 300 KB each. `sharp` is already a dependency — write a one-off script in `scratch/` (do not commit it to `src/`). Update the `src` paths in code if extensions change (`Hero.tsx` slides at lines ~31/44, etc.).
3. `cartoonarrow.png` (90×90 display): resize to 180×180 and export as WebP/PNG < 15 KB, or convert to an inline SVG.

**Verify:** `du -sh public` drops substantially; `find public -size +400k` lists nothing except intentional assets. Home page visually unchanged.

---

## P0-3 · Customer logo uploads are committed to git and served publicly

- [x] Done — untracked (`git rm --cached`) + `.gitignore`. Upload route already uses WP media. Files still on disk: owner to delete.

**Evidence:** `public/uploads/checkout/*.png` (~15 files, 300–900 KB each) are tracked in git (`git ls-files public/uploads`). These are customer artwork uploads — they bloat the deploy **and are publicly downloadable** (privacy issue).

**Files:** `src/app/api/checkout/upload/route.ts`, `.gitignore`

**Fix:**
1. Check `upload/route.ts` — if it writes to `public/uploads` as a fallback, remove that path (uploads already go to WP media at line ~80) or write to a non-public location.
2. `git rm -r --cached public/uploads` and add `public/uploads/` to `.gitignore`.
3. Ask the owner before deleting the files from disk.

**Verify:** `git ls-files public/uploads` is empty; upload flow in checkout still works.

---

## P1-1 · Sentry SDK (~413 KB raw chunk) loads on every page

- [x] Partly — client `enableLogs: false`. `webpack.*` Sentry options are ignored under Turbopack; tracing left on (intentional?).

**Evidence:** `.next/static/chunks/41zm3ik945vjf.js` (413 KB, Sentry) is in the root `otherChunks` list in `index.html`. Config: `src/instrumentation-client.ts`, `next.config.ts` (`withSentryConfig`, `reactComponentAnnotation: true`).

**Files:** `src/instrumentation-client.ts`, `next.config.ts`

**Fix (pick the least invasive that works):**
1. Set `enableLogs: false` on the client (logs to Sentry from the browser are rarely needed).
2. Ensure no Replay/Feedback/BrowserTracing integrations are pulled in that aren't used; set `integrations` explicitly to the minimum, or use Sentry's tree-shaking flags (`__SENTRY_DEBUG__`, `__RRWEB_EXCLUDE_*__`) via `webpack.treeshake` / `bundleSizeOptimizations` options in `withSentryConfig`.
3. Consider lowering client `tracesSampleRate` to `0.05`.
4. Set `reactComponentAnnotation.enabled: false` (adds attributes to every element → larger HTML/JS).

**Verify:** compare total JS of `/` before/after (`ls -l .next/static/chunks` or Lighthouse "Reduce unused JavaScript"); errors still reach Sentry (throw a test error in dev).

---

## P1-2 · Heavy client components on every page (framer-motion, Lenis, ChatWindow)

- [x] Partly — ChatWindow + CartDrawer now lazy (mounted on first open; also stops a `/api/chat/session` WooCommerce call on every page view). Footer framer-motion NOT removed: Navbar loads it anyway, so no saving.

**Evidence:** `SiteChrome.tsx` renders `Navbar`, `Footer`, `CartDrawer`, `ChatWidget` on every page — all client components:
- `Footer.tsx` imports `framer-motion` just for `motion` (a footer animation).
- `ChatWidget.tsx` statically imports `ChatWindow.tsx` (950 lines) even though the window is closed by default.
- `CartDrawer.tsx` (framer-motion) is mounted even when closed.
- `LenisProvider` (smooth scroll) wraps the whole app.

**Files:** `src/components/layout/Footer.tsx`, `src/features/chat/components/ChatWidget.tsx`, `src/features/cart/components/CartDrawer.tsx`, `src/components/layout/SiteChrome.tsx`

**Fix:**
1. `ChatWidget.tsx`: load `ChatWindow` with `next/dynamic(() => import('./ChatWindow').then(m => m.ChatWindow), { ssr: false })` so it only downloads when opened (keep `ChatLauncher` static).
2. `CartDrawer`: render the drawer body via `next/dynamic` only when the cart is first opened (keep a lightweight shell).
3. `Footer.tsx`: replace `framer-motion` with CSS transitions/`@keyframes` (Tailwind `transition`/`animate-*`) so the footer can become a **Server Component** (remove `"use client"` if nothing else needs it; split any interactive bit into a small client child).
4. Optional: replace `framer-motion` import with `LazyMotion` + `domAnimation` + `m` components in `Navbar.tsx` / `CartDrawer.tsx` (cuts ~30 KB gz).

**Verify:** home-page first-load JS shrinks; chat opens and works; cart drawer opens with animation.

---

## P1-3 · Too many `priority` images competing for LCP

- [x] Done — removed from mobile-menu logo + Categories card; ResourceCarousel only slide 0.

**Evidence:** On the home page these all use `priority` (preload + high fetch priority): Navbar logo (`Navbar.tsx:262`), mobile-menu logo (`Navbar.tsx:463`, hidden on load), Hero slide 0 (`Hero.tsx:183`), Categories card 0 (`Categories.tsx:50`), `ResourceCarousel.tsx:95` (every slide). They fight for bandwidth with the real LCP image (hero).

**Files:** `src/components/layout/Navbar.tsx`, `src/components/home/Categories.tsx`, `src/components/home/ResourceCarousel.tsx`

**Fix:**
- Keep `priority` only on: hero slide 0 and the visible navbar logo.
- Remove from the mobile-menu logo (`Navbar.tsx:463`) and from `Categories.tsx` card 0 (below the fold on desktop).
- `ResourceCarousel.tsx`: `priority={index === 0}` at most, and only if it is above the fold where used.
- Note: in Next 16 `priority` may be deprecated in favour of `preload` — check `node_modules/next/dist/docs/01-app/**/image*` and use the current prop.

**Verify:** Lighthouse on `/` — LCP element is the hero image and "Preload LCP image" passes; no warnings about preloaded-but-unused images.

---

## P1-4 · Home hero carousel (Embla) is fully client-side

- [ ] Not done — Hero.tsx has in-progress uncommitted edits; revisit after those land.

**Evidence:** `src/components/home/Hero.tsx` is `'use client'` with Embla + Autoplay. After P0-1 the first slide will SSR, but the whole hero (text + image) still waits on Embla JS for interactivity and autoplay starts immediately (extra image downloads for slides 2–3 during initial load).

**Files:** `src/components/home/Hero.tsx`

**Fix:**
1. Make sure slides 2+ use `loading="lazy"` (default without `priority`) and do not render their `<Image>` until the carousel has initialised (or until autoplay is about to show them).
2. Delay `Autoplay` start until after `load` / first user idle (`requestIdleCallback`) so slide 2's image doesn't compete with LCP.

**Verify:** Network panel on `/` — only slide-1 hero image loads before LCP.

---

## P2-1 · Three Google font families

- [x] Done — Didact Gothic + Work Sans removed: globals.css maps all font utilities to Josefin, so they were never rendered.

**Evidence:** `src/app/layout.tsx` loads `Didact_Gothic`, `Work_Sans` (all weights, variable) and `Josefin_Sans` (all weights, variable). Each is preloaded on every page.

**Fix:** Grep `font-didact`, `font-work`, `font-josefin` usage. If a family is only used for a few elements, set `preload: false` on it. Restrict `weight` to those actually used where the font isn't variable. Don't remove a family that's in use.

**Verify:** fewer `<link rel="preload" as="font">` tags in `index.html`; no visual change.

---

## P2-2 · Cloud-cart server action runs on every page load for every visitor

- [ ] Not done — session cookie is httpOnly; safe gating needs a login-flow change.

**Evidence:** `src/features/cart/context/CartContext.tsx:102` calls `getCloudCart()` (server action, `cart-sync.ts:40`) on mount for everyone, including anonymous visitors. It returns `null` without a session, but still costs a POST round-trip + serverless invocation per page view.

**Fix:** Only call it when a lightweight non-httpOnly hint cookie/localStorage flag (e.g. `abbeygate-cart-user`, already set at line ~129) indicates a logged-in user, or set a readable `ag_logged_in=1` cookie at login/logout and check it client-side first.

**Verify:** anonymous visit to `/` shows no server-action POST in the Network tab; logged-in cart sync still works across devices.

---

## P2-3 · `ProductDetailClient.tsx` is a 1,800-line client bundle

- [x] Done — ProductCustomizer + Overlay via next/dynamic (prefetched on idle), composeProof imported on demand.

**Evidence:** `src/features/products/components/ProductDetailClient.tsx` statically imports `ProductCustomizer` (952 lines), `ProductCustomizationOverlay`, `generate-proof`, `framer-motion`, `idb`, `RelatedProductsClient`. All ship on first load of every product page, even though customisation is opened on demand.

**Files:** `ProductDetailClient.tsx`

**Fix:** `next/dynamic` import `ProductCustomizer` and `ProductCustomizationOverlay` (render when the user starts customising); dynamic-import `composeProof` inside the handler that uses it; render `RelatedProductsClient` lazily (or as a server component passed in as a prop). Keep the gallery and add-to-cart path static.

**Verify:** product page first-load JS drops; customise → proof → add-to-cart flow still works (`npm run test:e2e` if product flows are covered).

---

## P2-4 · `proxy-image` route has no fetch timeout

- [x] Done — `AbortSignal.timeout(8000)` on the origin fetch.

**Evidence:** `src/app/api/proxy-image/route.ts:77` — `fetch(finalUrl, …)` with no `AbortSignal`. A slow origin ties up a serverless function until platform timeout.

**Fix:** add `signal: AbortSignal.timeout(8000)`; keep the existing retry; return 504 on timeout. Also add `next: { revalidate: 86400 }` if the response is cacheable.

**Verify:** existing callers still get images; a deliberately unreachable URL returns quickly.

---

## Already good (don't redo)

- `next.config.ts` images: AVIF/WebP, 1-year `minimumCacheTTL`.
- Product/category data cached with ISR (`revalidate: 86400` + `tags`), React `cache()` dedupe, webhook-driven `revalidateTag`.
- `jspdf`/`html2canvas` and analytics are already dynamically imported.
- Product page preloads its primary image (`product/[slug]/page.tsx:74`).
- Clarity loads `lazyOnload`; GA only in production.
