# Abbeygate England — Client Admin Hub (Next.js)

Standalone **Next.js 16 + React 19 + TypeScript + Tailwind CSS v4** admin hub following the Abbeygate frontend theme and `src/features/` architecture.

## How to run
```powershell
cd admin-dashboard
npm run dev
```
Runs at **http://localhost:3001** (separate from the main storefront on port `3000`).

## Architecture (mirrors the main Next.js frontend)
- `src/app/` — App Router entry (`layout.tsx`, `page.tsx`, `globals.css` with Abbeygate theme)
- `src/components/layout/AdminShell.tsx` — Plum sidebar (6 tabs), responsive drawer, topbar, toast
- `src/components/ui/Primitives.tsx` — Shared `Badge` & `Card`
- `src/features/overview/OverviewView.tsx` — Low-stock alerts, recent orders, quick actions
- `src/features/inventory/InventoryView.tsx` — Unified Products, inline `− / +` stock counter, CSV export, All-in-One Add/Edit Product form (with inline `+ New` Category/Brand/Attribute), and Organise tab (Categories, Brands, Attributes, Tags)
- `src/features/inventory/ImportModal.tsx` + `src/lib/import/` — CSV import. Updates existing products by SKU (never creates), with preview and undo file
- `src/proxy.ts` — Sign-in with a WordPress administrator or shop manager account. Production needs `WP_HEADLESS_SECRET` and `SESSION_SECRET`
- `src/features/orders/OrdersView.tsx` — Orders & Tracking assignment modal (Royal Mail / DPD / DHL / Evri / Courier)
- `src/features/coupons/CouponsView.tsx` — Coupon generator & assignment (Everyone / Category / Customer Email)
- `src/features/enquiries/EnquiriesView.tsx` — Bespoke & quote enquiries
- `src/features/tickets/TicketsView.tsx` — Support tickets
- `src/context/AdminStoreContext.tsx` — live WooCommerce data when API keys are set (**edits change the live store**), seed data otherwise
- `src/data/seed.ts` — Seed data & CSV/stock helpers
- `src/types/admin.ts` — TypeScript domain types

## Repo layout
This is a separate app inside the storefront repo. The root `tsconfig.json` and `eslint.config.mjs` exclude it.
