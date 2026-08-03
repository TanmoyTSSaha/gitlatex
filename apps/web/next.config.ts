import type { NextConfig } from "next";

const APP_HOST = "gitlatex.tanmoytssaha.cc";

const nextConfig: NextConfig = {
  transpilePackages: ["@gitlatex/shared"],
  // Keep OAuth cookies on one host — AUTH_URL points at the custom domain.
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "gitlatex.vercel.app" }],
        destination: `https://${APP_HOST}/:path*`,
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
