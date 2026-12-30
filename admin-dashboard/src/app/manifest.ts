import type { MetadataRoute } from "next";

/** Makes the panel installable as an app on computers and phones. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Abbeygate Business Admin",
    short_name: "Abbeygate",
    description: "Products, stock, orders, coupons and blog posts.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#4b2255",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Right-click (Windows) or long-press (Android) the app icon.
    shortcuts: [
      { name: "Orders", url: "/?view=orders" },
      { name: "Products", url: "/?view=inventory" },
      { name: "Update stock", url: "/?open=import" },
    ],
  };
}
