import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "photos.motogp.com",
      },
    ],
  },
};

export default nextConfig;
