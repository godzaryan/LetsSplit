import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    return ["/dashboard/:path*", "/auth/:path*", "/api/:path*"].map(source => ({
      source,
      headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow, nosnippet" }],
    }));
  },
};

export default nextConfig;
