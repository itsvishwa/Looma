import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Looma is a private, per-owner app: every page is personal and dynamic,
  // so we use the classic request-time rendering model instead of Cache Components.
  cacheComponents: false,
  // Lets a test build live next to a running dev server (e.g. NEXT_DIST_DIR=.next-test).
  distDir: process.env.NEXT_DIST_DIR || ".next",
  serverExternalPackages: ["mongodb"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
