# Abbeygate Business Admin

A simple panel for the client's day-to-day store work, on Next.js 16, React 19, TypeScript and Tailwind v4. Changes go straight to the connected WooCommerce store.

## Run it
```powershell
cd admin-dashboard
npm run dev
```
Opens at **http://localhost:3001**. Copy `.env.example` to `.env.local` first. **With live keys, every save changes the live store.**

`npm test` runs the import and coupon tests.

## Screens
| Screen | What it does |
|---|---|
| Dashboard | Orders in progress, stock counts, shortcuts |
| Products | Add, edit, duplicate, delete, stock, photos, SEO, Outlet and Best Sellers, spreadsheet upload |
| Orders | Status and tracking |
| Enquiries, Support tickets | Read and reply by email. Needs `wordpress/staff-inbox.php` switched on in WPCode |
| Coupons | Create, edit, end, delete |
| Categories | Add and rename categories, add product options |
| Blog | Write, edit and publish posts. SEO also needs `wordpress/staff-inbox.php` |

## App and order alerts
- **Install:** "Install app" in the menu adds it to a computer or Android phone. On iPhone it shows the Add to Home Screen steps.
- **Order alerts:** each person switches these on per device. The first time, the panel adds an "Admin panel new order alerts" webhook to WooCommerce. Signing out turns them off, and so does 30 days without opening the app.
- Alerts only work on the hosted address (`src/lib/site.ts`), so a local copy never adds a webhook to the live store.
- The app stores nothing offline, so stock and orders are always current.

## Hosting on Vercel (admin.abbeygate-business.com)
1. Add a **new project** from this same GitHub repo and set **Root Directory** to `admin-dashboard`.
2. Add the settings from `.env.example`. Use a new `SESSION_SECRET`, not the storefront's.
3. In **Settings > Domains**, add `admin.abbeygate-business.com` and create the DNS record Vercel shows.
4. Sign in, then test one draft product before real use.

## Rules worth knowing
- **Spreadsheet upload** (`src/lib/import/`) matches on SKU and previews every change. Stock and details uploads only update, and download an undo file. "Add new products" only creates, always as drafts, and skips any SKU or name already on the website.
- **Outlet and Best Sellers** are WooCommerce categories (`src/lib/collections.ts`). The storefront takes 50% off anything in Outlet, so do not lower its price as well.
- **Coupons** only offer what the storefront checkout enforces: amount, minimum spend, total uses and last day.
- **Tracking** is saved through the WooCommerce Shipment Tracking plugin.
- **Blog posts with a custom layout** have a read-only body here, because the editor would strip the layout.
- **Errors** shown to staff are plain text. The technical detail goes to the server log (`src/lib/api-error.ts`).
- **Sign-in** (`src/proxy.ts`) uses WordPress administrator or shop manager accounts.

The root `tsconfig.json` and `eslint.config.mjs` exclude this app.
