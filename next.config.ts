import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    return ["/dashboard/:path*", "/auth/:path*", "/api/:path*", "/j"].map(source => ({
      source,
      headers: [
        { key: "X-Robots-Tag", value: "noindex, nofollow, nosnippet" },
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Cache-Control", value: "private, no-store" },
      ],
    }));
  },
};

export default nextConfig;
