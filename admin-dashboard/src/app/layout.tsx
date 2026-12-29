import type { Metadata } from "next";
import localFont from "next/font/local";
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
  title: "Abbeygate England — Client Admin Hub",
  description:
    "Simplified Next.js admin hub for products, inventory, orders, coupons, enquiries, and tickets.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${josefinSans.variable} antialiased`}>
      <body className="min-h-screen bg-brand-cream font-sans text-brand-body">
        {children}
      </body>
    </html>
  );
}
