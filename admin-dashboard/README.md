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
- `src/features/inventory/InventoryView.tsx` — Unified Products, inline `− / +` stock counter, CSV import/export, All-in-One Add/Edit Product form (with inline `+ New` Category/Brand/Attribute), and Organise tab (Categories, Brands, Attributes, Tags)
- `src/features/orders/OrdersView.tsx` — Orders & Tracking assignment modal (Royal Mail / DPD / DHL / Evri / Courier)
- `src/features/coupons/CouponsView.tsx` — Coupon generator & assignment (Everyone / Category / Customer Email)
- `src/features/enquiries/EnquiriesView.tsx` — Bespoke & quote enquiries
- `src/features/tickets/TicketsView.tsx` — Support tickets
- `src/context/AdminStoreContext.tsx` — `localStorage` state (safe demo mode, zero live API calls)
- `src/data/seed.ts` — Seed data & CSV/stock helpers
- `src/types/admin.ts` — TypeScript domain types

## Important note before merging into the main repo
Root `tsconfig.json` includes `**/*.ts` / `**/*.tsx` and only excludes `node_modules` and `backups`. Root `eslint.config.mjs` also scans subfolders by default.
Ask your lead to either:
1. Move `admin-dashboard/` into its own Git repo, **or**
2. Add `"admin-dashboard"` to root `tsconfig.json` `exclude` and `eslint.config.mjs` `globalIgnores`.
