import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { KEEP_INSTALL_PROMPT } from "@/lib/install-prompt";
import { ADMIN_URL } from "@/lib/site";
import "./globals.css";

const josefinSans = localFont({
  src: [
    { path: "./fonts/JosefinSans-Regular.ttf", weight: "400", style: "normal" },
    { path: "./fonts/JosefinSans-Bold.ttf", weight: "700", style: "normal" },
  ],
  variable: "--font-josefin-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Abbeygate Business Admin",
  description: "Manage products, stock, orders, coupons and blog posts.",
  metadataBase: new URL(ADMIN_URL),
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Abbeygate" },
};

export const viewport: Viewport = { themeColor: "#4b2255" };

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${josefinSans.variable} antialiased`}>
      <body className="min-h-screen bg-brand-cream font-sans text-brand-body">
        <script dangerouslySetInnerHTML={{ __html: KEEP_INSTALL_PROMPT }} />
        {children}
      </body>
    </html>
  );
}
