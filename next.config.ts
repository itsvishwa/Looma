import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Looma is a private, per-owner app: every page is personal and dynamic,
  // so we use the classic request-time rendering model instead of Cache Components.
  cacheComponents: false,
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
