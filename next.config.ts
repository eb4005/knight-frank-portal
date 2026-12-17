import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // "Shortlist" was renamed "Favourites": keep old links and bookmarks working.
  async redirects() {
    return [{ source: "/shortlist", destination: "/favourites", permanent: false }];
  },
  // 75 is the default; 90 keeps the Overview and sign-in photos sharp.
  images: { qualities: [75, 90] },
  // Cache Components / Partial Prefetching are left off on purpose: every page in this
  // portal is per-user (login cookie), and the classic rendering model is simpler to
  // reason about and explain for a prototype.
  turbopack: {
    // Pin the project root (a stray package-lock.json higher up confuses detection).
    root: path.join(__dirname),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
