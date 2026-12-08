import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The app's ESLint setup at the repo root isn't for the site
  eslint: { ignoreDuringBuilds: true },
  images: {
    // Screenshots are already sized for the web
    formats: ["image/webp"],
  },
};

export default nextConfig;
