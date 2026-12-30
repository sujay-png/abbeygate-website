import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  // The badge covers the Sign out button.
  devIndicators: false,
  images: {
    unoptimized: true,
  },
  turbopack: {
    root: path.resolve(__dirname),
  },
};

export default nextConfig;
