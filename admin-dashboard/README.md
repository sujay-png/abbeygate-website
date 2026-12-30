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
| Products | Edit, stock, photos, Outlet and Best Sellers, spreadsheet upload |
| Orders | Status and tracking |
| Coupons | Create, edit, end, delete |
| Categories | Add and rename categories, add product options |
| Blog | Write, edit and publish posts |

## Rules worth knowing
- **Spreadsheet upload** (`src/lib/import/`) matches on SKU, never creates products, previews every change and downloads an undo file.
- **Outlet and Best Sellers** are WooCommerce categories (`src/lib/collections.ts`). The storefront takes 50% off anything in Outlet, so do not lower its price as well.
- **Coupons** only offer what the storefront checkout enforces: amount, minimum spend, total uses and last day.
- **Tracking** is saved through the WooCommerce Shipment Tracking plugin.
- **Blog posts with a custom layout** have a read-only body here, because the editor would strip the layout.
- **Errors** shown to staff are plain text. The technical detail goes to the server log (`src/lib/api-error.ts`).
- **Sign-in** (`src/proxy.ts`) uses WordPress administrator or shop manager accounts.

The root `tsconfig.json` and `eslint.config.mjs` exclude this app.
