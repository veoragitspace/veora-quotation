import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /*
   * @react-pdf/renderer resolves fonts and its layout engine at runtime from
   * real files. Bundling it breaks both, so it stays external and the vendored
   * TTFs are traced into the serverless function explicitly — without this the
   * PDF route works locally and 500s in production.
   */
  serverExternalPackages: ["@react-pdf/renderer"],

  outputFileTracingIncludes: {
    "/api/quotes/[id]/pdf": ["./src/server/pdf/fonts/**"],
  },

  // The logo is a user-supplied data: URI rendered at a fixed small size;
  // routing it through the image optimiser buys nothing.
  images: { unoptimized: true },
};

export default nextConfig;
