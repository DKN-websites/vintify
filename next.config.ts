import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["better-sqlite3", "sharp", "web-push", "libheif-js"],
  // Loaded by name inside a worker (src/lib/photo.ts), so the build can't find it by itself.
  outputFileTracingIncludes: { "/api/**": ["./node_modules/libheif-js/**/*"] },
  poweredByHeader: false,
};

export default nextConfig;
