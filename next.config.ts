import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["better-sqlite3", "sharp", "web-push", "libheif-js"],
  // Loaded by name inside a worker (src/lib/photo.ts), so the build can't find it by itself.
  outputFileTracingIncludes: { "/api/**": ["./node_modules/libheif-js/**/*"] },
  poweredByHeader: false,
  headers: async () => [{
    source: "/:path*",
    headers: [
      { key: "X-Frame-Options", value: "DENY" }, // nobody can put Vintify inside their own page
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Strict-Transport-Security", value: "max-age=31536000" },
    ],
  }],
};

export default nextConfig;
