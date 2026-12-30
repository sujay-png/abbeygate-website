import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  // The badge covers the Sign out button.
  devIndicators: false,
  images: {
    unoptimized: true,
  },
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "X-Robots-Tag", value: "noindex, nofollow" },
      ],
    },
    { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
  ],
  turbopack: {
    root: path.resolve(__dirname),
  },
};

export default nextConfig;
