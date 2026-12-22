import { SEO_REDIRECTS } from "./src/data/seo-redirects";
import type { NextConfig } from "next";
import { withSentryConfig } from '@sentry/nextjs';

const nextConfig: NextConfig = {
  images: {
    formats: ['image/avif', 'image/webp'],
    qualities: [25, 50, 70, 75, 80, 95],
    minimumCacheTTL: 31536000, // 1 year
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      {
        protocol: "https",
        hostname: "dashboard.abbeygate-business.com",
      },
      {
        protocol: "https",
        hostname: "abbeygate-business.com",
      },
      {
        protocol: "https",
        hostname: "dashboard.abbeygate-england.com",
      },
      {
        protocol: "https",
        hostname: "corporate.abbeygate-england.com",
      },
    ],
  },
  poweredByHeader: false,
  experimental: {
    agentUpgrade: 'security',
    staticGenerationRetryCount: 2,
    staticGenerationMaxConcurrency: 2,
    staticGenerationMinPagesPerWorker: 100,
    serverActions: {
      bodySizeLimit: '10mb',
      allowedOrigins: ['abbeygate-business.com', 'local.abbeygate-business.com', 'local.abbeygate-england.com'],
    },
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains; preload",
          },
        ],
      },
      {
        // Files only linked from emails (e.g. the trade brochure sent on request): keep them out of search results.
        source: "/files/:path*",
        headers: [
          {
            key: "X-Robots-Tag",
            value: "noindex, nofollow",
          },
        ],
      },
      {
        // Prevent Vercel preview/staging hostnames (e.g. *.vercel.app) from being indexed or
        // competing with abbeygate-business.com as the Google-selected canonical URL.
        source: "/:path*",
        has: [
          {
            type: "host",
            value: ".*\\.vercel\\.app",
          },
        ],
        headers: [
          {
            key: "X-Robots-Tag",
            value: "noindex, nofollow",
          },
        ],
      },
    ];
  },
  async redirects() {
    return [
      ...SEO_REDIRECTS,
      {
        source: "/blogs/collection",
        destination: "/blog",
        permanent: true,
      },
      {
        source: "/blogs/collection/:slug",
        destination: "/blog/:slug",
        permanent: true,
      },
      {
        source: "/blogs",
        destination: "/blog",
        permanent: true,
      },
      {
        source: "/my-account/view-order/:id",
        destination: "/account/orders/:id",
        permanent: true,
      },
      {
        source: "/account/view-order/:id",
        destination: "/account/orders/:id",
        permanent: true,
      },
      {
        source: "/my-account/orders",
        destination: "/account/orders",
        permanent: true,
      },
      {
        source: "/my-account/edit-address",
        destination: "/account/addresses",
        permanent: true,
      },
      {
        source: "/my-account/edit-account",
        destination: "/account/details",
        permanent: true,
      },
      {
        source: "/my-account/lost-password",
        destination: "/account/reset-password",
        permanent: true,
      },
      {
        source: "/account/lost-password",
        destination: "/account/reset-password",
        permanent: true,
      },
      {
        source: "/my-account",
        destination: "/account",
        permanent: true,
      },
      {
        source: "/my-account/:path*",
        destination: "/account/:path*",
        permanent: true,
      },
    ];
  },
};

export default withSentryConfig(nextConfig, {
  // For all available options, see:
  // https://github.com/getsentry/sentry-webpack-plugin#options

  org: "wrnxt",
  project: "javascript-nextjs",
  sentryUrl: "https://sentry.io/",

  // Only print logs for uploading source maps in CI
  silent: !process.env.CI,

  // Disable sourcemap uploads if the SENTRY_AUTH_TOKEN is missing or invalid
  sourcemaps: {
    disable: !process.env.SENTRY_AUTH_TOKEN,
  },

  // For all available options, see:
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/manual-setup/

  // Upload a larger set of source maps for prettier stack traces (increases build time)
  widenClientFileUpload: true,

  // Route browser requests to Sentry through a Next.js rewrite to circumvent ad-blockers.
  // This can increase your server load as well as your hosting bill.
  // Note: Check that the configured route will not match with your Next.js middleware, otherwise reporting of client-
  // side errors will fail.
  tunnelRoute: "/monitoring",

  webpack: {
    // Automatically annotate React components to show their full name in breadcrumbs and session replay
    reactComponentAnnotation: {
      enabled: true,
    },

    // Automatically tree-shake Sentry logger statements to reduce bundle size
    treeshake: {
      removeDebugLogging: true,
    },

    // Enables automatic instrumentation of Vercel Cron Monitors.
    automaticVercelMonitors: true,
  },
});